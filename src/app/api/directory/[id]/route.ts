import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { directoryEntrySchema } from "@/lib/validators";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["MANAGER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const existing = await prisma.directoryEntry.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Directory entry not found." }, { status: 404 });
  }

  try {
    const body = await request.json();

    // Support quick active/inactive toggle
    if (typeof body.isActive === "boolean" && Object.keys(body).length === 1) {
      const updated = await prisma.directoryEntry.update({
        where: { id: existing.id },
        data: { isActive: body.isActive, updatedById: user.id },
      });
      await logAudit({
        organizationId: user.organizationId,
        actorId: user.id,
        action: body.isActive ? "REACTIVATE_DIRECTORY_ENTRY" : "DEACTIVATE_DIRECTORY_ENTRY",
        entityType: "DirectoryEntry",
        entityId: updated.id,
        changes: { name: updated.name, isActive: updated.isActive },
        ipAddress: request.headers.get("x-forwarded-for"),
      });
      return NextResponse.json({ entry: updated });
    }

    const parsed = directoryEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid directory entry update." },
        { status: 400 }
      );
    }

    const updated = await prisma.directoryEntry.update({
      where: { id: existing.id },
      data: {
        ...parsed.data,
        updatedById: user.id,
      },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "UPDATE_DIRECTORY_ENTRY",
      entityType: "DirectoryEntry",
      entityId: updated.id,
      changes: { name: updated.name, city: updated.city, isActive: updated.isActive },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ entry: updated });
  } catch (err) {
    console.error("Update directory entry error:", err);
    return NextResponse.json({ error: "Failed to update directory entry." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["MANAGER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const existing = await prisma.directoryEntry.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Directory entry not found." }, { status: 404 });
  }

  await prisma.directoryEntry.delete({ where: { id: existing.id } });
  await logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    action: "DELETE_DIRECTORY_ENTRY",
    entityType: "DirectoryEntry",
    entityId: existing.id,
    changes: { name: existing.name, city: existing.city },
    ipAddress: request.headers.get("x-forwarded-for"),
  });

  return NextResponse.json({ ok: true });
}
