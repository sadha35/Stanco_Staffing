import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { teamCreateSchema } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER"]);
  if ("error" in auth) return auth.error;

  const teams = await prisma.team.findMany({
    where: { organizationId: auth.user.organizationId },
    include: {
      manager: { include: { user: { select: { fullName: true } } } },
      _count: { select: { members: true } },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ teams });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await request.json();
    const parsed = teamCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid team payload." },
        { status: 400 }
      );
    }

    const exists = await prisma.team.findFirst({
      where: { organizationId: user.organizationId, name: parsed.data.name },
    });
    if (exists) {
      return NextResponse.json(
        { error: `A team named '${parsed.data.name}' already exists.` },
        { status: 409 }
      );
    }

    let managerId = parsed.data.managerId || "";
    if (!managerId) {
      const firstMgr = await prisma.manager.findFirst({
        where: { organizationId: user.organizationId },
        include: { user: true },
      });
      managerId = firstMgr?.id || "";
    }
    if (!managerId) {
      return NextResponse.json(
        { error: "Please create a Manager login before onboarding a team." },
        { status: 400 }
      );
    }

    const mgr = await prisma.manager.findUnique({ where: { id: managerId } });
    const team = await prisma.team.create({
      data: {
        organizationId: user.organizationId,
        name: parsed.data.name,
        category: parsed.data.category || "GENERAL_STAFFING",
        managerId,
        leadUserId: mgr?.userId ?? null,
        leadRole: "MANAGER",
        isActive: true,
      },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "ONBOARD_TEAM",
      entityType: "Team",
      entityId: team.id,
      changes: { name: team.name, category: team.category },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ team }, { status: 201 });
  } catch (err) {
    console.error("Create team error:", err);
    return NextResponse.json({ error: "Failed to onboard team." }, { status: 500 });
  }
}
