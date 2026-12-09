import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { buildRecruiterPerformanceData, resolveTimelineRange } from "@/lib/performance";
import { getEffectivePermission } from "@/lib/permissions";

export async function GET(request: NextRequest) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const sp = request.nextUrl.searchParams;
  const scope = (sp.get("scope") || (user.role === "RECRUITER" ? "self" : "team")).toLowerCase();
  const preset = sp.get("preset") || "this_week";
  const from = sp.get("from");
  const to = sp.get("to");
  const recruiterIdFilter = sp.get("recruiterId") || "";
  const clientIdFilter = sp.get("clientId") || "";
  const jobIdFilter = sp.get("jobId") || "";

  const featureKey = scope === "self" ? "TARGET_MONITOR" : "RECRUITER_PERFORMANCE";
  const perm = await getEffectivePermission(user, featureKey);
  if (!perm.canView && user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Access denied for performance monitor." }, { status: 403 });
  }

  const range = resolveTimelineRange(preset, from, to);

  let recruiterIds: string[] | undefined;
  let managerId: string | null = null;

  if (user.role === "RECRUITER" || scope === "self") {
    if (!user.recruiterId) {
      return NextResponse.json({
        range,
        recruiters: [],
        totals: {
          sourced: 0,
          toBeInterviewed: 0,
          interviewed: 0,
          toBeJoined: 0,
          joined: 0,
          billed: 0,
          assignedTarget: 0,
          achieved: 0,
          remaining: 0,
          targetAchievementPct: null,
          recruitmentConversionPct: null,
        },
        options: { recruiters: [], clients: [], jobs: [] },
      });
    }
    recruiterIds = [user.recruiterId];
  } else if (user.role === "MANAGER") {
    managerId = user.managerId;
    if (recruiterIdFilter) {
      recruiterIds = [recruiterIdFilter];
    }
  } else {
    // SUPER_ADMIN or BUSINESS_HEAD
    if (recruiterIdFilter) {
      recruiterIds = [recruiterIdFilter];
    }
  }

  const [summaries, allRecruiters, clients, jobs] = await Promise.all([
    buildRecruiterPerformanceData({
      organizationId: user.organizationId,
      recruiterIds,
      managerId,
      clientId: clientIdFilter || null,
      jobRequirementId: jobIdFilter || null,
      range,
    }),
    user.role === "RECRUITER"
      ? Promise.resolve([])
      : prisma.teamMember.findMany({
          where: {
            organizationId: user.organizationId,
            isActive: true,
            ...(managerId ? { managerId } : {}),
          },
          select: { id: true, employeeCode: true, user: { select: { fullName: true } } },
          orderBy: { user: { fullName: "asc" } },
        }),
    prisma.client.findMany({
      where: {
        organizationId: user.organizationId,
        ...(managerId ? { managerId } : {}),
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.jobRequirement.findMany({
      where: {
        organizationId: user.organizationId,
        ...(clientIdFilter ? { clientId: clientIdFilter } : {}),
      },
      select: { id: true, jobCode: true, title: true, clientId: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const totals = summaries.reduce(
    (acc, r) => {
      acc.sourced += r.sourced;
      acc.toBeInterviewed += r.toBeInterviewed;
      acc.interviewed += r.interviewed;
      acc.toBeJoined += r.toBeJoined;
      acc.joined += r.joined;
      acc.billed += r.billed;
      acc.assignedTarget += r.assignedTarget;
      acc.achieved += r.achieved;
      return acc;
    },
    {
      sourced: 0,
      toBeInterviewed: 0,
      interviewed: 0,
      toBeJoined: 0,
      joined: 0,
      billed: 0,
      assignedTarget: 0,
      achieved: 0,
    }
  );

  const remaining = Math.max(0, totals.assignedTarget - totals.achieved);
  const targetAchievementPct =
    totals.assignedTarget > 0
      ? Math.round((totals.achieved / totals.assignedTarget) * 1000) / 10
      : null;
  const recruitmentConversionPct =
    totals.sourced > 0 ? Math.round((totals.joined / totals.sourced) * 1000) / 10 : null;

  return NextResponse.json({
    range,
    recruiters: summaries,
    totals: {
      ...totals,
      remaining,
      targetAchievementPct,
      recruitmentConversionPct,
    },
    options: {
      recruiters: allRecruiters.map((r) => ({
        id: r.id,
        name: r.user.fullName,
        employeeCode: r.employeeCode,
      })),
      clients,
      jobs,
    },
  });
}
