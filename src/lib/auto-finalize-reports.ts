import { prisma } from "./prisma";
import { evaluateCutoffStatus, getOrgReportingConfig } from "./reporting-cutoff";
import { getTodayIso } from "./utils";

export interface RecruiterDailyMetrics {
  totalSourced: number;
  directSourced: number;
  vendorSourced: number;
  interviewsScheduled: number;
  interviewsAttended: number;
  noShow: number;
  selected: number;
  rejected: number;
  pending: number;
  joined: number;
  dailyTarget: number;
  achievementPct: number;
}

/**
 * Computes cumulative daily metrics for a recruiter on a given sourcing date (YYYY-MM-DD).
 */
export async function computeRecruiterDailyMetrics(
  organizationId: string,
  recruiterId: string,
  reportDate: string
): Promise<RecruiterDailyMetrics> {
  const [candidates, latestTarget] = await Promise.all([
    prisma.candidate.findMany({
      where: {
        organizationId,
        recruiterId,
        sourcingDate: reportDate,
      },
      include: { interviews: true },
    }),
    prisma.recruitmentTarget.findFirst({
      where: {
        organizationId,
        teamMemberId: recruiterId,
        periodType: "DAILY",
      },
      orderBy: { targetDate: "desc" },
    }),
  ]);

  const totalSourced = candidates.length;
  const vendorSourced = candidates.filter((c) => c.sourceType === "VENDOR").length;
  const directSourced = totalSourced - vendorSourced;
  const interviews = candidates.flatMap((c) => c.interviews);
  const interviewsScheduled = interviews.filter((i) => i.status !== "CANCELLED").length;
  const interviewsAttended = interviews.filter((i) => i.status === "ATTENDED").length;
  const noShow = interviews.filter((i) => i.status === "NO_SHOW").length;
  const selected = candidates.filter((c) => c.status === "SELECTED" || c.status === "JOINED").length;
  const rejected = candidates.filter((c) => c.status === "REJECTED").length;
  const joined = candidates.filter((c) => c.status === "JOINED").length;
  const pending = Math.max(totalSourced - selected - rejected, 0);

  const dailyTarget = latestTarget?.sourcingTarget ?? 10;
  const achievementPct =
    dailyTarget > 0 ? Math.round((totalSourced / dailyTarget) * 1000) / 10 : 0;

  return {
    totalSourced,
    directSourced,
    vendorSourced,
    interviewsScheduled,
    interviewsAttended,
    noShow,
    selected,
    rejected,
    pending,
    joined,
    dailyTarget,
    achievementPct,
  };
}

/**
 * Automatically finalizes any DRAFT daily reports from previous days (reportDate < today in org TZ)
 * into a single final PENDING report for the reporting Manager, recalculating cumulative day-end
 * metrics so all candidates added across that day are included.
 *
 * Idempotent and race-safe: uses an atomic `status: "DRAFT"` guard on updateMany.
 */
export async function autoFinalizeExpiredDraftReports(organizationId: string): Promise<number> {
  try {
    const reportingConfig = await getOrgReportingConfig(organizationId);
    const cutoff = evaluateCutoffStatus(reportingConfig, getTodayIso(), new Date());
    const currentLocalDate = cutoff.currentLocalDate;

    const expiredDrafts = await prisma.dailyReport.findMany({
      where: {
        organizationId,
        status: "DRAFT",
        reportDate: { lt: currentLocalDate },
      },
      include: {
        recruiter: {
          include: { user: { select: { id: true, fullName: true } } },
        },
        manager: {
          include: { user: { select: { id: true, fullName: true } } },
        },
      },
    });

    if (expiredDrafts.length === 0) return 0;

    let finalizedCount = 0;

    for (const draft of expiredDrafts) {
      const metrics = await computeRecruiterDailyMetrics(
        organizationId,
        draft.recruiterId,
        draft.reportDate
      );

      const finalRemarks =
        draft.remarks && !draft.remarks.startsWith("Saved to today's daily draft")
          ? draft.remarks
          : "Auto-submitted final daily report at end of day.";

      const updated = await prisma.dailyReport.updateMany({
        where: {
          id: draft.id,
          status: "DRAFT",
        },
        data: {
          ...metrics,
          status: "PENDING",
          cutoffStatus: "ON_TIME",
          lateRemarks: "",
          isLocked: false,
          submittedAt: new Date(),
          remarks: finalRemarks,
        },
      });

      if (updated.count === 0) {
        // Already finalized by a concurrent request
        continue;
      }

      finalizedCount += 1;

      await prisma.reportApproval.create({
        data: {
          dailyReportId: draft.id,
          action: "SUBMITTED",
          actorId: draft.recruiter.user.id,
          remarks: finalRemarks,
        },
      });

      if (draft.manager?.user?.id) {
        await prisma.notification.create({
          data: {
            organizationId,
            recipientId: draft.manager.user.id,
            title: `Daily Report Ready: ${draft.recruiter.user.fullName}`,
            message: `${draft.recruiter.user.fullName}'s final daily report for ${draft.reportDate} was auto-submitted (${metrics.totalSourced} CVs sourced, ${metrics.interviewsScheduled} interviews).`,
            category: "REPORT",
            linkUrl: "/reports",
          },
        });
      }
    }

    return finalizedCount;
  } catch (err) {
    console.error("autoFinalizeExpiredDraftReports error:", err);
    return 0;
  }
}
