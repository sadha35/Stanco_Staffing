import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { referralConfigSchema } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "BUSINESS_HEAD", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const config = await prisma.referralConfig.findUnique({
    where: { organizationId: user.organizationId },
    include: { updatedBy: { select: { fullName: true } } },
  });

  return NextResponse.json({
    config: config || {
      eligibilityDaysAfterDoj: 30,
      paymentAmount: 0,
      currency: "INR",
      reminderLeadDays: 3,
      isActive: true,
      notes: "Default referral policy (not yet customized by Manager/Admin).",
      isDefault: true,
    },
  });
}

export async function PUT(request: Request) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await request.json();
    const parsed = referralConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid referral configuration." },
        { status: 400 }
      );
    }

    const saved = await prisma.referralConfig.upsert({
      where: { organizationId: user.organizationId },
      update: {
        ...parsed.data,
        updatedById: user.id,
      },
      create: {
        organizationId: user.organizationId,
        ...parsed.data,
        updatedById: user.id,
      },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "UPDATE_REFERRAL_CONFIG",
      entityType: "ReferralConfig",
      entityId: saved.id,
      changes: parsed.data,
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ config: saved });
  } catch (err) {
    console.error("Save referral config error:", err);
    return NextResponse.json({ error: "Failed to save referral policy." }, { status: 500 });
  }
}
