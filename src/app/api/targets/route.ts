import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser, resolveEffectiveManagerId } from "@/lib/auth";
import { targetAssignSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await request.json();
    const parsed = targetAssignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid target payload." },
        { status: 400 }
      );
    }

    const managerId = await resolveEffectiveManagerId(user);
    if (!managerId) {
      return NextResponse.json({ error: "Manager profile not found." }, { status: 400 });
    }

    const member = await prisma.teamMember.findFirst({
      where: {
        id: parsed.data.teamMemberId,
        organizationId: user.organizationId,
      },
      include: { user: { select: { fullName: true } } },
    });
    if (!member) {
      return NextResponse.json({ error: "Team member not found." }, { status: 404 });
    }

    const target = await prisma.recruitmentTarget.upsert({
      where: {
        teamMemberId_periodType_targetDate: {
          teamMemberId: member.id,
          periodType: parsed.data.periodType,
          targetDate: parsed.data.targetDate,
        },
      },
      update: {
        sourcingTarget: parsed.data.sourcingTarget,
        interviewTarget: parsed.data.interviewTarget,
        selectionTarget: parsed.data.selectionTarget,
      },
      create: {
        organizationId: user.organizationId,
        managerId,
        teamMemberId: member.id,
        periodType: parsed.data.periodType,
        targetDate: parsed.data.targetDate,
        sourcingTarget: parsed.data.sourcingTarget,
        interviewTarget: parsed.data.interviewTarget,
        selectionTarget: parsed.data.selectionTarget,
      },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "ASSIGN_TARGET",
      entityType: "RecruitmentTarget",
      entityId: target.id,
      changes: {
        member: member.user.fullName,
        periodType: target.periodType,
        sourcingTarget: target.sourcingTarget,
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ target });
  } catch (err) {
    console.error("Assign target error:", err);
    return NextResponse.json({ error: "Failed to assign target." }, { status: 500 });
  }
}
