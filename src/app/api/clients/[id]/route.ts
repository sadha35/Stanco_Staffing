import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { clientSchema } from "@/lib/validators";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const client = await prisma.client.findFirst({
    where: { id, organizationId: user.organizationId },
    include: {
      vendor: { select: { id: true, name: true, status: true } },
      teamAssignments: {
        where: { isActive: true },
        include: {
          teamMember: { include: { user: { select: { fullName: true, email: true } } } },
        },
      },
    },
  });

  if (!client) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  if (user.role === "MANAGER" && client.managerId !== user.managerId) {
    return NextResponse.json({ error: "Unauthorized client scope." }, { status: 403 });
  }

  if (user.role === "RECRUITER") {
    const isAssigned = client.teamAssignments.some((a) => a.teamMemberId === user.recruiterId);
    if (!isAssigned) {
      return NextResponse.json(
        { error: "Access denied: this client is not assigned to you." },
        { status: 403 }
      );
    }
  }

  return NextResponse.json({ client });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const existing = await prisma.client.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }
  if (user.role === "MANAGER" && existing.managerId !== user.managerId) {
    return NextResponse.json(
      { error: "You can only edit clients aligned to your account." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = clientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid client payload." },
        { status: 400 }
      );
    }

    const { vendorId, teamMemberIds, ...clientFields } = parsed.data;
    const normalizedVendorId =
      vendorId === undefined
        ? existing.vendorId
        : vendorId && vendorId.trim()
          ? vendorId.trim()
          : null;

    if (normalizedVendorId) {
      const validVendor = await prisma.vendor.findFirst({
        where: {
          id: normalizedVendorId,
          organizationId: user.organizationId,
          approvalStatus: "APPROVED",
          status: "ACTIVE",
        },
        select: { id: true },
      });
      if (!validVendor) {
        return NextResponse.json(
          { error: "Selected vendor does not exist, is not approved, or is inactive." },
          { status: 400 }
        );
      }
    }

    if (teamMemberIds !== undefined) {
      const uniqueIds = Array.from(new Set(teamMemberIds));
      if (uniqueIds.length > 0) {
        const validRecruiters = await prisma.teamMember.findMany({
          where: {
            id: { in: uniqueIds },
            organizationId: user.organizationId,
            ...(user.role === "MANAGER" && user.managerId ? { managerId: user.managerId } : {}),
          },
          select: { id: true },
        });
        if (validRecruiters.length !== uniqueIds.length) {
          return NextResponse.json(
            { error: "One or more selected recruiters are outside your authorized scope." },
            { status: 403 }
          );
        }
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.client.update({
        where: { id: existing.id },
        data: {
          ...clientFields,
          vendorId: normalizedVendorId,
        },
      });

      if (teamMemberIds !== undefined) {
        const uniqueIds = Array.from(new Set(teamMemberIds));
        await tx.clientTeamMemberAssignment.updateMany({
          where: {
            organizationId: user.organizationId,
            clientId: existing.id,
            isActive: true,
            teamMemberId: { notIn: uniqueIds },
          },
          data: { isActive: false },
        });

        for (const teamMemberId of uniqueIds) {
          await tx.clientTeamMemberAssignment.upsert({
            where: { clientId_teamMemberId: { clientId: existing.id, teamMemberId } },
            update: { isActive: true, assignedById: user.id },
            create: {
              organizationId: user.organizationId,
              clientId: existing.id,
              teamMemberId,
              assignedById: user.id,
              isActive: true,
            },
          });
        }
      }

      return tx.client.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          vendor: { select: { id: true, name: true, status: true } },
          teamAssignments: {
            where: { isActive: true },
            include: {
              teamMember: { include: { user: { select: { fullName: true, email: true } } } },
            },
            orderBy: { assignedAt: "asc" },
          },
        },
      });
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "UPDATE_CLIENT",
      entityType: "Client",
      entityId: updated.id,
      changes: {
        name: updated.name,
        status: updated.status,
        vendorId: normalizedVendorId,
        currentRequirement: updated.currentRequirement,
        ...(teamMemberIds !== undefined ? { assignedRecruiterIds: teamMemberIds } : {}),
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ client: updated });
  } catch (err) {
    console.error("Update client error:", err);
    return NextResponse.json({ error: "Failed to update client." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const existing = await prisma.client.findFirst({
    where: { id, organizationId: user.organizationId },
    include: { _count: { select: { jobRequirements: true, candidates: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }
  if (user.role === "MANAGER" && existing.managerId !== user.managerId) {
    return NextResponse.json(
      { error: "You can only delete clients aligned to your account." },
      { status: 403 }
    );
  }

  if (existing._count.jobRequirements > 0 || existing._count.candidates > 0) {
    return NextResponse.json(
      {
        error: `Cannot delete '${existing.name}' because it has linked job requirements or candidates. Set its status to Closed instead.`,
      },
      { status: 409 }
    );
  }

  await prisma.client.delete({ where: { id: existing.id } });
  await logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    action: "DELETE_CLIENT",
    entityType: "Client",
    entityId: existing.id,
    changes: { name: existing.name },
    ipAddress: request.headers.get("x-forwarded-for"),
  });

  return NextResponse.json({ ok: true });
}
