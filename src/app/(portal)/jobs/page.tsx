import React from "react";
import { prisma } from "@/lib/prisma";
import { requirePageUser, resolveEffectiveManagerId } from "@/lib/auth";
import { JobsClient } from "@/components/jobs-client";

export default async function ActiveJobsPage() {
  const user = await requirePageUser();
  const canEdit = user.role === "MANAGER" || user.role === "SUPER_ADMIN";
  const managerId = await resolveEffectiveManagerId(user);

  const jobWhere: Record<string, unknown> = { organizationId: user.organizationId };
  const clientWhere: Record<string, unknown> = { organizationId: user.organizationId };

  if (user.role === "MANAGER" && managerId) {
    jobWhere.assignedManagerId = managerId;
    clientWhere.managerId = managerId;
  } else if (user.role === "RECRUITER") {
    const explicitAssignments = user.recruiterId
      ? await prisma.clientTeamMemberAssignment.findMany({
          where: {
            organizationId: user.organizationId,
            teamMemberId: user.recruiterId,
            isActive: true,
          },
          select: { clientId: true },
        })
      : [];
    const assignedIds = explicitAssignments.map((a) => a.clientId);
    jobWhere.clientId = { in: assignedIds.length > 0 ? assignedIds : ["__none__"] };
    clientWhere.id = { in: assignedIds.length > 0 ? assignedIds : ["__none__"] };
  }

  const [jobs, clients, manager] = await Promise.all([
    prisma.jobRequirement.findMany({
      where: jobWhere,
      include: {
        client: { select: { id: true, name: true } },
        _count: { select: { candidates: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.client.findMany({
      where: clientWhere,
      select: { id: true, name: true, location: true },
      orderBy: { name: "asc" },
    }),
    managerId
      ? prisma.manager.findUnique({
          where: { id: managerId },
          include: { user: { select: { fullName: true } } },
        })
      : Promise.resolve(null),
  ]);

  return (
    <JobsClient
      canEdit={canEdit}
      managerName={manager?.user.fullName || ""}
      clients={clients}
      initialJobs={jobs.map((j) => ({
        id: j.id,
        jobCode: j.jobCode,
        title: j.title,
        clientId: j.client.id,
        clientName: j.client.name,
        location: j.location,
        openings: j.openings,
        description: j.description || "",
        candidateCount: j._count.candidates,
        status: j.status as "OPEN" | "ON_HOLD" | "CLOSED",
        jdAttachmentOriginalName: j.jdAttachmentOriginalName || null,
        jdAttachmentMimeType: j.jdAttachmentMimeType || null,
      }))}
    />
  );
}
