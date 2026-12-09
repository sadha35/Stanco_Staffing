import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, logAudit, requireApiUser } from "@/lib/auth";
import { userUpdateSchema } from "@/lib/validators";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const existing = await prisma.user.findFirst({
    where: { id, organizationId: user.organizationId },
    include: { recruiterProfile: true, managerProfile: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = userUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid user update." },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (parsed.data.fullName) updateData.fullName = parsed.data.fullName;
    if (parsed.data.email) updateData.email = parsed.data.email.toLowerCase();
    if (parsed.data.phone !== undefined) updateData.phone = parsed.data.phone;
    if (parsed.data.role) updateData.role = parsed.data.role;
    if (parsed.data.isActive !== undefined) updateData.isActive = parsed.data.isActive;
    if (parsed.data.password && parsed.data.password.length >= 8) {
      updateData.passwordHash = await hashPassword(parsed.data.password);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: existing.id },
        data: updateData,
      });

      if (existing.recruiterProfile && (parsed.data.managerId || parsed.data.teamId !== undefined)) {
        await tx.teamMember.update({
          where: { id: existing.recruiterProfile.id },
          data: {
            ...(parsed.data.managerId ? { managerId: parsed.data.managerId } : {}),
            ...(parsed.data.teamId !== undefined ? { teamId: parsed.data.teamId || null } : {}),
            ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
          },
        });
      }

      return u;
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "UPDATE_USER",
      entityType: "User",
      entityId: updated.id,
      changes: { email: updated.email, role: updated.role, isActive: updated.isActive },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update user error:", err);
    return NextResponse.json({ error: "Failed to update user." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  if (id === user.id) {
    return NextResponse.json({ error: "You cannot delete your own active login." }, { status: 400 });
  }

  const existing = await prisma.user.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  try {
    await prisma.user.delete({ where: { id: existing.id } });
    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "DELETE_USER",
      entityType: "User",
      entityId: existing.id,
      changes: { email: existing.email },
      ipAddress: request.headers.get("x-forwarded-for"),
    });
    return NextResponse.json({ ok: true, mode: "deleted" });
  } catch {
    // Safely deactivate when operational history links to this account
    await prisma.user.update({ where: { id: existing.id }, data: { isActive: false } });
    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "DEACTIVATE_USER",
      entityType: "User",
      entityId: existing.id,
      changes: { email: existing.email },
      ipAddress: request.headers.get("x-forwarded-for"),
    });
    return NextResponse.json({ ok: true, mode: "deactivated" });
  }
}
