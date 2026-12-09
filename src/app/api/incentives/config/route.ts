import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";

const incentiveConfigSchema = z.object({
  isActive: z.boolean().default(true),
  presetName: z.string().trim().min(2, "Preset name is required").max(120),
  incentiveAmount: z.coerce.number().min(0, "Incentive amount must be 0 or more").max(1000000),
  perExtraCandidate: z.coerce.number().min(0).max(100000).default(0),
  currency: z.string().trim().max(10).default("INR"),
  description: z.string().trim().max(500).default(""),
});

export async function GET() {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "BUSINESS_HEAD", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const config = await prisma.incentiveConfig.findUnique({
    where: { organizationId: user.organizationId },
  });

  return NextResponse.json({
    config: config || {
      isActive: true,
      presetName: "Client Requirement Fulfilled Bonus",
      incentiveAmount: 1500,
      perExtraCandidate: 0,
      currency: "INR",
      description:
        "Earned automatically when your cumulative joined candidates fulfill the overall client requirement.",
    },
  });
}

export async function PUT(request: Request) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await request.json();
    const parsed = incentiveConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid incentive configuration." },
        { status: 400 }
      );
    }

    const saved = await prisma.incentiveConfig.upsert({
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
      action: "UPDATE_INCENTIVE_CONFIG",
      entityType: "IncentiveConfig",
      entityId: saved.id,
      changes: parsed.data,
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ config: saved });
  } catch (err) {
    console.error("Update incentive config error:", err);
    return NextResponse.json(
      { error: "Failed to save incentive configuration." },
      { status: 500 }
    );
  }
}
