import { NextResponse } from "next/server";
import path from "path";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser, resolveEffectiveManagerId } from "@/lib/auth";
import {
  extractZipAttachments,
  generateErrorWorkbook,
  parseFlexibleDate,
  readWorksheetRows,
} from "@/lib/excel";
import { saveCvBuffer, saveProtectedMediaBuffer } from "@/lib/storage";
import { getTodayIso } from "@/lib/utils";
import { deriveLifecycleStageFromStatus } from "@/lib/lifecycle";

const SOURCE_MAP: Record<string, string> = {
  "field sourcing": "FIELD_SOURCING",
  field_sourcing: "FIELD_SOURCING",
  "social media": "SOCIAL_MEDIA",
  social_media: "SOCIAL_MEDIA",
  ngo: "SOCIAL_MEDIA",
  whatsapp: "SOCIAL_MEDIA",
  instagram: "SOCIAL_MEDIA",
  youtube: "SOCIAL_MEDIA",
  referral: "REFERRAL",
  "internal referral": "INTERNAL_REFERRAL",
  internal_referral: "INTERNAL_REFERRAL",
  "external referral": "REFERRAL",
  vendor: "VENDOR",
  drive: "DRIVE",
  campus: "CAMPUS",
  "walk-in": "WALK_IN",
  walk_in: "WALK_IN",
  walkin: "WALK_IN",
  "direct sourcing": "DIRECT",
  direct: "DIRECT",
  "job portal": "JOB_PORTAL",
  job_portal: "JOB_PORTAL",
  other: "OTHER",
};

const STATUS_MAP: Record<string, string> = {
  sourced: "SOURCED",
  "to be interviewed": "TO_BE_INTERVIEWED",
  to_be_interviewed: "TO_BE_INTERVIEWED",
  "interview scheduled": "INTERVIEW_SCHEDULED",
  interview_scheduled: "INTERVIEW_SCHEDULED",
  "2nd round interview": "SECOND_ROUND_INTERVIEW",
  second_round_interview: "SECOND_ROUND_INTERVIEW",
  postponed: "POSTPONED",
  "not interested": "NOT_INTERESTED",
  "not interrsted": "NOT_INTERESTED",
  not_interested: "NOT_INTERESTED",
  interviewed: "INTERVIEWED",
  "to be joined": "TO_BE_JOINED",
  to_be_joined: "TO_BE_JOINED",
  selected: "TO_BE_JOINED",
  offered: "TO_BE_JOINED",
  joined: "JOINED",
  billed: "BILLED",
  rejected: "REJECTED",
  "on hold": "ON_HOLD",
  hold: "ON_HOLD",
  on_hold: "ON_HOLD",
};

function mapFinalStatusTextToStatus(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (STATUS_MAP[s]) return STATUS_MAP[s];
  if (s.includes("not inter")) return "NOT_INTERESTED";
  if (s.includes("reject")) return "REJECTED";
  if (s.includes("hold")) return "ON_HOLD";
  if (s.includes("postpon")) return "POSTPONED";
  if (s.includes("2nd") || s.includes("second")) return "SECOND_ROUND_INTERVIEW";
  if (s.includes("bill")) return "BILLED";
  if (s.includes("to be join") || s.includes("select") || s.includes("offer")) return "TO_BE_JOINED";
  if (s.includes("join")) return "JOINED";
  if (s.includes("to be interview") || s.includes("schedul")) return "TO_BE_INTERVIEWED";
  if (s.includes("interview")) return "INTERVIEWED";
  return null;
}

const ALLOWED_EXTS = new Set([".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg"]);
const MAX_SIZE = Number(process.env.MAX_UPLOAD_SIZE_BYTES || 5 * 1024 * 1024);

function cleanPhone(raw: string): string {
  return (raw || "").replace(/\s+/g, "").trim();
}

