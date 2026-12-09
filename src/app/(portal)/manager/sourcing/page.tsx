import React from "react";
import { prisma } from "@/lib/prisma";
import { requirePageUser, resolveEffectiveManagerId } from "@/lib/auth";
import { getTodayIso } from "@/lib/utils";
import { ManagerSourcingClient } from "@/components/manager-sourcing-client";

export default async function ManagerSourcingPage() {
  const user = await requirePageUser(["MANAGER", "SUPER_ADMIN"]);
  const today = getTodayIso();
  const managerId = await resolveEffectiveManagerId(user);

  const clientWhere: Record<string, unknown> = { organizationId: user.organizationId };
  if (user.role === "MANAGER" && managerId) {
    clientWhere.managerId = managerId;
  }

  const [clients, jobs, vendors, mySourcedCandidates, teamMembers] = await Promise.all([
    prisma.client.findMany({
      where: clientWhere,
      select: { id: true, name: true, location: true, designation: true },
      orderBy: { name: "asc" },
    }),
    prisma.jobRequirement.findMany({
      where: {
        organizationId: user.organizationId,
        NOT: { status: "CLOSED" },
        ...(user.role === "MANAGER" && managerId ? { client: { managerId } } : {}),
      },
      select: { id: true, clientId: true, jobCode: true, title: true, location: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.vendor.findMany({
      where: {
        organizationId: user.organizationId,
        status: "ACTIVE",
        approvalStatus: "APPROVED",
      },
      select: { id: true, name: true, invoiceableDays: true },
      orderBy: { name: "asc" },
    }),
    prisma.candidate.findMany({
      where: {
        organizationId: user.organizationId,
        sourcedByUserId: user.id,
      },
      include: {
        client: { select: { name: true } },
        jobRequirement: { select: { jobCode: true, title: true } },
        vendor: { select: { name: true } },
      },
      orderBy: [{ sourcingDate: "desc" }, { createdAt: "desc" }],
      take: 50,
    }),
    prisma.teamMember.findMany({
      where: {
        organizationId: user.organizationId,
        ...(user.role === "MANAGER" && managerId ? { managerId } : {}),
      },
      include: { user: { select: { fullName: true } } },
      orderBy: { employeeCode: "asc" },
    }),
  ]);

  return (
    <ManagerSourcingClient
      today={today}
      managerName={user.fullName}
      clients={clients}
      jobs={jobs}
      vendors={vendors}
      teamMembers={teamMembers.map((m) => ({ id: m.id, name: m.user.fullName }))}
      initialCandidates={mySourcedCandidates.map((c) => ({
        id: c.id,
        candidateCode: c.candidateCode,
        fullName: c.fullName,
        mobile: c.mobile,
        email: c.email,
        clientName: c.client.name,
        jobCode: c.jobRequirement.jobCode,
        jobTitle: c.jobRequirement.title,
        sourceType: c.sourceType,
        sourceDetail: c.sourceDetail || "",
        vendorName: c.vendor?.name || null,
        lifecycleStage: c.lifecycleStage || "SOURCED",
        status: c.status,
        sourcingDate: c.sourcingDate,
        joinedDate: c.joinedDate || "",
      }))}
    />
  );
}
