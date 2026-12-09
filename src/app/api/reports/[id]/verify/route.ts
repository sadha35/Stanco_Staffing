import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { dailyReportVerifySchema } from "@/lib/validators";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const report = await prisma.dailyReport.findFirst({
    where: { id, organizationId: user.organizationId },
    include: {
      recruiter: { include: { user: { select: { id: true, fullName: true } } } },
    },
  });
  if (!report) {
    return NextResponse.json({ error: "Daily report not found." }, { status: 404 });
  }
  if (user.role === "MANAGER" && report.managerId !== user.managerId) {
    return NextResponse.json(
      { error: "You can only verify reports from your assigned team." },
      { status: 403 }
    );
  }
  if (report.isLocked) {
    return NextResponse.json(
      { error: "This report is already approved and locked." },
      { status: 409 }
    );
  }

  try {
    const body = await request.json();
    const rawAction = String(body?.action || "").toLowerCase();
    if (rawAction === "under_review") {
      const updated = await prisma.dailyReport.update({
        where: { id: report.id },
        data: {
          status: "UNDER_REVIEW",
          reviewedById: user.id,
          reviewedAt: new Date(),
          managerRemarks: String(body?.managerRemarks || "").trim() || report.managerRemarks,
        },
      });
      await prisma.reportApproval.create({
        data: {
          dailyReportId: report.id,
          action: "UNDER_REVIEW",
          actorId: user.id,
          remarks: updated.managerRemarks || "Marked Under Review",
        },
      });
      return NextResponse.json({ report: updated });
    }

    const parsed = dailyReportVerifySchema.safeParse({
      action: rawAction === "reject" ? "return" : rawAction,
      managerRemarks: body?.managerRemarks ?? "",
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid verification action." },
        { status: 400 }
      );
    }

    const isApprove = parsed.data.action === "approve";
    const remarks =
      parsed.data.managerRemarks.trim() || (isApprove ? "Verified and approved." : "");

    const updated = await prisma.dailyReport.update({
      where: { id: report.id },
      data: {
        status: isApprove ? "APPROVED" : rawAction === "reject" ? "REJECTED" : "RETURNED",
        isLocked: isApprove,
        verifiedAt: new Date(),
        reviewedById: user.id,
        reviewedAt: new Date(),
        managerRemarks: remarks,
      },
    });

    await prisma.reportApproval.create({
      data: {
        dailyReportId: report.id,
        action: isApprove ? "APPROVED" : "RETURNED",
        actorId: user.id,
        remarks,
      },
    });

    await prisma.notification.create({
      data: {
        organizationId: user.organizationId,
        recipientId: report.recruiter.user.id,
        title: isApprove ? "Daily Report Approved" : "Daily Report Returned for Correction",
        message: isApprove
          ? `Your daily report for ${report.reportDate} was approved by ${user.fullName}.`
          : `Remarks from ${user.fullName}: ${remarks}`,
        category: "VERIFICATION",
        linkUrl: "/recruiter",
      },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: isApprove ? "APPROVE_DAILY_REPORT" : "RETURN_DAILY_REPORT",
      entityType: "DailyReport",
      entityId: report.id,
      changes: { status: updated.status, remarks },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ report: updated });
  } catch (err) {
    console.error("Verify report error:", err);
    return NextResponse.json({ error: "Failed to verify daily report." }, { status: 500 });
  }
}
