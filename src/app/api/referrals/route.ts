import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { evaluateInternalReferral } from "@/lib/referrals";
import { referralPaymentPatchSchema } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "BUSINESS_HEAD", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const where: Record<string, unknown> = { organizationId: user.organizationId };
  if (user.role === "RECRUITER" && user.recruiterId) {
    where.recruiterId = user.recruiterId;
  } else if (user.role === "MANAGER" && user.managerId) {
    where.recruiter = { managerId: user.managerId };
  }

  const [referrals, config] = await Promise.all([
    prisma.internalReferral.findMany({
      where,
      include: {
        candidate: {
          select: {
            id: true,
            candidateCode: true,
            status: true,
            lifecycleStage: true,
            joinedDate: true,
            client: { select: { name: true } },
          },
        },
        recruiter: { include: { user: { select: { id: true, fullName: true } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.referralConfig.findUnique({ where: { organizationId: user.organizationId } }),
  ]);

  const defaultDays = config?.eligibilityDaysAfterDoj ?? 30;
  const leadDays = config?.reminderLeadDays ?? 3;

  const enriched = [];
  for (const r of referrals) {
    const effectiveDoj = r.doj || r.candidate.joinedDate || null;
    const effectiveDays = r.eligibilityDaysSnapshot ?? defaultDays;
    const evaluation = evaluateInternalReferral({
      doj: effectiveDoj,
      eligibilityDays: effectiveDays,
      reminderLeadDays: leadDays,
      currentPaymentStatus: r.paymentStatus,
    });

    // Generate one-time reminder notification for responsible recruiter when due
    if (evaluation.reminderDue && !r.reminderSentAt && r.paymentStatus !== "PAID") {
      await prisma.internalReferral.update({
        where: { id: r.id },
        data: {
          paymentStatus: evaluation.computedStatus,
          eligibleDate: evaluation.eligibleDate,
          reminderDate: evaluation.reminderDate,
          reminderSentAt: new Date(),
        },
      });
      await prisma.notification.create({
        data: {
          organizationId: user.organizationId,
          recipientId: r.recruiter.user.id,
          title: "Internal Referral Payout Reminder",
          message: `Referral for ${r.referredCandidateName} (referred by ${r.referringEmployeeCode}${
            r.referringEmployeeName ? ` - ${r.referringEmployeeName}` : ""
          }) reaches payout eligibility on ${evaluation.eligibleDate}.`,
          category: "SYSTEM",
          linkUrl: "/recruiter",
        },
      });
    }

    enriched.push({
      id: r.id,
      candidateId: r.candidateId,
      candidateCode: r.candidate.candidateCode,
      clientName: r.candidate.client.name,
      recruiterId: r.recruiterId,
      recruiterName: r.recruiter.user.fullName,
      referringEmployeeCode: r.referringEmployeeCode,
      referringEmployeeName: r.referringEmployeeName,
      referredCandidateName: r.referredCandidateName,
      referredCandidateMobile: r.referredCandidateMobile,
      doj: effectiveDoj,
      eligibilityDays: effectiveDays,
      paymentAmount: r.paymentAmountSnapshot ?? config?.paymentAmount ?? 0,
      currency: config?.currency || "INR",
      eligibleDate: evaluation.eligibleDate,
      reminderDate: evaluation.reminderDate,
      paymentStatus:
        r.paymentStatus === "PAID" || r.paymentStatus === "INELIGIBLE"
          ? r.paymentStatus
          : evaluation.computedStatus,
      reminderDue: evaluation.reminderDue,
      summary: evaluation.summary,
      paidAt: r.paidAt ? r.paidAt.toISOString() : null,
      remarks: r.remarks,
    });
  }

  return NextResponse.json({
    referrals: enriched,
    config: config || {
      eligibilityDaysAfterDoj: 30,
      paymentAmount: 0,
      currency: "INR",
      reminderLeadDays: 3,
      isActive: true,
    },
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await request.json();
    const referralId = String(body.referralId || "").trim();
    if (!referralId) {
      return NextResponse.json({ error: "referralId is required." }, { status: 400 });
    }

    const parsed = referralPaymentPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid referral update payload." },
        { status: 400 }
      );
    }

    const existing = await prisma.internalReferral.findFirst({
      where: { id: referralId, organizationId: user.organizationId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Referral record not found." }, { status: 404 });
    }

    // Prevent duplicate payout for an already paid referral
    if (existing.paymentStatus === "PAID" && parsed.data.paymentStatus === "PAID") {
      return NextResponse.json(
        { error: "This referral has already been marked as Paid. Duplicate payout prevented." },
        { status: 409 }
      );
    }

    const config = await prisma.referralConfig.findUnique({
      where: { organizationId: user.organizationId },
    });
    const effectiveDoj = parsed.data.doj !== undefined ? parsed.data.doj || null : existing.doj;
    const evalRes = evaluateInternalReferral({
      doj: effectiveDoj,
      eligibilityDays: existing.eligibilityDaysSnapshot ?? config?.eligibilityDaysAfterDoj ?? 30,
      reminderLeadDays: config?.reminderLeadDays ?? 3,
      currentPaymentStatus: parsed.data.paymentStatus,
    });

    const updated = await prisma.internalReferral.update({
      where: { id: existing.id },
      data: {
        doj: effectiveDoj,
        eligibleDate: evalRes.eligibleDate,
        reminderDate: evalRes.reminderDate,
        paymentStatus: parsed.data.paymentStatus,
        paidAt: parsed.data.paymentStatus === "PAID" ? new Date() : existing.paidAt,
        remarks: parsed.data.remarks ?? existing.remarks,
      },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "UPDATE_INTERNAL_REFERRAL_PAYMENT",
      entityType: "InternalReferral",
      entityId: updated.id,
      changes: {
        fromStatus: existing.paymentStatus,
        toStatus: updated.paymentStatus,
        doj: updated.doj,
        remarks: updated.remarks,
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ referral: updated });
  } catch (err) {
    console.error("Update internal referral error:", err);
    return NextResponse.json({ error: "Failed to update referral record." }, { status: 500 });
  }
}
