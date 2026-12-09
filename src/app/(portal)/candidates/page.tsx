import React from "react";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { CandidatesDirectoryClient } from "@/components/candidates-directory-client";

export default async function CandidatesDirectoryPage({
  searchParams,
}: {
  searchParams?: Promise<{ stage?: string; q?: string }>;
}) {
  const user = await requirePageUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"]);
  const sp = (await searchParams) || {};
  const canReviewReassignments = user.role === "MANAGER" || user.role === "SUPER_ADMIN";

  // Centralized Candidate Directory: all authorized roles can search the shared org repository
  const [candidates, reassignmentRequests] = await Promise.all([
    prisma.candidate.findMany({
      where: { organizationId: user.organizationId },
      include: {
        client: { select: { id: true, name: true } },
        jobRequirement: { select: { jobCode: true, title: true } },
        vendor: { select: { name: true, invoiceableDays: true } },
        recruiter: { include: { user: { select: { id: true, fullName: true } } } },
        sourcedByUser: { select: { id: true, fullName: true, role: true } },
        interviews: { select: { status: true, result: true } },
        attachments: {
          orderBy: { createdAt: "desc" },
          include: { uploadedBy: { select: { fullName: true } } },
        },
      },
      orderBy: [{ sourcingDate: "desc" }, { createdAt: "desc" }],
    }),
    canReviewReassignments
      ? prisma.candidateReassignmentRequest.findMany({
          where: {
            organizationId: user.organizationId,
            status: "PENDING",
          },
          include: {
            candidate: {
              select: {
                id: true,
                candidateCode: true,
                fullName: true,
                mobile: true,
                lifecycleStage: true,
                client: { select: { name: true } },
              },
            },
            requestedBy: { select: { fullName: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
  ]);

  const targetClientIds = Array.from(
    new Set(reassignmentRequests.map((r) => r.targetClientId).filter((v): v is string => Boolean(v)))
  );
  const targetJobIds = Array.from(
    new Set(reassignmentRequests.map((r) => r.targetJobId).filter((v): v is string => Boolean(v)))
  );
  const [targetClients, targetJobs] = await Promise.all([
    targetClientIds.length > 0
      ? prisma.client.findMany({
          where: { id: { in: targetClientIds } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    targetJobIds.length > 0
      ? prisma.jobRequirement.findMany({
          where: { id: { in: targetJobIds } },
          select: { id: true, jobCode: true, title: true },
        })
      : Promise.resolve([]),
  ]);
  const clientNameMap = new Map(targetClients.map((c) => [c.id, c.name]));
  const jobLabelMap = new Map(targetJobs.map((j) => [j.id, `${j.jobCode} · ${j.title}`]));

  const rows = candidates.map((c) => ({
    id: c.id,
    candidateCode: c.candidateCode,
    fullName: c.fullName,
    mobile: c.mobile,
    email: c.email,
    gender: c.gender || "",
    age: c.age ?? null,
    address: c.address || "",
    experienceYears: c.experienceYears,
    clientName: c.client.name,
    jobCode: c.jobRequirement.jobCode,
    jobTitle: c.jobRequirement.title,
    workLocation: c.workLocation,
    sourceType: c.sourceType,
    sourceDetail: c.sourceDetail || "",
    vendorName: c.vendor?.name || null,
    vendorInvoiceableDays: c.vendor?.invoiceableDays ?? null,
    vendorInvoiceableDaysSnapshot: c.vendorInvoiceableDaysSnapshot ?? null,
    recruiterId: c.recruiterId,
    recruiterName: c.sourcedByUser?.fullName || c.recruiter.user.fullName,
    sourcedByRole: c.sourcedByUser?.role || "RECRUITER",
    sourcedByUserId: c.sourcedByUserId || c.recruiter.user.id,
    lifecycleStage: c.lifecycleStage || "SOURCED",
    status: c.status,
    finalStatus: c.finalStatus || "",
    sourcingDate: c.sourcingDate,
    offeredAt: c.offeredAt ? c.offeredAt.toISOString() : null,
    joinedDate: c.joinedDate || null,
    billedAt: c.billedAt ? c.billedAt.toISOString() : null,
    interviews: c.interviews,
    attachment: c.attachments[0]
      ? {
          id: c.attachments[0].id,
          originalName: c.attachments[0].originalName,
          mimeType: c.attachments[0].mimeType,
          sizeBytes: c.attachments[0].sizeBytes,
          uploadedByName: c.attachments[0].uploadedBy?.fullName || c.recruiter.user.fullName,
          createdAt: c.attachments[0].createdAt.toISOString(),
        }
      : null,
  }));

  return (
    <CandidatesDirectoryClient
      currentUserRole={user.role}
      currentUserId={user.id}
      currentRecruiterId={user.recruiterId}
      initialStage={sp.stage || ""}
      initialQuery={sp.q || ""}
      initialCandidates={rows}
      initialReassignmentRequests={reassignmentRequests.map((r) => ({
        id: r.id,
        candidateCode: r.candidate.candidateCode,
        candidateName: r.candidate.fullName,
        candidateMobile: r.candidate.mobile,
        currentStage: r.candidate.lifecycleStage,
        currentClientName: r.candidate.client.name,
        targetClientName: (r.targetClientId && clientNameMap.get(r.targetClientId)) || "Selected Client",
        targetJobTitle: (r.targetJobId && jobLabelMap.get(r.targetJobId)) || "Auto-mapped role",
        requestedByName: r.requestedBy.fullName,
        reason: r.reason,
        createdAt: r.createdAt.toISOString(),
      }))}
    />
  );
}
