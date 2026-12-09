import { prisma } from "@/lib/prisma";
import { computeLifecycleMetrics } from "@/lib/lifecycle";
import { mapToSourcingChannel, parsePeriodRange } from "@/lib/utils";

function shiftIsoDays(iso: string, deltaDays: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function getPreviousPeriod(startDate: string, endDate: string) {
  const s = new Date(`${startDate}T00:00:00Z`).getTime();
  const e = new Date(`${endDate}T00:00:00Z`).getTime();
  const spanDays = Math.max(1, Math.round((e - s) / 86400000) + 1);
  const prevEnd = shiftIsoDays(startDate, -1);
  const prevStart = shiftIsoDays(prevEnd, -(spanDays - 1));
  return { prevStart, prevEnd, spanDays };
}

export interface BusinessHeadAnalyticsData {
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
  activePreset: string;
  selectedYear: number;
  overview: {
    totalOpenings: number;
    openReqsCount: number;
    activeClients: number;
    activeManagers: number;
    totalRecruiters: number;
    activeRecruiters: number;
    sourced: number;
    toBeInterviewed: number;
    interviewed: number;
    toBeJoined: number;
    joined: number;
    billed: number;
    totalTarget: number;
    targetAchievementPct: number;
    fillRatePct: number;
    joinConversionPct: number;
  };
  previousOverview: {
    sourced: number;
    interviewed: number;
    toBeJoined: number;
    joined: number;
    billed: number;
  };
  channelBreakdown: Array<{ channel: string; count: number; pct: number }>;
  managerPerformance: Array<{
    id: string;
    name: string;
    department: string;
    recruitersCount: number;
    clientsCount: number;
    target: number;
    sourced: number;
    interviews: number;
    toBeJoined: number;
    joined: number;
    billed: number;
    achievementPct: number;
  }>;
  clientPerformance: Array<{
    id: string;
    name: string;
    location: string;
    status: string;
    managerName: string;
    department: string;
    assignedRecruiters: string[];
    openReqsCount: number;
    openings: number;
    sourced: number;
    interviews: number;
    toBeJoined: number;
    joined: number;
    billed: number;
    balance: number;
    fillRatePct: number;
    joinConversionPct: number;
  }>;
  recruiterPerformance: Array<{
    id: string;
    userId: string;
    name: string;
    employeeCode: string;
    managerId: string;
    managerName: string;
    department: string;
    isActive: boolean;
    target: number;
    sourced: number;
    interviews: number;
    toBeJoined: number;
    joined: number;
    billed: number;
    achievementPct: number;
    joinRatePct: number;
    dailyRows: Array<{
      date: string;
      sourced: number;
      interviewed: number;
      toBeJoined: number;
      joined: number;
      billed: number;
    }>;
    recentActivities: Array<{
      id: string;
      candidateName: string;
      clientName: string;
      jobTitle: string;
      status: string;
      date: string;
    }>;
  }>;
  dailyTrend: Array<{
    date: string;
    sourced: number;
    interviewed: number;
    toBeJoined: number;
    joined: number;
    billed: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    sourced: number;
    joined: number;
    billed: number;
  }>;
  joiningSummary: {
    todayJoined: number;
    weekJoined: number;
    monthJoined: number;
    pendingToBeJoined: number;
    delayedJoinings: number;
  };
  upcomingJoiners: Array<{
    id: string;
    candidateCode: string;
    fullName: string;
    clientId: string;
    clientName: string;
    jobTitle: string;
    recruiterId: string;
    recruiterName: string;
    expectedDoj: string;
    status: string;
    isDelayed: boolean;
  }>;
  departments: string[];
  dailyJoining: Array<{
    date: string;
    joined: number;
    billed: number;
    clients: string[];
    recruiters: string[];
  }>;
  recentJoiners: Array<{
    id: string;
    candidateCode: string;
    fullName: string;
    clientId: string;
    clientName: string;
    jobTitle: string;
    recruiterId: string;
    recruiterName: string;
    expectedDoj: string;
    joinedDate: string;
    status: string;
  }>;
}

export async function loadBusinessHeadAnalytics(
  organizationId: string,
  params: {
    start_date?: string;
    end_date?: string;
    preset?: string;
    year?: string;
  }
): Promise<BusinessHeadAnalyticsData> {
  const { startDate, endDate, activePreset, selectedYear } = parsePeriodRange(
    params.start_date,
    params.end_date,
    params.preset || "today",
    params.year
  );
  const { prevStart, prevEnd } = getPreviousPeriod(startDate, endDate);

  const yearStart = `${selectedYear}-01-01`;
  const yearEnd = `${selectedYear}-12-31`;

  const [
    managers,
    members,
    clients,
    openJobs,
    candidates,
    prevCandidates,
    yearCandidates,
    interviews,
    targets,
  ] = await Promise.all([
      prisma.manager.findMany({
        where: { organizationId },
        include: {
          user: { select: { id: true, fullName: true, isActive: true } },
          teamMembers: { select: { id: true } },
          clients: { select: { id: true } },
        },
        orderBy: { user: { fullName: "asc" } },
      }),
      prisma.teamMember.findMany({
        where: { organizationId },
        include: {
          user: { select: { id: true, fullName: true, isActive: true } },
          manager: { include: { user: { select: { fullName: true } } } },
        },
        orderBy: { user: { fullName: "asc" } },
      }),
      prisma.client.findMany({
        where: { organizationId },
        include: {
          manager: { include: { user: { select: { fullName: true } } } },
          teamAssignments: {
            where: { isActive: true },
            include: {
              teamMember: { include: { user: { select: { fullName: true } } } },
            },
          },
          jobRequirements: {
            where: { NOT: { status: "CLOSED" } },
            select: { openings: true },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.jobRequirement.findMany({
        where: { organizationId, NOT: { status: "CLOSED" } },
        select: { openings: true, clientId: true },
      }),
      prisma.candidate.findMany({
        where: {
          organizationId,
          OR: [
            { sourcingDate: { gte: startDate, lte: endDate } },
            { joinedDate: { gte: startDate, lte: endDate } },
          ],
        },
        include: {
          client: { select: { id: true, name: true, managerId: true } },
          jobRequirement: { select: { title: true } },
          recruiter: { include: { user: { select: { fullName: true } } } },
          sourcedByUser: { select: { id: true, fullName: true } },
          interviews: { select: { status: true, result: true } },
        },
        orderBy: [{ joinedDate: "desc" }, { sourcingDate: "desc" }],
      }),
      prisma.candidate.findMany({
        where: {
          organizationId,
          sourcingDate: { gte: prevStart, lte: prevEnd },
        },
        select: {
          id: true,
          status: true,
          lifecycleStage: true,
          offeredAt: true,
          joinedDate: true,
          billedAt: true,
          invoiceRef: true,
          interviews: { select: { status: true, result: true } },
        },
      }),
      prisma.candidate.findMany({
        where: {
          organizationId,
          OR: [
            { sourcingDate: { gte: yearStart, lte: yearEnd } },
            { joinedDate: { gte: yearStart, lte: yearEnd } },
          ],
        },
        select: {
          sourcingDate: true,
          joinedDate: true,
          status: true,
          billedAt: true,
        },
      }),
      prisma.interview.findMany({
        where: {
          organizationId,
          NOT: { status: "CANCELLED" },
          interviewAt: {
            gte: new Date(`${startDate}T00:00:00`),
            lte: new Date(`${endDate}T23:59:59`),
          },
        },
        select: { scheduledById: true, clientId: true },
      }),
      prisma.recruitmentTarget.findMany({
        where: { organizationId },
        orderBy: { targetDate: "desc" },
      }),
    ]);

  // Candidates sourced within the selected period
  const periodSourced = candidates.filter(
    (c) => c.sourcingDate >= startDate && c.sourcingDate <= endDate
  );

  // Candidates who joined within the selected period
  const periodJoiners = candidates.filter(
    (c) =>
      Boolean(c.joinedDate) &&
      c.joinedDate! >= startDate &&
      c.joinedDate! <= endDate &&
      ["JOINED", "BILLED"].includes(c.status)
  );

  const lifecycle = computeLifecycleMetrics(periodSourced);
  const stageMap = new Map(lifecycle.map((s) => [s.key, s.count]));
  const prevLifecycle = computeLifecycleMetrics(prevCandidates);
  const prevStageMap = new Map(prevLifecycle.map((s) => [s.key, s.count]));

  const targetMap = new Map<string, number>();
  for (const t of targets) {
    if (!targetMap.has(t.teamMemberId)) targetMap.set(t.teamMemberId, t.sourcingTarget);
  }

  const totalOpenings = openJobs.reduce((s, j) => s + j.openings, 0);
  const totalTarget = members.reduce((s, m) => s + (targetMap.get(m.id) ?? 10), 0);
  const sourcedCount = periodSourced.length;
  const toBeInterviewedCount = stageMap.get("TO_BE_INTERVIEWED") ?? 0;
  const interviewedCount = stageMap.get("INTERVIEWED") ?? 0;
  const toBeJoinedCount = stageMap.get("TO_BE_JOINED") ?? 0;
  const joinedCount = Math.max(stageMap.get("JOINED") ?? 0, periodJoiners.length);
  const billedCount = stageMap.get("BILLED") ?? 0;

  // Sourcing channels (all 5 core channels)
  const coreChannels = ["Field Sourcing", "Employee Referral", "Social Media", "Campus", "Drive"];
  const chMap = new Map<string, number>(coreChannels.map((c) => [c, 0]));
  for (const c of periodSourced) {
    const ch = mapToSourcingChannel(c.sourceType, c.sourceDetail);
    if (!ch) continue;
    chMap.set(ch, (chMap.get(ch) || 0) + 1);
  }
  const channelBreakdown = Array.from(chMap.entries())
    .filter(([label, count]) => coreChannels.includes(label) || count > 0)
    .map(([channel, count]) => ({
      channel,
      count,
      pct: sourcedCount > 0 ? Math.round((count / sourcedCount) * 100) : 0,
    }));

  // Recruiter-wise performance
  const recruiterPerformance = members.map((m) => {
    const mc = periodSourced.filter((c) => c.recruiterId === m.id);
    const mi = interviews.filter((i) => i.scheduledById === m.id).length;
    const mtbj = mc.filter(
      (c) =>
        ["TO_BE_JOINED", "SELECTED", "OFFERED", "JOINED", "BILLED"].includes(c.status) ||
        ["TO_BE_JOINED", "JOINED", "BILLED"].includes(c.lifecycleStage)
    ).length;
    const mj = mc.filter((c) => ["JOINED", "BILLED"].includes(c.status)).length;
    const mb = mc.filter((c) => c.status === "BILLED" || Boolean(c.billedAt)).length;
    const target = targetMap.get(m.id) ?? 10;
    const achievementPct = target > 0 ? Math.round((mc.length / target) * 1000) / 10 : 0;
    const joinRatePct = mc.length > 0 ? Math.round((mj / mc.length) * 1000) / 10 : 0;

    // Daily rows for Recruiter Performance Monitor
    const rDayMap = new Map<
      string,
      { date: string; sourced: number; interviewed: number; toBeJoined: number; joined: number; billed: number }
    >();
    for (const c of mc) {
      const d = c.sourcingDate;
      if (!rDayMap.has(d)) {
        rDayMap.set(d, { date: d, sourced: 0, interviewed: 0, toBeJoined: 0, joined: 0, billed: 0 });
      }
      const b = rDayMap.get(d)!;
      b.sourced += 1;
      if (["INTERVIEWED", "SELECTED", "OFFERED", "TO_BE_JOINED", "JOINED", "BILLED"].includes(c.status)) {
        b.interviewed += 1;
      }
      if (["TO_BE_JOINED", "SELECTED", "OFFERED", "JOINED", "BILLED"].includes(c.status)) {
        b.toBeJoined += 1;
      }
      if (["JOINED", "BILLED"].includes(c.status)) b.joined += 1;
      if (c.status === "BILLED" || Boolean(c.billedAt)) b.billed += 1;
    }

    return {
      id: m.id,
      userId: m.user.id,
      name: m.user.fullName,
      employeeCode: m.employeeCode,
      managerId: m.managerId,
      managerName: m.manager.user.fullName,
      department: m.manager.department || "General Staffing",
      isActive: m.isActive && m.user.isActive,
      target,
      sourced: mc.length,
      interviews: mi,
      toBeJoined: mtbj,
      joined: mj,
      billed: mb,
      achievementPct,
      joinRatePct,
      dailyRows: Array.from(rDayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      recentActivities: mc.slice(0, 10).map((c) => ({
        id: c.id,
        candidateName: c.fullName,
        clientName: c.client.name,
        jobTitle: c.jobRequirement.title,
        status: c.status,
        date: c.joinedDate || c.sourcingDate,
      })),
    };
  });

  // Manager-wise performance
  const managerPerformance = managers.map((mgr) => {
    const mgrRecruiters = recruiterPerformance.filter((r) => r.managerId === mgr.id);
    const mgrDirectSourced = periodSourced.filter((c) => c.sourcedByUserId === mgr.user.id);
    const directIds = new Set(mgrDirectSourced.map((c) => c.id));
    const teamCands = periodSourced.filter(
      (c) => mgr.teamMembers.some((tm) => tm.id === c.recruiterId) || directIds.has(c.id)
    );
    const target = mgrRecruiters.reduce((s, r) => s + r.target, 0);
    const interviewsSum = mgrRecruiters.reduce((s, r) => s + r.interviews, 0);
    const toBeJoined = teamCands.filter(
      (c) =>
        ["TO_BE_JOINED", "SELECTED", "OFFERED", "JOINED", "BILLED"].includes(c.status) ||
        ["TO_BE_JOINED", "JOINED", "BILLED"].includes(c.lifecycleStage)
    ).length;
    const joined = teamCands.filter((c) => ["JOINED", "BILLED"].includes(c.status)).length;
    const billed = teamCands.filter((c) => c.status === "BILLED" || Boolean(c.billedAt)).length;

    return {
      id: mgr.id,
      name: mgr.user.fullName,
      department: mgr.department || "General Staffing",
      recruitersCount: mgr.teamMembers.length,
      clientsCount: mgr.clients.length,
      target,
      sourced: teamCands.length,
      interviews: interviewsSum,
      toBeJoined,
      joined,
      billed,
      achievementPct: target > 0 ? Math.round((teamCands.length / target) * 1000) / 10 : 0,
    };
  });

  // Client-wise performance
  const clientPerformance = clients.map((cl) => {
    const cc = periodSourced.filter((c) => c.clientId === cl.id);
    const ci = interviews.filter((i) => i.clientId === cl.id).length;
    const ctbj = cc.filter(
      (c) =>
        ["TO_BE_JOINED", "SELECTED", "OFFERED", "JOINED", "BILLED"].includes(c.status) ||
        ["TO_BE_JOINED", "JOINED", "BILLED"].includes(c.lifecycleStage)
    ).length;
    const cj = cc.filter((c) => ["JOINED", "BILLED"].includes(c.status)).length;
    const cb = cc.filter((c) => c.status === "BILLED" || Boolean(c.billedAt)).length;
    const openings = cl.jobRequirements.reduce((s, j) => s + j.openings, 0) || cl.currentRequirement;

    return {
      id: cl.id,
      name: cl.name,
      location: cl.location,
      status: cl.status,
      managerName: cl.manager?.user.fullName || "Unassigned",
      department: cl.manager?.department || "General Staffing",
      assignedRecruiters: cl.teamAssignments.map((a) => a.teamMember.user.fullName),
      openReqsCount: cl.jobRequirements.length,
      openings,
      sourced: cc.length,
      interviews: ci,
      toBeJoined: ctbj,
      joined: cj,
      billed: cb,
      balance: Math.max(openings - cj, 0),
      fillRatePct: openings > 0 ? Math.min(100, Math.round((cj / openings) * 1000) / 10) : 0,
      joinConversionPct: cc.length > 0 ? Math.round((cj / cc.length) * 1000) / 10 : 0,
    };
  });

  // Daily trend across selected period
  const trendMap = new Map<
    string,
    { date: string; sourced: number; interviewed: number; toBeJoined: number; joined: number; billed: number }
  >();
  for (const c of periodSourced) {
    const d = c.sourcingDate;
    if (!trendMap.has(d)) {
      trendMap.set(d, { date: d, sourced: 0, interviewed: 0, toBeJoined: 0, joined: 0, billed: 0 });
    }
    const bucket = trendMap.get(d)!;
    bucket.sourced += 1;
    if (["INTERVIEWED", "SELECTED", "OFFERED", "TO_BE_JOINED", "JOINED", "BILLED"].includes(c.status)) {
      bucket.interviewed += 1;
    }
    if (["TO_BE_JOINED", "SELECTED", "OFFERED", "JOINED", "BILLED"].includes(c.status)) {
      bucket.toBeJoined += 1;
    }
    if (["JOINED", "BILLED"].includes(c.status)) bucket.joined += 1;
    if (c.status === "BILLED" || Boolean(c.billedAt)) bucket.billed += 1;
  }
  const dailyTrend = Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Monthly sourcing vs joining trend for selected year
  const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthlyTrend = MONTH_LABELS.map((month, idx) => {
    const prefix = `${selectedYear}-${String(idx + 1).padStart(2, "0")}`;
    const sourced = yearCandidates.filter((c) => c.sourcingDate.startsWith(prefix)).length;
    const joined = yearCandidates.filter(
      (c) => Boolean(c.joinedDate) && c.joinedDate!.startsWith(prefix) && ["JOINED", "BILLED"].includes(c.status)
    ).length;
    const billed = yearCandidates.filter(
      (c) => Boolean(c.joinedDate) && c.joinedDate!.startsWith(prefix) && (c.status === "BILLED" || Boolean(c.billedAt))
    ).length;
    return { month, sourced, joined, billed };
  });

  // Joining summary KPIs (today, week, month, pending, delayed)
  const todayIso = new Date().toISOString().slice(0, 10);
  const weekAgoIso = shiftIsoDays(todayIso, -6);
  const monthPrefix = todayIso.slice(0, 7);
  const todayJoined = yearCandidates.filter(
    (c) => c.joinedDate === todayIso && ["JOINED", "BILLED"].includes(c.status)
  ).length;
  const weekJoined = yearCandidates.filter(
    (c) => Boolean(c.joinedDate) && c.joinedDate! >= weekAgoIso && c.joinedDate! <= todayIso && ["JOINED", "BILLED"].includes(c.status)
  ).length;
  const monthJoined = yearCandidates.filter(
    (c) => Boolean(c.joinedDate) && c.joinedDate!.startsWith(monthPrefix) && ["JOINED", "BILLED"].includes(c.status)
  ).length;

  const upcomingRaw = candidates.filter((c) =>
    ["TO_BE_JOINED", "SELECTED", "OFFERED"].includes(c.status)
  );
  const upcomingJoiners = upcomingRaw.slice(0, 40).map((c) => {
    const expectedDoj = c.joinedDate || "";
    const isDelayed = Boolean(expectedDoj && expectedDoj < todayIso);
    return {
      id: c.id,
      candidateCode: c.candidateCode,
      fullName: c.fullName,
      clientId: c.clientId,
      clientName: c.client.name,
      jobTitle: c.jobRequirement.title,
      recruiterId: c.recruiterId,
      recruiterName: c.sourcedByUser?.fullName || c.recruiter.user.fullName,
      expectedDoj,
      status: c.status,
      isDelayed,
    };
  });
  const delayedJoinings = upcomingJoiners.filter((u) => u.isDelayed).length;
  const joiningSummary = {
    todayJoined,
    weekJoined,
    monthJoined,
    pendingToBeJoined: upcomingJoiners.length,
    delayedJoinings,
  };

  const departments = Array.from(
    new Set(managers.map((m) => m.department || "General Staffing").filter(Boolean))
  ).sort();

  // Daily joining report grouped by joinedDate
  const dailyMap = new Map<
    string,
    { date: string; joined: number; billed: number; clients: Set<string>; recruiters: Set<string> }
  >();
  for (const c of periodJoiners) {
    const d = c.joinedDate!;
    if (!dailyMap.has(d)) {
      dailyMap.set(d, {
        date: d,
        joined: 0,
        billed: 0,
        clients: new Set(),
        recruiters: new Set(),
      });
    }
    const bucket = dailyMap.get(d)!;
    bucket.joined += 1;
    if (c.status === "BILLED" || Boolean(c.billedAt)) bucket.billed += 1;
    bucket.clients.add(c.client.name);
    bucket.recruiters.add(c.sourcedByUser?.fullName || c.recruiter.user.fullName);
  }
  const dailyJoining = Array.from(dailyMap.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((b) => ({
      date: b.date,
      joined: b.joined,
      billed: b.billed,
      clients: Array.from(b.clients),
      recruiters: Array.from(b.recruiters),
    }));

  const recentJoiners = periodJoiners.slice(0, 50).map((c) => ({
    id: c.id,
    candidateCode: c.candidateCode,
    fullName: c.fullName,
    clientId: c.clientId,
    clientName: c.client.name,
    jobTitle: c.jobRequirement.title,
    recruiterId: c.recruiterId,
    recruiterName: c.sourcedByUser?.fullName || c.recruiter.user.fullName,
    expectedDoj: c.joinedDate || c.sourcingDate,
    joinedDate: c.joinedDate || "",
    status: c.status,
  }));

  return {
    startDate,
    endDate,
    prevStartDate: prevStart,
    prevEndDate: prevEnd,
    activePreset,
    selectedYear,
    overview: {
      totalOpenings,
      openReqsCount: openJobs.length,
      activeClients: clients.filter((c) => c.status !== "CLOSED").length,
      activeManagers: managers.filter((m) => m.user.isActive).length,
      totalRecruiters: members.length,
      activeRecruiters: members.filter((m) => m.isActive && m.user.isActive).length,
      sourced: sourcedCount,
      toBeInterviewed: toBeInterviewedCount,
      interviewed: interviewedCount,
      toBeJoined: toBeJoinedCount,
      joined: joinedCount,
      billed: billedCount,
      totalTarget,
      targetAchievementPct:
        totalTarget > 0 ? Math.round((sourcedCount / totalTarget) * 1000) / 10 : 0,
      fillRatePct:
        totalOpenings > 0 ? Math.min(100, Math.round((joinedCount / totalOpenings) * 1000) / 10) : 0,
      joinConversionPct:
        sourcedCount > 0 ? Math.round((joinedCount / sourcedCount) * 1000) / 10 : 0,
    },
    previousOverview: {
      sourced: prevCandidates.length,
      interviewed: prevStageMap.get("INTERVIEWED") ?? 0,
      toBeJoined: prevStageMap.get("TO_BE_JOINED") ?? 0,
      joined: prevStageMap.get("JOINED") ?? 0,
      billed: prevStageMap.get("BILLED") ?? 0,
    },
    channelBreakdown,
    managerPerformance,
    clientPerformance,
    recruiterPerformance,
    dailyTrend,
    monthlyTrend,
    joiningSummary,
    upcomingJoiners,
    departments,
    dailyJoining,
    recentJoiners,
  };
}