export async function POST(request: Request) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const formData = await request.formData();
    const mode = String(formData.get("mode") || "preview"); // preview | commit | error_workbook
    const excelFile = formData.get("excel");
    const zipFile = formData.get("attachmentsZip"); // OPTIONAL
    const targetRecruiterIdInput = String(formData.get("recruiterId") || "").trim();
    const defaultClientId = String(formData.get("defaultClientId") || "").trim();
    const defaultSourceType = String(formData.get("defaultSourceType") || "FIELD_SOURCING").trim();
    const defaultSourceDetail = String(formData.get("defaultSourceDetail") || "").trim();

    if (!(excelFile instanceof File) || excelFile.size === 0) {
      return NextResponse.json(
        { error: "Please upload the filled Excel workbook (.xlsx)." },
        { status: 400 }
      );
    }
    const lowerName = excelFile.name.toLowerCase();
    if (!lowerName.endsWith(".xlsx")) {
      return NextResponse.json(
        { error: "Please upload an .xlsx Excel workbook (save .xls files as .xlsx in Excel)." },
        { status: 400 }
      );
    }

    // Resolve recruiter attribution
    let recruiterId = user.recruiterId;
    const effectiveManagerId = await resolveEffectiveManagerId(user);
    if (user.role === "MANAGER" || user.role === "SUPER_ADMIN") {
      if (targetRecruiterIdInput) {
        const tm = await prisma.teamMember.findFirst({
          where: {
            id: targetRecruiterIdInput,
            organizationId: user.organizationId,
            ...(user.role === "MANAGER" && user.managerId ? { managerId: user.managerId } : {}),
          },
          select: { id: true },
        });
        if (!tm) {
          return NextResponse.json(
            { error: "Selected recruiter is outside your authorized team scope." },
            { status: 403 }
          );
        }
        recruiterId = tm.id;
      } else {
        const firstMember = await prisma.teamMember.findFirst({
          where: {
            organizationId: user.organizationId,
            ...(effectiveManagerId ? { managerId: effectiveManagerId } : {}),
          },
          select: { id: true },
        });
        recruiterId = firstMember?.id ?? null;
      }
    }

    if (!recruiterId) {
      return NextResponse.json(
        { error: "No recruiter profile available to attribute bulk imported entries." },
        { status: 400 }
      );
    }

    // Extract optional ZIP CV bundle if provided
    let attachmentMap = new Map<string, { originalName: string; buffer: Buffer }>();
    if (zipFile instanceof File && zipFile.size > 0) {
      if (!zipFile.name.toLowerCase().endsWith(".zip")) {
        return NextResponse.json(
          { error: "Attachments archive must be a .zip file." },
          { status: 400 }
        );
      }
      attachmentMap = await extractZipAttachments(Buffer.from(await zipFile.arrayBuffer()));
    }

    // Load strictly authorized clients for this user
    let clientWhere: Record<string, unknown> = { organizationId: user.organizationId };
    if (user.role === "RECRUITER") {
      const assigned = await prisma.clientTeamMemberAssignment.findMany({
        where: {
          organizationId: user.organizationId,
          teamMemberId: recruiterId,
          isActive: true,
        },
        select: { clientId: true },
      });
      const assignedIds = assigned.map((a) => a.clientId);
      clientWhere = {
        organizationId: user.organizationId,
        id: { in: assignedIds.length > 0 ? assignedIds : ["__none__"] },
      };
    } else if (user.role === "MANAGER" && user.managerId) {
      clientWhere.managerId = user.managerId;
    }

    const [clients, jobs, vendors, existingCandidates] = await Promise.all([
      prisma.client.findMany({
        where: clientWhere,
        select: { id: true, name: true, location: true, designation: true, managerId: true },
      }),
      prisma.jobRequirement.findMany({
        where: { organizationId: user.organizationId },
        select: { id: true, jobCode: true, clientId: true, location: true },
      }),
      prisma.vendor.findMany({
        where: {
          organizationId: user.organizationId,
          status: "ACTIVE",
          approvalStatus: "APPROVED",
        },
        select: { id: true, name: true, invoiceableDays: true },
      }),
      prisma.candidate.findMany({
        where: { organizationId: user.organizationId },
        select: {
          id: true,
          candidateCode: true,
          fullName: true,
          mobile: true,
          status: true,
          finalStatus: true,
          lifecycleStage: true,
          joinedDate: true,
          remarks: true,
          recruiterId: true,
        },
      }),
    ]);

    const clientById = new Map(clients.map((c) => [c.id, c]));
    const clientByName = new Map(clients.map((c) => [c.name.trim().toLowerCase(), c]));
    const jobByCode = new Map(jobs.map((j) => [j.jobCode.trim().toLowerCase(), j]));
    const vendorByName = new Map(vendors.map((v) => [v.name.trim().toLowerCase(), v]));
    const existingByMobile = new Map(
      existingCandidates.map((c) => [cleanPhone(c.mobile), c])
    );
    const seenBatchMobiles = new Set<string>();

    const defaultClient = defaultClientId ? clientById.get(defaultClientId) || null : null;

    const excelBuf = Buffer.from(await excelFile.arrayBuffer());
    const rawRows = await readWorksheetRows(excelBuf);
    if (rawRows.length === 0) {
      return NextResponse.json(
        { error: "The uploaded Excel workbook contains no data rows." },
        { status: 400 }
      );
    }

    const today = getTodayIso();

    const parsedRows = rawRows.map(({ rowNumber, values }) => {
      // Support BOTH the exact uploaded Bulk Entries template headers AND extended headers
      const fullName = (values["name"] || values["candidate name"] || "").trim();
      const rawMobile = values["mobile number"] || values["mobile"] || "";
      const mobile = cleanPhone(rawMobile);
      const alternateMobile = cleanPhone(values["alternate mobile"] || "");
      const email = (values["email"] || values["email id"] || "").trim();
      const genderRaw = (values["gender"] || "").trim();
      const ageRaw = (values["age"] || "").trim();
      const qualification = (values["qualification"] || "").trim();
      const department = (values["department"] || "").trim();
      const address = (values["address"] || "").trim();
      const jobCodeRaw = (values["job code"] || "").trim();
      const clientNameRaw = (values["client name"] || "").trim();
      const workLocation = (values["work location"] || "").trim();
      const expRaw = (values["experience years"] || values["experience"] || "0").trim();
      const sourceRaw = (values["source type"] || values["recruitment source"] || "").trim();
      const sourceDetailRaw = (values["source details"] || values["source detail"] || "").trim();
      const vendorNameRaw = (values["vendor name"] || "").trim();
      const statusRaw = (values["current status"] || values["status"] || "").trim();
      const finalStatusRaw = (values["final status"] || "").trim();
      const sourcingDateRaw = (
        values["sourcing date (yyyy-mm-dd)"] ||
        values["sourcing date"] ||
        ""
      ).trim();
      const joinedDateRaw = (
        values["date of joining"] ||
        values["joining date (yyyy-mm-dd)"] ||
        values["joining date"] ||
        ""
      ).trim();
      const remarks = (values["remarks"] || "").trim();
      const attachmentFilename = (values["attachment filename"] || "").trim();

      const errors: string[] = [];
      if (fullName.startsWith("[EXAMPLE]")) {
        errors.push("Example row detected — remove [EXAMPLE] rows before importing.");
      }
      if (fullName.length < 2) {
        errors.push("Candidate Name is required (min 2 characters).");
      }
      if (!/^\+?\d{7,15}$/.test(mobile)) {
        errors.push(`Invalid Mobile Number '${rawMobile || "(blank)"}' (must be 7–15 digits).`);
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push("Invalid email format.");
      }

      // Gender validation (if provided)
      let gender = "";
      if (genderRaw) {
        const gLower = genderRaw.toLowerCase();
        if (gLower === "m" || gLower === "male") gender = "Male";
        else if (gLower === "f" || gLower === "female") gender = "Female";
        else if (gLower === "other" || gLower === "others") gender = "Other";
        else errors.push(`Unrecognized Gender '${genderRaw}' (use Male, Female, or Other).`);
      }

      // Age validation (if provided)
      let age: number | null = null;
      if (ageRaw) {
        const n = Number(ageRaw);
        if (!Number.isInteger(n) || n < 16 || n > 80) {
          errors.push(`Invalid Age '${ageRaw}' (must be an integer between 16 and 80).`);
        } else {
          age = n;
        }
      }

      // Detect disposition values placed inside Client Name or Date of Joining (real-world sheet quirk)
      const clientLower = clientNameRaw.toLowerCase();
      const dojLower = joinedDateRaw.toLowerCase();
      const isDispositionInClient =
        clientLower === "not interested" ||
        clientLower === "not interrsted" ||
        clientLower === "hold" ||
        clientLower === "on hold";

      // Resolve Client & Job within authorized scope
      let resolvedJob = jobCodeRaw ? jobByCode.get(jobCodeRaw.toLowerCase()) || null : null;
      let resolvedClient: (typeof clients)[number] | null = null;

      if (resolvedJob) {
        resolvedClient = clientById.get(resolvedJob.clientId) || null;
        if (!resolvedClient) {
          errors.push(`Job Code '${jobCodeRaw}' belongs to a client not assigned to you.`);
          resolvedJob = null;
        }
      } else if (clientNameRaw && !isDispositionInClient) {
        // Exact match first, then case-insensitive partial match against assigned clients
        resolvedClient =
          clientByName.get(clientLower) ||
          clients.find(
            (c) =>
              c.name.toLowerCase().includes(clientLower) ||
              clientLower.includes(c.name.toLowerCase())
          ) ||
          null;
        if (!resolvedClient && defaultClient) {
          resolvedClient = defaultClient;
        } else if (!resolvedClient) {
          errors.push(
            `Client '${clientNameRaw}' is not in your assigned clients (select a Default Assigned Client or assign '${clientNameRaw}' first).`
          );
        }
      } else if (defaultClient) {
        resolvedClient = defaultClient;
      } else {
        errors.push("Assigned Client is required (provide Client Name or select a Default Assigned Client).");
      }

      // Parse Source Type & Source Detail
      let sourceType = defaultSourceType || "FIELD_SOURCING";
      let sourceDetail = defaultSourceDetail || "";
      if (sourceRaw) {
        const mapped = SOURCE_MAP[sourceRaw.toLowerCase()];
        if (!mapped) {
          errors.push(`Invalid Source Type '${sourceRaw}'.`);
        } else {
          sourceType = mapped;
          if (["ngo", "whatsapp", "instagram", "youtube"].includes(sourceRaw.toLowerCase())) {
            sourceDetail = sourceRaw;
          } else if (sourceRaw.toLowerCase() === "external referral") {
            sourceDetail = "External Referral";
          }
        }
      }
      if (sourceDetailRaw) sourceDetail = sourceDetailRaw;

      // Parse Date of Joining flexibly
      const parsedDoj = parseFlexibleDate(joinedDateRaw);
      const parsedSourcingDate = parseFlexibleDate(sourcingDateRaw) || today;

      // Determine Current Status & Final Status
      let status = "SOURCED";
      let finalStatus = finalStatusRaw;
      const mappedFromFinal = mapFinalStatusTextToStatus(finalStatusRaw);

      if (statusRaw) {
        const mappedStatus = STATUS_MAP[statusRaw.toLowerCase()];
        if (mappedStatus) status = mappedStatus;
        else errors.push(`Invalid Status '${statusRaw}'.`);
      } else if (mappedFromFinal) {
        status = mappedFromFinal;
      } else if (clientLower.includes("not inter") || dojLower.includes("not inter")) {
        status = "NOT_INTERESTED";
        if (!finalStatus) finalStatus = "Not Interested";
      } else if (clientLower === "hold" || clientLower === "on hold") {
        status = "ON_HOLD";
        if (!finalStatus) finalStatus = "On Hold";
      } else if (parsedDoj) {
        status = "TO_BE_JOINED";
      }

      const lifecycleStage = deriveLifecycleStageFromStatus(status);

      let resolvedVendor: (typeof vendors)[number] | null = null;
      if (sourceType === "VENDOR") {
        if (!vendorNameRaw) {
          errors.push("Vendor Name is required when Source Type is Vendor.");
        } else {
          resolvedVendor = vendorByName.get(vendorNameRaw.toLowerCase()) || null;
          if (!resolvedVendor) {
            errors.push(`Vendor '${vendorNameRaw}' is not onboarded.`);
          }
        }
      }

      // Optional CV Attachment validation (only validated if attachmentFilename is specified)
      let attachmentFound = false;
      const attKey = attachmentFilename ? path.basename(attachmentFilename).toLowerCase() : "";
      if (attachmentFilename) {
        const entry = attachmentMap.get(attKey);
        if (!entry) {
          errors.push(`Attachment '${attachmentFilename}' not found inside uploaded ZIP archive.`);
        } else {
          const ext = path.extname(entry.originalName).toLowerCase();
          if (!ALLOWED_EXTS.has(ext)) {
            errors.push(`Attachment '${entry.originalName}' has unsupported file type.`);
          } else if (entry.buffer.length === 0 || entry.buffer.length > MAX_SIZE) {
            errors.push(`Attachment '${entry.originalName}' is empty or exceeds 5 MB.`);
          } else {
            attachmentFound = true;
          }
        }
      }

      const existingMatch = mobile ? existingByMobile.get(mobile) || null : null;
      const duplicateInBatch = Boolean(mobile) && seenBatchMobiles.has(mobile);

      let action: "CREATE" | "UPDATE_STATUS" | "SKIP_DUPLICATE" = "CREATE";
      let updateSummary = "";

      if (duplicateInBatch) {
        action = "SKIP_DUPLICATE";
      } else if (existingMatch) {
        const hasStatusInput = Boolean(statusRaw || finalStatusRaw || parsedDoj);
        const nextStatus = hasStatusInput ? status : existingMatch.status;
        const nextFinalStatus = finalStatus || existingMatch.finalStatus || "";
        const nextDoj = parsedDoj || existingMatch.joinedDate || null;
        const nextRemarks = remarks || existingMatch.remarks || "";

        const changes: string[] = [];
        if (hasStatusInput && nextStatus !== existingMatch.status) {
          changes.push(`Status: ${existingMatch.status} → ${nextStatus}`);
        }
        if (finalStatus && finalStatus !== (existingMatch.finalStatus || "")) {
          changes.push(
            `Final Status: ${existingMatch.finalStatus || "(blank)"} → ${finalStatus}`
          );
        }
        if (parsedDoj && parsedDoj !== (existingMatch.joinedDate || "")) {
          changes.push(`DOJ: ${parsedDoj}`);
        }
        if (remarks && remarks !== (existingMatch.remarks || "")) {
          changes.push("Remarks updated");
        }

        if (changes.length > 0) {
          action = "UPDATE_STATUS";
          updateSummary = changes.join(" · ");
          status = nextStatus;
          finalStatus = nextFinalStatus;
          void nextDoj;
          void nextRemarks;
        } else {
          action = "SKIP_DUPLICATE";
        }
      }

      const isDuplicate = action === "SKIP_DUPLICATE";
      if (mobile && errors.length === 0) {
        seenBatchMobiles.add(mobile);
      }

      return {
        rowNumber,
        fullName,
        mobile,
        alternateMobile: alternateMobile.toLowerCase() === "nil" || alternateMobile.toLowerCase() === "no" ? "" : alternateMobile,
        email,
        gender,
        age,
        qualification,
        department,
        address,
        clientName: resolvedClient?.name || clientNameRaw,
        clientId: resolvedClient?.id || "",
        jobCode: resolvedJob?.jobCode || jobCodeRaw,
        jobRequirementId: resolvedJob?.id || "",
        workLocation: workLocation || resolvedClient?.location || "",
        experienceYears: Number.isFinite(Number(expRaw)) ? Number(expRaw) : 0,
        sourceType,
        sourceDetail,
        vendorId: resolvedVendor?.id || null,
        vendorName: resolvedVendor?.name || vendorNameRaw,
        vendorInvoiceableDaysSnapshot: resolvedVendor?.invoiceableDays ?? null,
        lifecycleStage: deriveLifecycleStageFromStatus(status),
        status,
        finalStatus,
        sourcingDate: parsedSourcingDate,
        joinedDate: parsedDoj,
        remarks,
        attachmentFilename,
        attachmentKey: attKey,
        attachmentFound,
        action,
        existingCandidateId: existingMatch?.id || null,
        existingCandidateCode: existingMatch?.candidateCode || null,
        previousStatus: existingMatch?.status || null,
        previousFinalStatus: existingMatch?.finalStatus || null,
        updateSummary,
        isDuplicate,
        valid: errors.length === 0,
        errors,
      };
    });

    const errorRows = parsedRows
      .filter((r) => !r.valid)
      .map((r) => ({
        rowNumber: r.rowNumber,
        identifier: r.fullName || r.mobile || "(Blank Row)",
        errors: r.errors,
      }));

    if (mode === "error_workbook") {
      const errBuf = await generateErrorWorkbook("Sourced Import Errors", errorRows);
      return new NextResponse(new Uint8Array(errBuf), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": 'attachment; filename="stanco-sourced-import-errors.xlsx"',
        },
      });
    }

    if (mode === "preview") {
      return NextResponse.json({
        fileName: excelFile.name,
        zipFilesCount: attachmentMap.size,
        totalRows: parsedRows.length,
        validCount: parsedRows.filter((r) => r.valid && r.action === "CREATE").length,
        updateCount: parsedRows.filter((r) => r.valid && r.action === "UPDATE_STATUS").length,
        invalidCount: errorRows.length,
        duplicateCount: parsedRows.filter((r) => r.valid && r.action === "SKIP_DUPLICATE").length,
        rows: parsedRows.slice(0, 150),
      });
    }

    // Commit valid new rows + auto-mapped status updates safely inside transactions
    const validRows = parsedRows.filter((r) => r.valid && r.action === "CREATE");
    const updateRows = parsedRows.filter((r) => r.valid && r.action === "UPDATE_STATUS");
    const duplicateCount = parsedRows.filter((r) => r.valid && r.action === "SKIP_DUPLICATE").length;
    let seq =
      (await prisma.candidate.count({ where: { organizationId: user.organizationId } })) + 1;

    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = duplicateCount;
    let failedCount = errorRows.length;

    const jobFallbackCache = new Map<string, string>();
    for (const j of jobs) {
      if (!jobFallbackCache.has(j.clientId)) jobFallbackCache.set(j.clientId, j.id);
    }

    for (const row of validRows) {
      try {
        let jobId = row.jobRequirementId;
        if (!jobId) {
          jobId = jobFallbackCache.get(row.clientId) || "";
        }
        if (!jobId) {
          const clientObj = clientById.get(row.clientId);
          const jobCount = await prisma.jobRequirement.count({
            where: { organizationId: user.organizationId },
          });
          const createdJob = await prisma.jobRequirement.create({
            data: {
              organizationId: user.organizationId,
              clientId: row.clientId,
              jobCode: `JOB-${jobCount + 101}`,
              title: clientObj?.designation || "General Staffing Role",
              location: row.workLocation || clientObj?.location || "Chennai",
              openings: 1,
              assignedManagerId: clientObj?.managerId || null,
            },
          });
          jobId = createdJob.id;
          jobFallbackCache.set(row.clientId, jobId);
        }

        const savedCv =
          row.attachmentFound && row.attachmentKey
            ? await saveCvBuffer(
                user.organizationId,
                attachmentMap.get(row.attachmentKey)!.originalName,
                attachmentMap.get(row.attachmentKey)!.buffer
              )
            : null;

        let candidateCode = `CND-${String(seq).padStart(5, "0")}`;
        while (
          await prisma.candidate.findFirst({
            where: { organizationId: user.organizationId, candidateCode },
            select: { id: true },
          })
        ) {
          seq += 1;
          candidateCode = `CND-${String(seq).padStart(5, "0")}`;
        }
        seq += 1;

        await prisma.$transaction(async (tx) => {
          const created = await tx.candidate.create({
            data: {
              organizationId: user.organizationId,
              candidateCode,
              fullName: row.fullName,
              mobile: row.mobile,
              alternateMobile: row.alternateMobile,
              email: row.email,
              gender: row.gender,
              age: row.age,
              qualification: row.qualification,
              department: row.department,
              address: row.address,
              jobRequirementId: jobId,
              clientId: row.clientId,
              workLocation: row.workLocation,
              experienceYears: row.experienceYears,
              sourceType: row.sourceType,
              sourceDetail: row.sourceDetail,
              vendorId: row.vendorId,
              vendorInvoiceableDaysSnapshot: row.vendorInvoiceableDaysSnapshot,
              recruiterId: recruiterId!,
              sourcedByUserId: user.id,
              lifecycleStage: row.lifecycleStage,
              status: row.status,
              finalStatus: row.finalStatus,
              sourcingDate: row.sourcingDate,
              joinedDate: row.joinedDate,
              billedAt: row.status === "BILLED" ? new Date() : null,
              remarks: row.remarks,
            },
          });

          if (savedCv) {
            await tx.candidateAttachment.create({
              data: {
                organizationId: user.organizationId,
                candidateId: created.id,
                storedFileName: savedCv.storedFileName,
                originalName: savedCv.originalName,
                mimeType: savedCv.mimeType,
                sizeBytes: savedCv.sizeBytes,
                uploadedById: user.id,
              },
            });
          }

          await tx.candidateStatusHistory.create({
            data: {
              organizationId: user.organizationId,
              candidateId: created.id,
              fromStatus: "",
              toStatus: row.status,
              changedById: user.id,
              remarks: `Bulk imported from ${excelFile.name}`,
            },
          });
        });

        importedCount += 1;
      } catch (rowErr) {
        failedCount += 1;
        errorRows.push({
          rowNumber: row.rowNumber,
          identifier: row.fullName || row.mobile,
          errors: [rowErr instanceof Error ? rowErr.message : "Database insertion error."],
        });
      }
    }

    // Auto-map & update status for existing candidates found in re-uploaded Excel
    for (const row of updateRows) {
      if (!row.existingCandidateId) continue;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.candidate.update({
            where: { id: row.existingCandidateId! },
            data: {
              status: row.status,
              lifecycleStage: row.lifecycleStage,
              ...(row.finalStatus ? { finalStatus: row.finalStatus } : {}),
              ...(row.joinedDate ? { joinedDate: row.joinedDate } : {}),
              ...(row.status === "BILLED" ? { billedAt: new Date() } : {}),
              ...(row.remarks ? { remarks: row.remarks } : {}),
            },
          });

          await tx.candidateStatusHistory.create({
            data: {
              organizationId: user.organizationId,
              candidateId: row.existingCandidateId!,
              fromStatus: row.previousStatus || "",
              toStatus: row.status,
              changedById: user.id,
              remarks: `Auto-mapped from re-uploaded Excel (${excelFile.name}): ${row.updateSummary}`,
            },
          });
        });

        updatedCount += 1;
      } catch (rowErr) {
        failedCount += 1;
        errorRows.push({
          rowNumber: row.rowNumber,
          identifier: row.fullName || row.mobile,
          errors: [rowErr instanceof Error ? rowErr.message : "Failed to update existing candidate."],
        });
      }
    }

    const savedExcelCopy = await saveProtectedMediaBuffer(
      user.organizationId,
      "bulk_excels",
      excelFile.name,
      excelBuf
    );

    const batch = await prisma.importBatch.create({
      data: {
        organizationId: user.organizationId,
        importType: "SOURCED_CANDIDATES",
        fileName: excelFile.name,
        storedFileName: savedExcelCopy.storedFileName,
        totalRows: parsedRows.length,
        importedCount: importedCount + updatedCount,
        skippedCount,
        failedCount,
        errorsJson: JSON.stringify(errorRows.slice(0, 200)),
        uploadedById: user.id,
      },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "BULK_IMPORT_CANDIDATES",
      entityType: "ImportBatch",
      entityId: batch.id,
      changes: {
        fileName: excelFile.name,
        totalRows: parsedRows.length,
        importedCount,
        updatedCount,
        skippedCount,
        failedCount,
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({
      batchId: batch.id,
      totalRows: parsedRows.length,
      importedCount,
      updatedCount,
      skippedCount,
      duplicateCount,
      failedCount,
      errors: errorRows,
    });
  } catch (err) {
    console.error("Bulk candidate import error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process bulk import." },
      { status: 500 }
    );
  }
}
