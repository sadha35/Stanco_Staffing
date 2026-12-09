import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { clientAssignmentSchema } from "@/lib/validators";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN", "BUSINESS_HEAD"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const client = await prisma.client.findFirst({
    where: { id, organizationId: user.organizationId },
    select: { id: true, name: true, managerId: true },
  });
  if (!client) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }
  if (user.role === "MANAGER" && client.managerId !== user.managerId) {
    return NextResponse.json({ error: "Unauthorized client scope." }, { status: 403 });
  }

  const assignments = await prisma.clientTeamMemberAssignment.findMany({
    where: { organizationId: user.organizationId, clientId: client.id },
    include: {
      teamMember: { include: { user: { select: { fullName: true, email: true } } } },
      assignedBy: { select: { fullName: true } },
    },
    orderBy: { assignedAt: "desc" },
  });

  return NextResponse.json({ assignments });
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const client = await prisma.client.findFirst({
    where: { id, organizationId: user.organizationId },
    select: { id: true, name: true, managerId: true },
  });
  if (!client) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }
  if (user.role === "MANAGER" && client.managerId !== user.managerId) {
    return NextResponse.json(
      { error: "You can only assign team members to clients under your management." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = clientAssignmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid team member assignment payload." },
        { status: 400 }
      );
    }

    const uniqueMemberIds = Array.from(new Set(parsed.data.teamMemberIds));

    // Validate every team member belongs to this organization (and manager scope for Manager role)
    if (uniqueMemberIds.length > 0) {
      const validMembers = await prisma.teamMember.findMany({
        where: {
          id: { in: uniqueMemberIds },
          organizationId: user.organizationId,
          ...(user.role === "MANAGER" && user.managerId ? { managerId: user.managerId } : {}),
        },
        select: { id: true },
      });
      if (validMembers.length !== uniqueMemberIds.length) {
        return NextResponse.json(
          { error: "One or more selected team members are outside your authorized team scope." },
          { status: 403 }
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      // Deactivate assignments removed from selection (preserving historical record)
      await tx.clientTeamMemberAssignment.updateMany({
        where: {
          organizationId: user.organizationId,
          clientId: client.id,
          isActive: true,
          teamMemberId: { notIn: uniqueMemberIds },
        },
        data: { isActive: false },
      });

      // Upsert active assignments for all selected team members (prevents duplicate active rows)
      for (const teamMemberId of uniqueMemberIds) {
        await tx.clientTeamMemberAssignment.upsert({
          where: { clientId_teamMemberId: { clientId: client.id, teamMemberId } },
          update: {
            isActive: true,
            assignedById: user.id,
            notes: parsed.data.notes || "",
          },
          create: {
            organizationId: user.organizationId,
            clientId: client.id,
            teamMemberId,
            assignedById: user.id,
            isActive: true,
            notes: parsed.data.notes || "",
          },
        });
      }
    });

    const activeAssignments = await prisma.clientTeamMemberAssignment.findMany({
      where: { organizationId: user.organizationId, clientId: client.id, isActive: true },
      include: {
        teamMember: { include: { user: { select: { fullName: true } } } },
      },
      orderBy: { assignedAt: "asc" },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "ASSIGN_CLIENT_TEAM_MEMBERS",
      entityType: "Client",
      entityId: client.id,
      changes: {
        clientName: client.name,
        assignedMemberIds: uniqueMemberIds,
        assignedCount: uniqueMemberIds.length,
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({
      assignments: activeAssignments.map((a) => ({
        id: a.id,
        teamMemberId: a.teamMemberId,
        fullName: a.teamMember.user.fullName,
        assignedAt: a.assignedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("Assign client team members error:", err);
    return NextResponse.json({ error: "Failed to save client assignments." }, { status: 500 });
  }
}
