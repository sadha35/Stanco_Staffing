import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import {
  getCandidateHighestLifecycleStage,
  LIFECYCLE_STAGE_LABELS,
} from "@/lib/lifecycle";
import { applyFilterGroup, parseFilterParam, type FilterFieldType } from "@/lib/filter-engine";
import { buildRecruiterPerformanceData, resolveTimelineRange } from "@/lib/performance";
import { getEffectivePermission } from "@/lib/permissions";

export type ReportDataSource =
  | "candidate_directory"
  | "my_sourced_candidates"
  | "recruitment_lifecycle"
  | "daily_reports"
  | "recruiter_performance"
  | "vendor_directory"
  | "college_directory"
  | "clients_requirements";

interface ReportPayload {
  source: ReportDataSource;
  fields?: string[];
  format?: "json" | "xlsx" | "csv";
  dateFrom?: string;
  dateTo?: string;
  filters?: string;
  search?: string;
}

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function POST(request: NextRequest) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const perm = await getEffectivePermission(user, "INSTANT_REPORTS");
  if (!perm.canView && !perm.canExport && user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Report export is not permitted for your account." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as ReportPayload | null;
  if (!body || !body.source) {
    return NextResponse.json({ error: "Report data source is required." }, { status: 400 });
  }

  const { source, format = "xlsx", dateFrom = "", dateTo = "", search = "" } = body;
  const filterGroup = parseFilterParam(body.filters);
  const searchLower = search.trim().toLowerCase();

  let rows: Array<Record<string, unknown>> = [];
  let defaultColumns: Array<{ key: string; label: string }> = [];

  if (
    source === "candidate_directory" ||
    source === "my_sourced_candidates" ||
    source === "recruitment_lifecycle"
  ) {
    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (source === "my_sourced_candidates") {
      if (user.role === "RECRUITER" && user.recruiterId) {
        where.recruiterId = user.recruiterId;
      } else if (user.role === "MANAGER" && user.managerId) {
        where.recruiter = { managerId: user.managerId };
      }
    } else if (user.role === "MANAGER" && user.managerId && source === "recruitment_lifecycle") {
      where.recruiter = { managerId: user.managerId };
    } else if (user.role === "RECRUITER" && user.recruiterId && source === "recruitment_lifecycle") {
      where.recruiterId = user.recruiterId;
    }

    if (dateFrom || dateTo) {
      where.sourcingDate = {
        ...(dateFrom ? { gte: dateFrom } : {}),
        ...(dateTo ? { lte: dateTo } : {}),
      };
    }

    const candidates = await prisma.candidate.findMany({
      where,
      include: {
        client: { select: { name: true } },
        jobRequirement: { select: { jobCode: true, title: true } },
        vendor: { select: { name: true } },
        recruiter: { select: { employeeCode: true, user: { select: { fullName: true } } } },
        interviews: { select: { status: true, result: true } },
        attachments: { select: { id: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    defaultColumns = [
      { key: "candidateCode", label: "Candidate Code" },
      { key: "fullName", label: "Candidate Name" },
      { key: "mobile", label: "Mobile" },
      { key: "email", label: "Email" },
      { key: "clientName", label: "Client" },
      { key: "jobTitle", label: "Job Requirement" },
      { key: "lifecycleLabel", label: "Lifecycle Stage" },
      { key: "status", label: "Current Status" },
      { key: "sourceType", label: "Source Type" },
      { key: "vendorName", label: "Vendor" },
      { key: "recruiterName", label: "Recruiter" },
      { key: "workLocation", label: "Location" },
      { key: "qualification", label: "Qualification" },
      { key: "experienceYears", label: "Experience (Yrs)" },
      { key: "sourcingDate", label: "Sourcing Date" },
      { key: "joinedDate", label: "Joined Date" },
      { key: "invoiceRef", label: "Invoice Ref" },
      { key: "hasCv", label: "CV Attached" },
      { key: "remarks", label: "Remarks" },
    ];

    rows = candidates.map((c) => {
      const stage = getCandidateHighestLifecycleStage(c);
      return {
        candidateCode: c.candidateCode,
        fullName: c.fullName,
        mobile: c.mobile,
        email: c.email,
        clientName: c.client.name,
        jobTitle: `${c.jobRequirement.jobCode} - ${c.jobRequirement.title}`,
        lifecycleStage: stage,
        lifecycleLabel: LIFECYCLE_STAGE_LABELS[stage],
        status: c.status,
        sourceType: c.sourceType,
        vendorName: c.vendor?.name || "",
        recruiterName: c.recruiter.user.fullName,
        workLocation: c.workLocation,
        qualification: c.qualification,
        experienceYears: c.experienceYears,
        sourcingDate: c.sourcingDate,
        joinedDate: c.joinedDate || "",
        invoiceRef: c.invoiceRef || "",
        hasCv: c.attachments.length > 0 ? "Yes" : "No",
        remarks: c.remarks || "",
      };
    });
  } else if (source === "daily_reports") {
    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (user.role === "RECRUITER" && user.recruiterId) {
      where.recruiterId = user.recruiterId;
    } else if (user.role === "MANAGER" && user.managerId) {
      where.managerId = user.managerId;
    }
    if (dateFrom || dateTo) {
      where.reportDate = {
        ...(dateFrom ? { gte: dateFrom } : {}),
        ...(dateTo ? { lte: dateTo } : {}),
      };
    }

    const reports = await prisma.dailyReport.findMany({
      where,
      include: {
        recruiter: { select: { employeeCode: true, user: { select: { fullName: true } } } },
        reviewedBy: { select: { fullName: true } },
      },
      orderBy: [{ reportDate: "desc" }, { updatedAt: "desc" }],
    });

    defaultColumns = [
      { key: "reportDate", label: "Report Date" },
      { key: "recruiterName", label: "Recruiter" },
      { key: "employeeCode", label: "Employee Code" },
      { key: "totalSourced", label: "Sourced" },
      { key: "interviewsScheduled", label: "Interviews Scheduled" },
      { key: "interviewsAttended", label: "Interviewed" },
      { key: "selected", label: "To Be Joined" },
      { key: "joined", label: "Joined" },
      { key: "dailyTarget", label: "Target" },
      { key: "achievementPct", label: "Achievement %" },
      { key: "cutoffStatus", label: "Cut-off Status" },
      { key: "status", label: "Verification Status" },
      { key: "reviewedBy", label: "Reviewed By" },
      { key: "remarks", label: "Recruiter Remarks" },
      { key: "managerRemarks", label: "Manager Remarks" },
    ];

    rows = reports.map((r) => ({
      reportDate: r.reportDate,
      recruiterName: r.recruiter.user.fullName,
      employeeCode: r.recruiter.employeeCode,
      totalSourced: r.totalSourced,
      interviewsScheduled: r.interviewsScheduled,
      interviewsAttended: r.interviewsAttended,
      selected: r.selected,
      joined: r.joined,
      dailyTarget: r.dailyTarget,
      achievementPct: r.achievementPct,
      cutoffStatus: r.cutoffStatus,
      status: r.status,
      reviewedBy: r.reviewedBy?.fullName || "",
      remarks: r.remarks,
      managerRemarks: r.managerRemarks,
    }));
  } else if (source === "recruiter_performance") {
    const range = resolveTimelineRange(
      dateFrom && dateTo ? "custom" : "this_month",
      dateFrom || null,
      dateTo || null
    );
    const summaries = await buildRecruiterPerformanceData({
      organizationId: user.organizationId,
      recruiterIds: user.role === "RECRUITER" && user.recruiterId ? [user.recruiterId] : undefined,
      managerId: user.role === "MANAGER" ? user.managerId : null,
      range,
    });

    defaultColumns = [
      { key: "employeeCode", label: "Employee ID" },
      { key: "fullName", label: "Recruiter Name" },
      { key: "teamName", label: "Team" },
      { key: "sourced", label: "Sourced" },
      { key: "toBeInterviewed", label: "To Be Interviewed" },
      { key: "interviewed", label: "Interviewed" },
      { key: "toBeJoined", label: "To Be Joined" },
      { key: "joined", label: "Joined" },
      { key: "billed", label: "Billed" },
      { key: "assignedTarget", label: "Assigned Target" },
      { key: "achieved", label: "Achieved" },
      { key: "remaining", label: "Remaining" },
      { key: "targetAchievementPct", label: "Target Achievement %" },
      { key: "recruitmentConversionPct", label: "Recruitment Conversion %" },
    ];

    rows = summaries.map((s) => ({
      employeeCode: s.employeeCode,
      fullName: s.fullName,
      teamName: s.teamName,
      sourced: s.sourced,
      toBeInterviewed: s.toBeInterviewed,
      interviewed: s.interviewed,
      toBeJoined: s.toBeJoined,
      joined: s.joined,
      billed: s.billed,
      assignedTarget: s.assignedTarget,
      achieved: s.achieved,
      remaining: s.remaining,
      targetAchievementPct: s.targetAchievementPct ?? "N/A",
      recruitmentConversionPct: s.recruitmentConversionPct ?? "N/A",
    }));
  } else if (source === "vendor_directory") {
    const vendors = await prisma.vendor.findMany({
      where: { organizationId: user.organizationId },
      include: {
        submittedBy: { select: { fullName: true } },
        reviewedBy: { select: { fullName: true } },
      },
      orderBy: { name: "asc" },
    });

    defaultColumns = [
      { key: "name", label: "Vendor Name" },
      { key: "contactPerson", label: "Contact Person" },
      { key: "phone", label: "Phone" },
      { key: "email", label: "Email" },
      { key: "city", label: "City" },
      { key: "address", label: "Address" },
      { key: "commercialTerms", label: "Commercial Terms" },
      { key: "invoiceableDays", label: "Invoiceable Days" },
      { key: "status", label: "Status" },
      { key: "approvalStatus", label: "Approval Status" },
      { key: "submittedBy", label: "Submitted By" },
      { key: "reviewedBy", label: "Reviewed By" },
    ];

    rows = vendors.map((v) => ({
      name: v.name,
      contactPerson: v.contactPerson,
      phone: v.phone,
      email: v.email,
      city: v.city,
      address: v.address,
      commercialTerms: v.commercialTerms,
      invoiceableDays: v.invoiceableDays ?? "",
      status: v.status,
      approvalStatus: v.approvalStatus,
      submittedBy: v.submittedBy?.fullName || "",
      reviewedBy: v.reviewedBy?.fullName || "",
    }));
  } else if (source === "college_directory") {
    const colleges = await prisma.directoryEntry.findMany({
      where: { organizationId: user.organizationId, recordType: "COLLEGE" },
      orderBy: [{ city: "asc" }, { name: "asc" }],
    });

    defaultColumns = [
      { key: "name", label: "College Name" },
      { key: "city", label: "City" },
      { key: "state", label: "State" },
      { key: "contactPerson", label: "Placement Officer" },
      { key: "designation", label: "Designation" },
      { key: "primaryPhone", label: "Primary Phone" },
      { key: "email", label: "Email" },
      { key: "courses", label: "Courses" },
      { key: "category", label: "Category" },
      { key: "isActive", label: "Active" },
      { key: "notes", label: "Notes" },
    ];

    rows = colleges.map((c) => ({
      name: c.name,
      city: c.city,
      state: c.state,
      contactPerson: c.contactPerson,
      designation: c.designation,
      primaryPhone: c.primaryPhone,
      email: c.email,
      courses: c.courses,
      category: c.category,
      isActive: c.isActive ? "Active" : "Inactive",
      notes: c.notes,
    }));
  } else if (source === "clients_requirements") {
    const jobs = await prisma.jobRequirement.findMany({
      where: {
        organizationId: user.organizationId,
        ...(user.role === "MANAGER" && user.managerId ? { client: { managerId: user.managerId } } : {}),
      },
      include: {
        client: { select: { name: true, industry: true, location: true, status: true } },
        recruiterAssignments: {
          where: { isActive: true },
          include: { teamMember: { include: { user: { select: { fullName: true } } } } },
        },
        vendorAssignments: {
          where: { isActive: true },
          include: { vendor: { select: { name: true } } },
        },
        _count: { select: { candidates: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    defaultColumns = [
      { key: "clientName", label: "Client" },
      { key: "industry", label: "Industry" },
      { key: "jobCode", label: "Job Code" },
      { key: "title", label: "Role / Title" },
      { key: "department", label: "Department" },
      { key: "location", label: "Location" },
      { key: "openings", label: "Openings" },
      { key: "salary", label: "Salary" },
      { key: "employeeBenefits", label: "Employee Benefits" },
      { key: "qualification", label: "Qualification" },
      { key: "experience", label: "Experience" },
      { key: "deadline", label: "Deadline" },
      { key: "priority", label: "Priority" },
      { key: "status", label: "Status" },
      { key: "assignedRecruiters", label: "Assigned Recruiters" },
      { key: "assignedVendors", label: "Assigned Vendors" },
      { key: "sourcedCount", label: "Sourced Profiles" },
    ];

    rows = jobs.map((j) => ({
      clientName: j.client.name,
      industry: j.client.industry,
      jobCode: j.jobCode,
      title: j.title,
      department: j.department,
      location: j.location,
      openings: j.openings,
      salary: j.salary,
      employeeBenefits: j.employeeBenefits,
      qualification: j.qualification,
      experience: j.experience,
      deadline: j.deadline || "",
      priority: j.priority,
      status: j.status,
      assignedRecruiters: j.recruiterAssignments
        .map((a) => a.teamMember.user.fullName)
        .join(", "),
      assignedVendors: j.vendorAssignments.map((v) => v.vendor.name).join(", "),
      sourcedCount: j._count.candidates,
    }));
  }

  // Apply quick search
  if (searchLower) {
    rows = rows.filter((r) =>
      Object.values(r)
        .map((v) => String(v ?? ""))
        .join(" ")
        .toLowerCase()
        .includes(searchLower)
    );
  }

  // Apply FilterGroup
  if (filterGroup.conditions.length > 0 && rows.length > 0) {
    const getters: Record<
      string,
      { type: FilterFieldType; get: (item: Record<string, unknown>) => unknown }
    > = {};
    for (const col of defaultColumns) {
      getters[col.key] = {
        type: col.key.toLowerCase().includes("date") || col.key === "deadline"
          ? "date"
          : typeof rows[0][col.key] === "number"
            ? "number"
            : "text",
        get: (item) => item[col.key],
      };
    }
    rows = applyFilterGroup(rows, filterGroup, getters);
  }

  // Selected columns
  const selectedCols =
    Array.isArray(body.fields) && body.fields.length > 0
      ? defaultColumns.filter((c) => body.fields!.includes(c.key))
      : defaultColumns;
  const finalCols = selectedCols.length > 0 ? selectedCols : defaultColumns;

  if (format === "json") {
    return NextResponse.json({
      source,
      columns: finalCols,
      availableColumns: defaultColumns,
      totalRows: rows.length,
      previewRows: rows.slice(0, 50),
    });
  }

  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "csv") {
    const header = finalCols.map((c) => csvEscape(c.label)).join(",");
    const lines = rows.map((r) => finalCols.map((c) => csvEscape(r[c.key])).join(","));
    const csv = [header, ...lines].join("\r\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="stanco_${source}_${stamp}.csv"`,
      },
    });
  }

  // XLSX via ExcelJS
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Report");
  ws.columns = finalCols.map((c) => ({
    header: c.label,
    key: c.key,
    width: Math.max(16, c.label.length + 6),
  }));
  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF102840" },
  };
  for (const r of rows) {
    const out: Record<string, unknown> = {};
    for (const c of finalCols) {
      out[c.key] = r[c.key] ?? "";
    }
    ws.addRow(out);
  }
  const buffer = await wb.xlsx.writeBuffer();
  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="stanco_${source}_${stamp}.xlsx"`,
    },
  });
}
