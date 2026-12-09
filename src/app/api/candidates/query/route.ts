import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import {
  ACTIVE_LOCKED_STAGES,
  candidateMatchesLifecycleStage,
  getCandidateHighestLifecycleStage,
  LIFECYCLE_STAGE_LABELS,
  normalizeLifecycleStage,
} from "@/lib/lifecycle";
import { applyFilterGroup, parseFilterParam, type FilterFieldType } from "@/lib/filter-engine";
import { getEffectivePermission } from "@/lib/permissions";

export async function GET(request: NextRequest) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const sp = request.nextUrl.searchParams;
  const scope = (sp.get("scope") || "directory").toLowerCase(); // directory | mine
  const search = (sp.get("search") || "").trim().toLowerCase();
  const stageParam = sp.get("stage");
  const sortBy = sp.get("sortBy") || "createdAt";
  const sortDir = sp.get("sortDir") === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(sp.get("page") || 1) || 1);
  const pageSize = Math.min(200, Math.max(10, Number(sp.get("pageSize") || 50) || 50));
  const filterGroup = parseFilterParam(sp.get("filters"));

  const featureKey = scope === "mine" ? "MY_SOURCED_CANDIDATES" : "CANDIDATE_DIRECTORY";
  const perm = await getEffectivePermission(user, featureKey);
  if (!perm.canView && user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Access denied for this view." }, { status: 403 });
  }

  // Build base DB where clause respecting RBAC & scope
  const where: Record<string, unknown> = {
    organizationId: user.organizationId,
  };

  if (scope === "mine") {
    if (user.role === "RECRUITER" && user.recruiterId) {
      where.recruiterId = user.recruiterId;
    } else if (user.role === "MANAGER" && user.managerId) {
      where.recruiter = { managerId: user.managerId };
    }
  } else {
    // Central directory: organization-wide visibility (or team-scoped if configured for manager)
    if (perm.dataScope === "OWN" && user.recruiterId) {
      where.recruiterId = user.recruiterId;
    } else if (perm.dataScope === "TEAM" && user.managerId) {
      where.recruiter = { managerId: user.managerId };
    }
  }

  const rawCandidates = await prisma.candidate.findMany({
    where,
    include: {
      client: { select: { id: true, name: true, location: true } },
      jobRequirement: { select: { id: true, jobCode: true, title: true } },
      vendor: { select: { id: true, name: true } },
      recruiter: {
        select: {
          id: true,
          employeeCode: true,
          user: { select: { id: true, fullName: true } },
        },
      },
      attachments: {
        select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
        orderBy: { createdAt: "desc" },
      },
      interviews: {
        select: { id: true, status: true, result: true, interviewAt: true },
        orderBy: { interviewAt: "desc" },
      },
      statusHistory: {
        select: { id: true, fromStatus: true, toStatus: true, remarks: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 10,
      },
      reassignmentRequests: {
        where: { status: "PENDING" },
        select: { id: true, status: true, reason: true, createdAt: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  // Compute enriched rows
  const enriched = rawCandidates.map((c) => {
    const stage = getCandidateHighestLifecycleStage(c);
    const isActiveLocked = ACTIVE_LOCKED_STAGES.has(stage);
    const isOwn = Boolean(user.recruiterId && c.recruiterId === user.recruiterId);
    return {
      id: c.id,
      candidateCode: c.candidateCode,
      fullName: c.fullName,
      mobile: c.mobile,
      alternateMobile: c.alternateMobile,
      email: c.email,
      workLocation: c.workLocation,
      experienceYears: c.experienceYears,
      qualification: c.qualification,
      department: c.department,
      gender: c.gender,
      age: c.age,
      address: c.address,
      sourceType: c.sourceType,
      sourceDetail: c.sourceDetail,
      sourcingDate: c.sourcingDate,
      joinedDate: c.joinedDate,
      offeredAt: c.offeredAt ? c.offeredAt.toISOString() : null,
      billedAt: c.billedAt ? c.billedAt.toISOString() : null,
      invoiceRef: c.invoiceRef,
      remarks: c.remarks,
      status: c.status,
      lifecycleStage: stage,
      lifecycleLabel: LIFECYCLE_STAGE_LABELS[stage],
      availabilityStatus: isActiveLocked ? "ACTIVE_LOCKED" : "AVAILABLE",
      isOwn,
      hasCv: c.attachments.length > 0,
      attachments: c.attachments,
      clientId: c.client.id,
      clientName: c.client.name,
      jobRequirementId: c.jobRequirement.id,
      jobCode: c.jobRequirement.jobCode,
      jobTitle: c.jobRequirement.title,
      vendorId: c.vendor?.id ?? null,
      vendorName: c.vendor?.name ?? "",
      recruiterId: c.recruiter.id,
      recruiterName: c.recruiter.user.fullName,
      recruiterCode: c.recruiter.employeeCode,
      interviewsCount: c.interviews.length,
      pendingReassignmentCount: c.reassignmentRequests.length,
      statusHistory: c.statusHistory.map((h) => ({
        id: h.id,
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        remarks: h.remarks,
        createdAt: h.createdAt.toISOString(),
      })),
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    };
  });

  // Quick search filter
  let filtered = enriched;
  if (search) {
    filtered = filtered.filter((c) =>
      [
        c.fullName,
        c.candidateCode,
        c.mobile,
        c.email,
        c.clientName,
        c.jobTitle,
        c.jobCode,
        c.workLocation,
        c.qualification,
        c.vendorName,
        c.recruiterName,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search)
    );
  }

  // Stage quick filter (supports canonical stage keys like TO_BE_JOINED, JOINED, BILLED, SOURCED)
  if (stageParam && stageParam !== "ALL") {
    const normalized = normalizeLifecycleStage(stageParam);
    if (normalized) {
      filtered = filtered.filter((c) => {
        const raw = rawCandidates.find((r) => r.id === c.id);
        return raw ? candidateMatchesLifecycleStage(raw, normalized) : c.lifecycleStage === normalized;
      });
    } else {
      filtered = filtered.filter((c) => c.status.toUpperCase() === stageParam.toUpperCase());
    }
  }

  // Advanced Filter Builder rules
  const fieldGetters: Record<
    string,
    { type: FilterFieldType; get: (item: (typeof enriched)[number]) => unknown }
  > = {
    fullName: { type: "text", get: (c) => c.fullName },
    candidateCode: { type: "text", get: (c) => c.candidateCode },
    mobile: { type: "text", get: (c) => c.mobile },
    email: { type: "text", get: (c) => c.email },
    clientName: { type: "dropdown", get: (c) => c.clientName },
    jobTitle: { type: "text", get: (c) => c.jobTitle },
    lifecycleStage: { type: "dropdown", get: (c) => c.lifecycleStage },
    status: { type: "dropdown", get: (c) => c.status },
    sourceType: { type: "dropdown", get: (c) => c.sourceType },
    vendorName: { type: "text", get: (c) => c.vendorName },
    recruiterName: { type: "dropdown", get: (c) => c.recruiterName },
    workLocation: { type: "text", get: (c) => c.workLocation },
    qualification: { type: "text", get: (c) => c.qualification },
    department: { type: "text", get: (c) => c.department },
    gender: { type: "dropdown", get: (c) => c.gender },
    experienceYears: { type: "number", get: (c) => c.experienceYears },
    age: { type: "number", get: (c) => c.age },
    sourcingDate: { type: "date", get: (c) => c.sourcingDate },
    joinedDate: { type: "date", get: (c) => c.joinedDate },
    availabilityStatus: { type: "dropdown", get: (c) => c.availabilityStatus },
    hasCv: { type: "boolean", get: (c) => c.hasCv },
    remarks: { type: "text", get: (c) => c.remarks },
  };

  filtered = applyFilterGroup(filtered, filterGroup, fieldGetters);

  // Sorting
  filtered.sort((a, b) => {
    const aVal = (a as Record<string, unknown>)[sortBy];
    const bVal = (b as Record<string, unknown>)[sortBy];
    if (typeof aVal === "number" && typeof bVal === "number") {
      return sortDir === "asc" ? aVal - bVal : bVal - aVal;
    }
    const as = String(aVal ?? "").toLowerCase();
    const bs = String(bVal ?? "").toLowerCase();
    if (as < bs) return sortDir === "asc" ? -1 : 1;
    if (as > bs) return sortDir === "asc" ? 1 : -1;
    return 0;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const items = filtered.slice(startIdx, startIdx + pageSize);

  // Summary counts over the scoped dataset (pre-stage filter)
  const stageCounts = {
    SOURCED: enriched.length,
    TO_BE_INTERVIEWED: rawCandidates.filter((c) => candidateMatchesLifecycleStage(c, "TO_BE_INTERVIEWED")).length,
    INTERVIEWED: rawCandidates.filter((c) => candidateMatchesLifecycleStage(c, "INTERVIEWED")).length,
    TO_BE_JOINED: rawCandidates.filter((c) => candidateMatchesLifecycleStage(c, "TO_BE_JOINED")).length,
    JOINED: rawCandidates.filter((c) => candidateMatchesLifecycleStage(c, "JOINED")).length,
    BILLED: rawCandidates.filter((c) => candidateMatchesLifecycleStage(c, "BILLED")).length,
  };

  return NextResponse.json({
    items,
    pagination: {
      page: safePage,
      pageSize,
      total,
      totalPages,
    },
    stageCounts,
    permissions: perm,
    facets: {
      clients: Array.from(new Set(enriched.map((c) => c.clientName))).sort(),
      recruiters: Array.from(new Set(enriched.map((c) => c.recruiterName))).sort(),
      sourceTypes: Array.from(new Set(enriched.map((c) => c.sourceType))).sort(),
    },
  });
}
