import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { saveCvFile, validateCvFile } from "@/lib/storage";
import { candidateCreateSchema } from "@/lib/validators";
import { getTodayIso } from "@/lib/utils";
import { evaluateVendorInvoiceability } from "@/lib/invoiceable";
import { ACTIVE_LOCKED_STAGES, getCandidateHighestLifecycleStage } from "@/lib/lifecycle";
import { evaluateInternalReferral } from "@/lib/referrals";
import { computeRecruiterDailyMetrics } from "@/lib/auto-finalize-reports";

export async function GET(request: Request) {
  const auth = await requireApiUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const url = new URL(request.url);
  const mineOnly = url.searchParams.get("mine") === "1";

  const where: Record<string, unknown> = { organizationId: user.organizationId };
  if (mineOnly && user.recruiterId) {
    where.recruiterId = user.recruiterId;
  }

  const candidates = await prisma.candidate.findMany({
    where,
    include: {
      client: { select: { id: true, name: true } },
      jobRequirement: { select: { id: true, jobCode: true, title: true } },
      vendor: { select: { id: true, name: true, invoiceableDays: true } },
      recruiter: { include: { user: { select: { fullName: true } } } },
      sourcedByUser: { select: { id: true, fullName: true, role: true } },
      attachments: {
        orderBy: { createdAt: "desc" },
        include: { uploadedBy: { select: { fullName: true } } },
      },
      interviews: {
        orderBy: { interviewAt: "desc" },
        take: 1,
      },
      internalReferral: true,
      statusHistory: {
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { changedBy: { select: { fullName: true } } },
      },
    },
    orderBy: [{ sourcingDate: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ candidates });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const contentType = request.headers.get("content-type") || "";
    let rawPayload: Record<string, unknown> = {};
    let cvFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      for (const [key, value] of formData.entries()) {
        if (key === "cv" && value instanceof File && value.size > 0) {
          cvFile = value;
        } else if (typeof value === "string") {
          rawPayload[key] = value;
        }
      }
    } else {
      rawPayload = await request.json();
    }

    // CV upload is OPTIONAL — validate only when provided
    if (cvFile) {
      const cvCheck = validateCvFile(cvFile);
      if (!cvCheck.valid) {
        return NextResponse.json({ error: cvCheck.error }, { status: 400 });
      }
    }

    const parsed = candidateCreateSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid candidate details." },
        { status: 400 }
      );
    }

    // Resolve recruiter profile
    let recruiterId = user.recruiterId;
    if (!recruiterId) {
      const member = await prisma.teamMember.findFirst({
        where: {
          organizationId: user.organizationId,
          ...(user.managerId ? { managerId: user.managerId } : {}),
        },
        select: { id: true },
      });
      recruiterId = member?.id ?? null;
    }

    if (!recruiterId) {
      return NextResponse.json(
        { error: "No recruiter profile found to attribute this candidate." },
        { status: 400 }
      );
    }

    const client = await prisma.client.findFirst({
      where: { id: parsed.data.clientId, organizationId: user.organizationId },
    });
    if (!client) {
      return NextResponse.json({ error: "Selected client not found." }, { status: 404 });
    }

    // Allow Recruiters to submit to assigned clients OR cross-client active org clients
    let isCrossClient = false;
    if (user.role === "RECRUITER") {
      if (client.status === "CLOSED") {
        return NextResponse.json(
          { error: `Client '${client.name}' is closed and not accepting new candidates.` },
          { status: 400 }
        );
      }
      const assignment = await prisma.clientTeamMemberAssignment.findFirst({
        where: {
          organizationId: user.organizationId,
          clientId: client.id,
          teamMemberId: recruiterId,
          isActive: true,
        },
        select: { id: true },
      });
      if (!assignment) {
        isCrossClient = true;
      }
    }
    void isCrossClient;

    // Internal Referral validation
    const isInternalReferral =
      parsed.data.sourceType === "INTERNAL_REFERRAL" ||
      (parsed.data.sourceType === "REFERRAL" &&
        parsed.data.sourceDetail.trim().toLowerCase() === "internal referral");

    let resolvedRefEmpCode = parsed.data.referringEmployeeCode.trim().toUpperCase();
    let resolvedRefEmpName = parsed.data.referringEmployeeName.trim();

    if (isInternalReferral) {
      if (!resolvedRefEmpCode) {
        return NextResponse.json(
          { error: "Referring Employee Code is required for Internal Referral entries." },
          { status: 400 }
        );
      }

      // Resolve referring employee from TeamMember, Manager, or Joined Candidate
      const [tm, mgr, joinedCand] = await Promise.all([
        prisma.teamMember.findFirst({
          where: { organizationId: user.organizationId, employeeCode: resolvedRefEmpCode },
          include: { user: { select: { fullName: true } } },
        }),
        prisma.manager.findFirst({
          where: { organizationId: user.organizationId, employeeCode: resolvedRefEmpCode },
          include: { user: { select: { fullName: true } } },
        }),
        prisma.candidate.findFirst({
          where: {
            organizationId: user.organizationId,
            candidateCode: resolvedRefEmpCode,
            status: { in: ["JOINED", "BILLED"] },
          },
          select: { fullName: true },
        }),
      ]);

      const foundName = tm?.user.fullName || mgr?.user.fullName || joinedCand?.fullName || "";
      if (!foundName && !resolvedRefEmpName) {
        return NextResponse.json(
          {
            error: `Referring Employee Code '${resolvedRefEmpCode}' was not found in employee or joined associate records.`,
          },
          { status: 400 }
        );
      }
      if (foundName) resolvedRefEmpName = foundName;
    }

    // Backend Duplicate Active-Assignment Protection (enforced regardless of frontend)
    const normalizedMobile = parsed.data.mobile.replace(/\s+/g, "").trim();
    const existingCandidates = await prisma.candidate.findMany({
      where: {
        organizationId: user.organizationId,
        mobile: normalizedMobile,
      },
      include: {
        client: { select: { name: true } },
        jobRequirement: { select: { jobCode: true, title: true } },
        recruiter: { include: { user: { select: { fullName: true } } } },
        sourcedByUser: { select: { fullName: true } },
        interviews: { select: { status: true, result: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const activeConflict = existingCandidates.find((c) => {
      const stage = getCandidateHighestLifecycleStage({
        id: c.id,
        status: c.status,
        lifecycleStage: c.lifecycleStage,
        joinedDate: c.joinedDate,
        billedAt: c.billedAt,
        invoiceRef: c.invoiceRef,
        interviews: c.interviews,
      });
      return (
        ACTIVE_LOCKED_STAGES.has(stage) &&
        !["REJECTED", "NOT_INTERESTED"].includes(c.status)
      );
    });

    if (activeConflict) {
      const ownerName =
        activeConflict.sourcedByUser?.fullName || activeConflict.recruiter.user.fullName;
      const stage = getCandidateHighestLifecycleStage({
        id: activeConflict.id,
        status: activeConflict.status,
        lifecycleStage: activeConflict.lifecycleStage,
        joinedDate: activeConflict.joinedDate,
        billedAt: activeConflict.billedAt,
        invoiceRef: activeConflict.invoiceRef,
        interviews: activeConflict.interviews,
      });
      return NextResponse.json(
        {
          error: `Duplicate active candidate blocked: ${activeConflict.fullName} (${activeConflict.candidateCode}) is already in stage '${stage}' for ${activeConflict.client.name} (${activeConflict.jobRequirement.jobCode}) under ${ownerName}. Request reassignment or Manager approval instead.`,
          duplicateCandidate: {
            id: activeConflict.id,
            candidateCode: activeConflict.candidateCode,
            fullName: activeConflict.fullName,
            mobile: activeConflict.mobile,
            clientName: activeConflict.client.name,
            jobCode: activeConflict.jobRequirement.jobCode,
            recruiterName: ownerName,
            lifecycleStage: stage,
            status: activeConflict.status,
          },
        },
        { status: 409 }
      );
    }

    const duplicateCandidate = existingCandidates[0] || null;

    // Resolve or create JobRequirement
    let jobId = parsed.data.jobRequirementId || "";
    if (jobId) {
      const jobExists = await prisma.jobRequirement.findFirst({
        where: { id: jobId, organizationId: user.organizationId, clientId: client.id },
        select: { id: true },
      });
      if (!jobExists) jobId = "";
    }
    if (!jobId) {
      const existingJob = await prisma.jobRequirement.findFirst({
        where: { organizationId: user.organizationId, clientId: client.id },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      if (existingJob) {
        jobId = existingJob.id;
      } else {
        const count = await prisma.jobRequirement.count({
          where: { organizationId: user.organizationId },
        });
        const newJob = await prisma.jobRequirement.create({
          data: {
            organizationId: user.organizationId,
            clientId: client.id,
            jobCode: `JOB-${count + 101}`,
            title: client.designation || "General Staffing Role",
            location: parsed.data.workLocation || client.location,
            openings: Math.max(client.currentRequirement, 1),
            assignedManagerId: client.managerId,
          },
        });
        jobId = newJob.id;
      }
    }

    // Vendor validation & Invoiceable Days snapshot
    let vendorId: string | null = null;
    let vendorInvoiceableDaysSnapshot: number | null = null;
    let invoiceableWarning: string | null = null;

    if (parsed.data.sourceType === "VENDOR") {
      if (!parsed.data.vendorId) {
        return NextResponse.json(
          { error: "Please select a Vendor when Recruitment Source is Vendor." },
          { status: 400 }
        );
      }
      const vendor = await prisma.vendor.findFirst({
        where: {
          id: parsed.data.vendorId,
          organizationId: user.organizationId,
          approvalStatus: "APPROVED",
          status: "ACTIVE",
        },
      });
      if (!vendor) {
        return NextResponse.json(
          { error: "Selected vendor is not approved or is inactive." },
          { status: 400 }
        );
      }
      vendorId = vendor.id;
      vendorInvoiceableDaysSnapshot = vendor.invoiceableDays ?? null;
      if (vendor.invoiceableDays === null) {
        invoiceableWarning = `Vendor '${vendor.name}' does not have Invoiceable Days configured yet.`;
      }
    }

    // Automatically assign initial recruitment stage & status as SOURCED on new candidate creation
    const today = parsed.data.sourcingDate || getTodayIso();
    const status = "SOURCED";
    const lifecycleStage = "SOURCED";

    const joinedDate = parsed.data.joinedDate || null;
    const billedAt = null;

    const totalCandidates = await prisma.candidate.count({
      where: { organizationId: user.organizationId },
    });
    let seq = totalCandidates + 1;
    let candidateCode = `CND-${String(seq).padStart(5, "0")}`;
    while (
      await prisma.candidate.findFirst({
        where: { organizationId: user.organizationId, candidateCode },
      })
    ) {
      seq += 1;
      candidateCode = `CND-${String(seq).padStart(5, "0")}`;
    }

    const savedCv = cvFile ? await saveCvFile(user.organizationId, cvFile) : null;
    const refConfig = isInternalReferral
      ? await prisma.referralConfig.findUnique({ where: { organizationId: user.organizationId } })
      : null;

    const candidate = await prisma.$transaction(async (tx) => {
      const created = await tx.candidate.create({
        data: {
          organizationId: user.organizationId,
          candidateCode,
          fullName: parsed.data.fullName,
          mobile: normalizedMobile,
          alternateMobile: String(rawPayload.alternateMobile || "").trim(),
          email: parsed.data.email,
          jobRequirementId: jobId,
          clientId: client.id,
          workLocation: parsed.data.workLocation || client.location,
          experienceYears: parsed.data.experienceYears,
          qualification: parsed.data.qualification,
          department: String(rawPayload.department || "").trim(),
          gender: parsed.data.gender || "",
          age: parsed.data.age ?? null,
          address: parsed.data.address || "",
          sourceType: parsed.data.sourceType,
          sourceDetail: parsed.data.sourceDetail || "",
          vendorId,
          vendorInvoiceableDaysSnapshot,
          recruiterId: recruiterId!,
          sourcedByUserId: user.id,
          lifecycleStage,
          status,
          finalStatus: parsed.data.finalStatus || "",
          sourcingDate: today,
          joinedDate,
          billedAt,
          invoiceRef: parsed.data.invoiceRef || "",
          remarks: parsed.data.remarks,
        },
      });

      if (parsed.data.interviewDate) {
        const interviewDateStr = parsed.data.interviewDate || today;
        const interviewAt = new Date(`${interviewDateStr}T11:00:00`);

        await tx.interview.create({
          data: {
            organizationId: user.organizationId,
            candidateId: created.id,
            clientId: client.id,
            jobRequirementId: jobId,
            scheduledById: recruiterId!,
            interviewAt: Number.isNaN(interviewAt.getTime()) ? new Date() : interviewAt,
            mode: parsed.data.interviewMode,
            location: parsed.data.workLocation || client.location,
            status: "SCHEDULED",
            result: "PENDING",
            remarks: parsed.data.remarks,
          },
        });
      }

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
          toStatus: status,
          changedById: user.id,
          remarks: `Initial status (${status}) / stage (${lifecycleStage}) recorded.`,
        },
      });

      if (isInternalReferral) {
        const eligibilityDays = refConfig?.eligibilityDaysAfterDoj ?? 30;
        const paymentAmount = refConfig?.paymentAmount ?? 0;
        const leadDays = refConfig?.reminderLeadDays ?? 3;
        const evalRes = evaluateInternalReferral({
          doj: joinedDate,
          eligibilityDays,
          reminderLeadDays: leadDays,
          currentPaymentStatus: "PENDING",
        });

        await tx.internalReferral.create({
          data: {
            organizationId: user.organizationId,
            candidateId: created.id,
            recruiterId: recruiterId!,
            referringEmployeeCode: resolvedRefEmpCode,
            referringEmployeeName: resolvedRefEmpName,
            referredCandidateName: parsed.data.fullName,
            referredCandidateMobile: parsed.data.mobile,
            doj: joinedDate,
            eligibilityDaysSnapshot: eligibilityDays,
            paymentAmountSnapshot: paymentAmount,
            eligibleDate: evalRes.eligibleDate,
            reminderDate: evalRes.reminderDate,
            paymentStatus: evalRes.computedStatus,
            reminderSentAt: evalRes.reminderDue ? new Date() : null,
            remarks: parsed.data.remarks || "",
          },
        });

        if (evalRes.reminderDue) {
          await tx.notification.create({
            data: {
              organizationId: user.organizationId,
              recipientId: user.id,
              title: "Internal Referral Payout Reminder",
              message: `Referral for ${parsed.data.fullName} (referred by ${resolvedRefEmpCode}) reaches payout eligibility on ${evalRes.eligibleDate}.`,
              category: "SYSTEM",
              linkUrl: "/recruiter",
            },
          });
        }
      }

      return tx.candidate.findUnique({
        where: { id: created.id },
        include: {
          client: { select: { id: true, name: true } },
          jobRequirement: { select: { id: true, jobCode: true, title: true } },
          vendor: { select: { id: true, name: true, invoiceableDays: true } },
          recruiter: { include: { user: { select: { fullName: true } } } },
          sourcedByUser: { select: { id: true, fullName: true, role: true } },
          attachments: {
            orderBy: { createdAt: "desc" },
            include: { uploadedBy: { select: { fullName: true } } },
          },
          interviews: { orderBy: { interviewAt: "desc" }, take: 1 },
          internalReferral: true,
        },
      });
    });

    const invoiceability = candidate
      ? evaluateVendorInvoiceability({
          sourceType: candidate.sourceType,
          vendorInvoiceableDaysSnapshot: candidate.vendorInvoiceableDaysSnapshot,
          vendorCurrentInvoiceableDays: candidate.vendor?.invoiceableDays,
          joinedDate: candidate.joinedDate,
          status: candidate.status,
          billedAt: candidate.billedAt,
          invoiceRef: candidate.invoiceRef,
        })
      : null;

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "CREATE_CANDIDATE",
      entityType: "Candidate",
      entityId: candidate?.id ?? "",
      changes: {
        candidateCode,
        fullName: parsed.data.fullName,
        sourceType: parsed.data.sourceType,
        sourceDetail: parsed.data.sourceDetail,
        lifecycleStage,
        status,
        hasCv: Boolean(savedCv),
        isInternalReferral,
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    // Auto-save recruiter's daily report draft so entries survive refreshes & auto-submit at EOD
    if (user.role === "RECRUITER" && user.recruiterId && user.recruiterManagerId && candidate) {
      try {
        const existingDraft = await prisma.dailyReport.findUnique({
          where: {
            recruiterId_reportDate: {
              recruiterId: user.recruiterId,
              reportDate: candidate.sourcingDate,
            },
          },
          select: { id: true, status: true, isLocked: true, remarks: true },
        });
        if (!existingDraft || (!existingDraft.isLocked && existingDraft.status === "DRAFT")) {
          const metrics = await computeRecruiterDailyMetrics(
            user.organizationId,
            user.recruiterId,
            candidate.sourcingDate
          );
          await prisma.dailyReport.upsert({
            where: {
              recruiterId_reportDate: {
                recruiterId: user.recruiterId,
                reportDate: candidate.sourcingDate,
              },
            },
            update: {
              ...metrics,
              status: "DRAFT",
              remarks:
                existingDraft?.remarks ||
                "Auto-saved to today's daily draft (auto-submits at end of day).",
            },
            create: {
              organizationId: user.organizationId,
              reportDate: candidate.sourcingDate,
              recruiterId: user.recruiterId,
              managerId: user.recruiterManagerId,
              ...metrics,
              status: "DRAFT",
              cutoffStatus: "ON_TIME",
              isLocked: false,
              submittedAt: null,
              remarks: "Auto-saved to today's daily draft (auto-submits at end of day).",
            },
          });
        }
      } catch (draftErr) {
        console.error("Auto-save daily draft error:", draftErr);
      }
    }

    return NextResponse.json(
      {
        candidate,
        invoiceability,
        invoiceableWarning,
        duplicateWarning: duplicateCandidate
          ? `Note: Mobile number matches existing candidate ${duplicateCandidate.candidateCode} (${duplicateCandidate.fullName}).`
          : null,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create candidate error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save candidate entry." },
      { status: 500 }
    );
  }
}
