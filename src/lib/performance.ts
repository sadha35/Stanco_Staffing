import { prisma } from "./prisma";
import { candidateMatchesLifecycleStage, normalizeLifecycleStage } from "./lifecycle";

export type TimelinePreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "q1"
  | "q2"
  | "q3"
  | "q4"
  | "this_quarter"
  | "this_year"
  | "custom";

export interface DateRange {
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  label: string;
}

function fmtDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function resolveTimelineRange(
  preset: string | null | undefined,
  customFrom?: string | null,
  customTo?: string | null,
  referenceDate: Date = new Date()
): DateRange {
  const now = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const p = (preset || "this_week").toLowerCase() as TimelinePreset;

  if (p === "custom" && customFrom && customTo) {
    const from = customFrom <= customTo ? customFrom : customTo;
    const to = customFrom <= customTo ? customTo : customFrom;
    return { from, to, label: `${from} to ${to}` };
  }

  if (p === "today") {
    const d = fmtDate(now);
    return { from: d, to: d, label: "Today" };
  }

  if (p === "yesterday") {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const d = fmtDate(y);
    return { from: d, to: d, label: "Yesterday" };
  }

  if (p === "this_week") {
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay());
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { from: fmtDate(start), to: fmtDate(end), label: "This Week" };
  }

  if (p === "last_week") {
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay() - 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { from: fmtDate(start), to: fmtDate(end), label: "Last Week" };
  }

  if (p === "q1") {
    return { from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-03-31`, label: "Q1 (Jan – Mar)" };
  }
  if (p === "q2") {
    return { from: `${now.getFullYear()}-04-01`, to: `${now.getFullYear()}-06-30`, label: "Q2 (Apr – Jun)" };
  }
  if (p === "q3") {
    return { from: `${now.getFullYear()}-07-01`, to: `${now.getFullYear()}-09-30`, label: "Q3 (Jul – Sep)" };
  }
  if (p === "q4") {
    return { from: `${now.getFullYear()}-10-01`, to: `${now.getFullYear()}-12-31`, label: "Q4 (Oct – Dec)" };
  }

  if (p === "this_month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { from: fmtDate(start), to: fmtDate(end), label: "This Month" };
  }

  if (p === "last_month") {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { from: fmtDate(start), to: fmtDate(end), label: "Last Month" };
  }

  if (p === "this_quarter") {
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
    const start = new Date(now.getFullYear(), qStartMonth, 1);
    const end = new Date(now.getFullYear(), qStartMonth + 3, 0);
    return { from: fmtDate(start), to: fmtDate(end), label: "This Quarter" };
  }

  if (p === "this_year") {
    const start = new Date(now.getFullYear(), 0, 1);
    const end = new Date(now.getFullYear(), 11, 31);
    return { from: fmtDate(start), to: fmtDate(end), label: "This Year" };
  }

  // Fallback to this_week
  const start = new Date(now);
  start.setDate(now.getDate() - now.getDay());
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { from: fmtDate(start), to: fmtDate(end), label: "This Week (Sun–Sat)" };
}

export interface DailyPerformanceRow {
  date: string;
  sourced: number;
  toBeInterviewed: number;
  interviewed: number;
  toBeJoined: number;
  joined: number;
  billed: number;
  target: number;
  achieved: number;
  achievementPct: number | null;
}

export interface RecruiterPerformanceSummary {
  recruiterId: string;
  userId: string;
  fullName: string;
  email: string;
  employeeCode: string;
  designation: string;
  teamName: string;
  sourced: number;
  toBeInterviewed: number;
  interviewed: number;
  toBeJoined: number;
  joined: number;
  billed: number;
  assignedTarget: number;
  achieved: number;
  remaining: number;
  targetAchievementPct: number | null;
  recruitmentConversionPct: number | null;
  dailyRows: DailyPerformanceRow[];
  clientBreakdown: Array<{
    clientId: string;
    clientName: string;
    sourced: number;
    interviewed: number;
    toBeJoined: number;
    joined: number;
    billed: number;
    conversionPct: number | null;
  }>;
  targetHistory: Array<{
    id: string;
    periodType: string;
    targetDate: string;
    sourcingTarget: number;
    interviewTarget: number;
    selectionTarget: number;
  }>;
}

function isoDateOnly(d?: Date | string | null): string | null {
  if (!d) return null;
  if (d instanceof Date) return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
  const s = String(d).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

function enumerateDates(from: string, to: string, maxDays = 90): string[] {
  const result: string[] = [];
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return result;
  const cur = new Date(start);
  while (cur <= end && result.length < maxDays) {
    result.push(fmtDate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return result;
}

export async function buildRecruiterPerformanceData(params: {
  organizationId: string;
  recruiterIds?: string[];
  managerId?: string | null;
  clientId?: string | null;
  jobRequirementId?: string | null;
  range: DateRange;
}): Promise<RecruiterPerformanceSummary[]> {
  const { organizationId, recruiterIds, managerId, clientId, jobRequirementId, range } = params;

  const teamMembers = await prisma.teamMember.findMany({
    where: {
      organizationId,
      isActive: true,
      ...(recruiterIds && recruiterIds.length > 0 ? { id: { in: recruiterIds } } : {}),
      ...(managerId ? { managerId } : {}),
    },
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      team: { select: { name: true } },
    },
    orderBy: { user: { fullName: "asc" } },
  });

  if (teamMembers.length === 0) return [];
  const memberIds = teamMembers.map((m) => m.id);

  // Fetch all candidates for these recruiters (with optional client/job filter)
  // We fetch broadly so status transitions (e.g., sourced earlier, joined inside range) are attributed accurately to their transition dates.
  const [candidates, targets] = await Promise.all([
    prisma.candidate.findMany({
      where: {
        organizationId,
        recruiterId: { in: memberIds },
        ...(clientId ? { clientId } : {}),
        ...(jobRequirementId ? { jobRequirementId } : {}),
      },
      include: {
        client: { select: { id: true, name: true } },
        interviews: { select: { status: true, result: true, interviewAt: true } },
        statusHistory: {
          select: { toStatus: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    prisma.recruitmentTarget.findMany({
      where: {
        organizationId,
        teamMemberId: { in: memberIds },
      },
      orderBy: { targetDate: "desc" },
    }),
  ]);

  const inRange = (d: string | null): d is string => Boolean(d && d >= range.from && d <= range.to);

  // Compute day count for target scaling when range is multi-day or single-day
  const startDt = new Date(`${range.from}T00:00:00`);
  const endDt = new Date(`${range.to}T00:00:00`);
  const rangeDays = Math.max(1, Math.round((endDt.getTime() - startDt.getTime()) / 86400000) + 1);
  const dateList = enumerateDates(range.from, range.to, 62);

  return teamMembers.map((member) => {
    const mine = candidates.filter((c) => c.recruiterId === member.id);
    const myTargets = targets.filter((t) => t.teamMemberId === member.id);

    // Determine effective weekly/daily target
    const latestWeekly = myTargets.find((t) => t.periodType === "WEEKLY") ?? myTargets[0] ?? null;
    const weeklyBase = latestWeekly ? latestWeekly.sourcingTarget : 0;
    const dailyBase = weeklyBase > 0 ? Math.max(1, Math.round(weeklyBase / 6)) : 0;

    // Assigned target for the selected period
    let assignedTarget = 0;
    if (weeklyBase > 0) {
      if (rangeDays <= 1) {
        assignedTarget = dailyBase;
      } else if (rangeDays <= 7) {
        assignedTarget = weeklyBase;
      } else {
        assignedTarget = Math.round((weeklyBase / 7) * rangeDays);
      }
    }

    const dailyMap = new Map<string, DailyPerformanceRow>();
    for (const d of dateList) {
      dailyMap.set(d, {
        date: d,
        sourced: 0,
        toBeInterviewed: 0,
        interviewed: 0,
        toBeJoined: 0,
        joined: 0,
        billed: 0,
        target: dailyBase,
        achieved: 0,
        achievementPct: null,
      });
    }

    const ensureDay = (d: string): DailyPerformanceRow => {
      let row = dailyMap.get(d);
      if (!row) {
        row = {
          date: d,
          sourced: 0,
          toBeInterviewed: 0,
          interviewed: 0,
          toBeJoined: 0,
          joined: 0,
          billed: 0,
          target: dailyBase,
          achieved: 0,
          achievementPct: null,
        };
        dailyMap.set(d, row);
      }
      return row;
    };

    let sourced = 0;
    let toBeInterviewed = 0;
    let interviewed = 0;
    let toBeJoined = 0;
    let joined = 0;
    let billed = 0;

    const clientMap = new Map<
      string,
      {
        clientId: string;
        clientName: string;
        sourced: number;
        interviewed: number;
        toBeJoined: number;
        joined: number;
        billed: number;
      }
    >();

    const ensureClient = (cid: string, cname: string) => {
      let entry = clientMap.get(cid);
      if (!entry) {
        entry = {
          clientId: cid,
          clientName: cname,
          sourced: 0,
          interviewed: 0,
          toBeJoined: 0,
          joined: 0,
          billed: 0,
        };
        clientMap.set(cid, entry);
      }
      return entry;
    };

    for (const c of mine) {
      const findTransitionDate = (stages: string[]): string | null => {
        const hit = c.statusHistory.find((h) => {
          const norm = normalizeLifecycleStage(h.toStatus) || h.toStatus.toUpperCase();
          return stages.includes(norm) || stages.includes(h.toStatus.toUpperCase());
        });
        return hit ? isoDateOnly(hit.createdAt) : null;
      };

      const sourcedDate = isoDateOnly(c.sourcingDate);
      const tbiDate =
        isoDateOnly(c.interviews[0]?.interviewAt) ||
        findTransitionDate(["TO_BE_INTERVIEWED", "INTERVIEW_SCHEDULED"]) ||
        sourcedDate;
      const interviewedDate =
        isoDateOnly(c.interviews.find((iv) => iv.status === "ATTENDED")?.interviewAt) ||
        findTransitionDate(["INTERVIEWED", "SECOND_ROUND_INTERVIEW"]) ||
        tbiDate;
      const toBeJoinedDate =
        isoDateOnly(c.offeredAt) ||
        findTransitionDate(["TO_BE_JOINED", "SELECTED", "OFFERED"]) ||
        interviewedDate;
      const joinedDate =
        isoDateOnly(c.joinedDate) ||
        findTransitionDate(["JOINED"]) ||
        null;
      const billedDate =
        isoDateOnly(c.billedAt) ||
        findTransitionDate(["BILLED"]) ||
        null;

      const cEntry = ensureClient(c.client.id, c.client.name);

      if (inRange(sourcedDate)) {
        sourced += 1;
        cEntry.sourced += 1;
        const row = ensureDay(sourcedDate);
        row.sourced += 1;
        row.achieved += 1;
      }

      if (candidateMatchesLifecycleStage(c, "TO_BE_INTERVIEWED") && inRange(tbiDate)) {
        toBeInterviewed += 1;
        ensureDay(tbiDate).toBeInterviewed += 1;
      }

      if (candidateMatchesLifecycleStage(c, "INTERVIEWED") && inRange(interviewedDate)) {
        interviewed += 1;
        cEntry.interviewed += 1;
        ensureDay(interviewedDate).interviewed += 1;
      }

      if (candidateMatchesLifecycleStage(c, "TO_BE_JOINED") && inRange(toBeJoinedDate)) {
        toBeJoined += 1;
        cEntry.toBeJoined += 1;
        ensureDay(toBeJoinedDate).toBeJoined += 1;
      }

      if (candidateMatchesLifecycleStage(c, "JOINED") && inRange(joinedDate)) {
        joined += 1;
        cEntry.joined += 1;
        ensureDay(joinedDate).joined += 1;
      }

      if (candidateMatchesLifecycleStage(c, "BILLED") && inRange(billedDate)) {
        billed += 1;
        cEntry.billed += 1;
        ensureDay(billedDate).billed += 1;
      }
    }

    const dailyRows = Array.from(dailyMap.values())
      .map((r) => ({
        ...r,
        achievementPct:
          r.target > 0 ? Math.round((r.achieved / r.target) * 1000) / 10 : null,
      }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    const achieved = sourced;
    const remaining = Math.max(0, assignedTarget - achieved);
    const targetAchievementPct =
      assignedTarget > 0 ? Math.round((achieved / assignedTarget) * 1000) / 10 : null;
    const recruitmentConversionPct =
      sourced > 0 ? Math.round((joined / sourced) * 1000) / 10 : null;

    const clientBreakdown = Array.from(clientMap.values())
      .filter((x) => x.sourced + x.interviewed + x.toBeJoined + x.joined + x.billed > 0)
      .map((x) => ({
        ...x,
        conversionPct:
          x.sourced > 0 ? Math.round((x.joined / x.sourced) * 1000) / 10 : null,
      }))
      .sort((a, b) => b.sourced - a.sourced);

    return {
      recruiterId: member.id,
      userId: member.user.id,
      fullName: member.user.fullName,
      email: member.user.email,
      employeeCode: member.employeeCode,
      designation: "Recruiter",
      teamName: member.team?.name || "General Staffing",
      sourced,
      toBeInterviewed,
      interviewed,
      toBeJoined,
      joined,
      billed,
      assignedTarget,
      achieved,
      remaining,
      targetAchievementPct,
      recruitmentConversionPct,
      dailyRows,
      clientBreakdown,
      targetHistory: myTargets.slice(0, 12).map((t) => ({
        id: t.id,
        periodType: t.periodType,
        targetDate: t.targetDate,
        sourcingTarget: t.sourcingTarget,
        interviewTarget: t.interviewTarget,
        selectionTarget: t.selectionTarget,
      })),
    };
  });
}
