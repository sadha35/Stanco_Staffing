import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { dailyReportSubmitSchema } from "@/lib/validators";
import { getTodayIso } from "@/lib/utils";
import { evaluateCutoffStatus, getOrgReportingConfig } from "@/lib/reporting-cutoff";
import {
  autoFinalizeExpiredDraftReports,
  computeRecruiterDailyMetrics,
} from "@/lib/auto-finalize-reports";

export async function POST(request: Request) {
  const auth = await requireApiUser(["RECRUITER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  if (!user.recruiterId || !user.recruiterManagerId) {
    return NextResponse.json(
      { error: "Recruiter profile or reporting manager is not configured." },
      { status: 400 }
    );
  }

  try {
    // Ensure any previous-day drafts are auto-finalized before handling today's update
    await autoFinalizeExpiredDraftReports(user.organizationId);

    const body = await request.json().catch(() => ({}));
    const parsed = dailyReportSubmitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid report submission." },
        { status: 400 }
      );
    }

    const reportDate = parsed.data.reportDate || getTodayIso();
    const lateRemarksInput =
      typeof (body as Record<string, unknown>)?.lateRemarks === "string"
        ? String((body as Record<string, unknown>).lateRemarks).trim()
        : "";

    const reportingConfig = await getOrgReportingConfig(user.organizationId);
    const cutoff = evaluateCutoffStatus(reportingConfig, reportDate, new Date());

    const existingReport = await prisma.dailyReport.findUnique({
      where: {
        recruiterId_reportDate: {
          recruiterId: user.recruiterId,
          reportDate,
        },
      },
    });
    if (existingReport?.isLocked) {
      return NextResponse.json(
        { error: "This daily report has already been approved and locked." },
        { status: 409 }
      );
    }

    // Today's submissions accumulate into a single DRAFT throughout the day and
    // auto-finalize into one final report for the Manager at the end of the day.
    // Returned reports or past-date submissions submit immediately as PENDING.
    const isSameDayDraft =
      reportDate === cutoff.currentLocalDate && existingReport?.status !== "RETURNED";

    if (!isSameDayDraft) {
      if (cutoff.isBlocked) {
        return NextResponse.json(
          {
            error: `Daily report submission is blocked after cut-off (${cutoff.cutoffTime} ${cutoff.timeZone}, +${cutoff.gracePeriodMinutes}m grace).`,
            cutoff,
          },
          { status: 403 }
        );
      }
      if (cutoff.requiresLateRemark && !lateRemarksInput && !(parsed.data.remarks || "").trim()) {
        return NextResponse.json(
          {
            error: `Cut-off time (${cutoff.cutoffTime} ${cutoff.timeZone}) has passed. Please provide a late submission remark.`,
            cutoff,
          },
          { status: 400 }
        );
      }
    }

    const metrics = await computeRecruiterDailyMetrics(
      user.organizationId,
      user.recruiterId,
      reportDate
    );

    const manager = await prisma.manager.findUnique({
      where: { id: user.recruiterManagerId },
      include: { user: { select: { id: true, fullName: true } } },
    });

    const trimmedRemarks = (parsed.data.remarks || "").trim();
    const resolvedRemarks = isSameDayDraft
      ? trimmedRemarks ||
        existingReport?.remarks ||
        "Saved to today's daily draft (auto-submits at end of day)."
      : trimmedRemarks || "Daily report submitted for verification.";

    const report = await prisma.dailyReport.upsert({
      where: {
        recruiterId_reportDate: {
          recruiterId: user.recruiterId,
          reportDate,
        },
      },
      update: {
        ...metrics,
        status: isSameDayDraft ? "DRAFT" : "PENDING",
        cutoffStatus: isSameDayDraft ? "ON_TIME" : cutoff.cutoffStatus,
        lateRemarks:
          !isSameDayDraft && cutoff.isLate
            ? lateRemarksInput || trimmedRemarks || "Submitted after cut-off"
            : "",
        isLocked: false,
        submittedAt: isSameDayDraft ? null : new Date(),
        verifiedAt: null,
        remarks: resolvedRemarks,
      },
      create: {
        organizationId: user.organizationId,
        reportDate,
        recruiterId: user.recruiterId,
        managerId: user.recruiterManagerId,
        ...metrics,
        status: isSameDayDraft ? "DRAFT" : "PENDING",
        cutoffStatus: isSameDayDraft ? "ON_TIME" : cutoff.cutoffStatus,
        lateRemarks:
          !isSameDayDraft && cutoff.isLate
            ? lateRemarksInput || trimmedRemarks || "Submitted after cut-off"
            : "",
        isLocked: false,
        submittedAt: isSameDayDraft ? null : new Date(),
        remarks: resolvedRemarks,
      },
    });

    if (!isSameDayDraft) {
      await prisma.reportApproval.create({
        data: {
          dailyReportId: report.id,
          action: "SUBMITTED",
          actorId: user.id,
          remarks: report.remarks,
        },
      });

      if (manager) {
        await prisma.notification.create({
          data: {
            organizationId: user.organizationId,
            recipientId: manager.user.id,
            title: `Daily Report Pending: ${user.fullName}`,
            message: `${user.fullName} submitted daily report for ${reportDate} (${metrics.totalSourced} CVs sourced, ${metrics.interviewsScheduled} interviews).`,
            category: "REPORT",
            linkUrl: "/reports",
          },
        });
      }
    }

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: isSameDayDraft ? "SAVE_DAILY_REPORT_DRAFT" : "SUBMIT_DAILY_REPORT",
      entityType: "DailyReport",
      entityId: report.id,
      changes: {
        reportDate,
        totalSourced: metrics.totalSourced,
        interviewsScheduled: metrics.interviewsScheduled,
        mode: isSameDayDraft ? "DRAFT" : "SUBMITTED",
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({
      report,
      cutoff,
      mode: isSameDayDraft ? "DRAFT" : "SUBMITTED",
    });
  } catch (err) {
    console.error("Submit daily report error:", err);
    return NextResponse.json({ error: "Failed to submit daily report." }, { status: 500 });
  }
}
