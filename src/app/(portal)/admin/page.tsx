import React from "react";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { computeLifecycleMetrics } from "@/lib/lifecycle";
import { AdminDashboardClient } from "@/components/admin-dashboard-client";

export default async function AdminOverviewPage() {
  const user = await requirePageUser(["SUPER_ADMIN"]);

  const [teams, candidates, interviews, clientsCount, auditLogs, managers] = await Promise.all([
    prisma.team.findMany({
      where: { organizationId: user.organizationId },
      include: {
        manager: { include: { user: { select: { fullName: true } } } },
        leadUser: { select: { fullName: true } },
        members: { select: { id: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.candidate.findMany({
      where: { organizationId: user.organizationId },
      select: {
        id: true,
        recruiterId: true,
        status: true,
        lifecycleStage: true,
        offeredAt: true,
        joinedDate: true,
        billedAt: true,
        interviews: { select: { status: true, result: true } },
      },
    }),
    prisma.interview.findMany({
      where: { organizationId: user.organizationId, NOT: { status: "CANCELLED" } },
      select: { scheduledById: true },
    }),
    prisma.client.count({ where: { organizationId: user.organizationId } }),
    prisma.auditLog.findMany({
      where: { organizationId: user.organizationId },
      include: { actor: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.manager.findMany({
      where: { organizationId: user.organizationId },
      include: { user: { select: { fullName: true } } },
    }),
  ]);

  const lifecycleStages = computeLifecycleMetrics(candidates);

  const categoryLabels: Record<string, string> = {
    GENERAL_STAFFING: "General Staffing",
    IT_STAFFING: "IT Staffing",
    TECHNICAL_ENGINEERING: "Technical & Engineering",
    VOLUME_NAPS: "Volume / NAPS Staffing",
  };

  const teamRows = teams.map((t) => {
    const mIds = new Set(t.members.map((m) => m.id));
    const tCands = candidates.filter((c) => mIds.has(c.recruiterId));
    const tIvs = interviews.filter((i) => mIds.has(i.scheduledById)).length;
    const tSel = tCands.filter(
      (c) =>
        ["TO_BE_JOINED", "SELECTED", "OFFERED", "JOINED", "BILLED"].includes(c.status) ||
        ["TO_BE_JOINED", "JOINED", "BILLED"].includes(c.lifecycleStage)
    ).length;
    const tJoined = tCands.filter((c) => ["JOINED", "BILLED"].includes(c.status)).length;
    return {
      id: t.id,
      name: t.name,
      category: categoryLabels[t.category] || t.category,
      leadName: t.leadUser?.fullName || t.manager.user.fullName,
      leadRole: t.leadRole,
      members: t.members.length,
      cvsSourced: tCands.length,
      interviews: tIvs,
      selected: tSel,
      joined: tJoined,
      isActive: t.isActive,
    };
  });

  const kpis = {
    totalJoined: candidates.filter((c) => ["JOINED", "BILLED"].includes(c.status)).length,
    totalInterviews: interviews.length,
    totalCvs: candidates.length,
    totalSelected: candidates.filter(
      (c) =>
        ["TO_BE_JOINED", "SELECTED", "OFFERED", "JOINED", "BILLED"].includes(c.status) ||
        ["TO_BE_JOINED", "JOINED", "BILLED"].includes(c.lifecycleStage)
    ).length,
    totalTeams: teams.filter((t) => t.isActive).length,
    totalClients: clientsCount,
  };

  return (
    <AdminDashboardClient
      kpis={kpis}
      lifecycleStages={lifecycleStages}
      teamRows={teamRows}
      managers={managers.map((m) => ({ id: m.id, name: m.user.fullName }))}
      auditLogs={auditLogs.map((a) => ({
        id: a.id,
        action: a.action,
        entityType: a.entityType,
        actorName: a.actor?.fullName || "System",
        createdAt: a.createdAt.toISOString(),
      }))}
    />
  );
}
