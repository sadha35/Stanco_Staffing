import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(120),
  phone: z.string().trim().max(25).optional().default(""),
  currentPassword: z.string().optional().default(""),
  newPassword: z.string().optional().default(""),
});

export async function GET() {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const record = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      createdAt: true,
      organization: { select: { name: true } },
      managerProfile: { select: { department: true } },
      recruiterProfile: { select: { employeeCode: true } },
    },
  });

  if (!record) {
    return NextResponse.json({ error: "User profile not found." }, { status: 404 });
  }

  return NextResponse.json({
    profile: {
      id: record.id,
      fullName: record.fullName,
      email: record.email,
      phone: record.phone || "",
      role: record.role,
      organizationName: record.organization.name,
      department: record.managerProfile?.department || "",
      employeeCode: record.recruiterProfile?.employeeCode || "",
      designation: "",
      createdAt: record.createdAt.toISOString(),
    },
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await request.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid profile details." },
        { status: 400 }
      );
    }

    const { fullName, phone, currentPassword, newPassword } = parsed.data;
    const dataToUpdate: { fullName: string; phone: string; passwordHash?: string } = {
      fullName,
      phone,
    };

    if (newPassword && newPassword.trim().length > 0) {
      if (newPassword.trim().length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters." },
          { status: 400 }
        );
      }
      if (!currentPassword) {
        return NextResponse.json(
          { error: "Current password is required to set a new password." },
          { status: 400 }
        );
      }
      const existing = await prisma.user.findUnique({
        where: { id: user.id },
        select: { passwordHash: true },
      });
      if (!existing) {
        return NextResponse.json({ error: "User not found." }, { status: 404 });
      }
      const valid = await bcrypt.compare(currentPassword, existing.passwordHash);
      if (!valid) {
        return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
      }
      dataToUpdate.passwordHash = await bcrypt.hash(newPassword.trim(), 10);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: dataToUpdate,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
      },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "PROFILE_UPDATED",
      entityType: "User",
      entityId: user.id,
      changes: { fullName: updated.fullName, phone: updated.phone },
    });

    return NextResponse.json({ profile: updated });
  } catch (error) {
    console.error("Update profile error:", error);
    return NextResponse.json({ error: "Could not update profile." }, { status: 500 });
  }
}
