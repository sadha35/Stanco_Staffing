import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser, type UserRole } from "@/lib/auth";
import {
  FEATURE_DEFINITIONS,
  getDefaultPermission,
  type DataScope,
  type FeatureKey,
} from "@/lib/permissions";

const ROLES: UserRole[] = ["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"];

const updateSchema = z.object({
  targetType: z.enum(["ROLE", "USER"]),
  role: z.enum(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"]).optional(),
  userId: z.string().optional(),
  permissions: z.array(
    z.object({
      featureKey: z.string(),
      canView: z.boolean(),
      canCreate: z.boolean(),
      canEdit: z.boolean(),
      canDelete: z.boolean(),
      canApprove: z.boolean(),
      canExport: z.boolean(),
      dataScope: z.enum(["OWN", "ASSIGNED", "TEAM", "ORG"]),
    })
  ),
});

export async function GET() {
  const auth = await requireApiUser(["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const [savedRows, users, auditLogs] = await Promise.all([
    prisma.featurePermission.findMany({
      where: { organizationId: user.organizationId },
      include: { updatedBy: { select: { fullName: true } } },
    }),
    prisma.user.findMany({
      where: { organizationId: user.organizationId, isActive: true },
      select: { id: true, fullName: true, email: true, role: true },
      orderBy: [{ role: "asc" }, { fullName: "asc" }],
    }),
    prisma.auditLog.findMany({
      where: { organizationId: user.organizationId, entityType: "FeaturePermission" },
      include: { actor: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
  ]);

  // Build role matrices with defaults merged
  const roleMatrices: Record<string, Record<string, ReturnType<typeof getDefaultPermission>>> = {};
  for (const role of ROLES) {
    roleMatrices[role] = {};
    for (const def of FEATURE_DEFINITIONS) {
      const override = savedRows.find(
        (r) => !r.userId && r.role === role && r.featureKey === def.key
      );
      roleMatrices[role][def.key] = override
        ? {
            featureKey: def.key,
            canView: override.canView,
            canCreate: override.canCreate,
            canEdit: override.canEdit,
            canDelete: override.canDelete,
            canApprove: override.canApprove,
            canExport: override.canExport,
            dataScope: override.dataScope as DataScope,
          }
        : getDefaultPermission(role, def.key);
    }
  }

  const userOverrides: Record<
    string,
    Record<string, ReturnType<typeof getDefaultPermission>>
  > = {};
  for (const row of savedRows) {
    if (!row.userId) continue;
    if (!userOverrides[row.userId]) userOverrides[row.userId] = {};
    userOverrides[row.userId][row.featureKey] = {
      featureKey: row.featureKey as FeatureKey,
      canView: row.canView,
      canCreate: row.canCreate,
      canEdit: row.canEdit,
      canDelete: row.canDelete,
      canApprove: row.canApprove,
      canExport: row.canExport,
      dataScope: row.dataScope as DataScope,
    };
  }

  return NextResponse.json({
    features: FEATURE_DEFINITIONS,
    roles: ROLES,
    roleMatrices,
    users,
    userOverrides,
    auditLogs: auditLogs.map((a) => ({
      id: a.id,
      action: a.action,
      entityId: a.entityId,
      actorName: a.actor?.fullName || "System",
      changesJson: a.changesJson,
      createdAt: a.createdAt.toISOString(),
    })),
  });
}

export async function PUT(request: NextRequest) {
  const auth = await requireApiUser(["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const body = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid permission configuration payload.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { targetType, role, userId, permissions } = parsed.data;
  if (targetType === "ROLE" && !role) {
    return NextResponse.json({ error: "Role is required." }, { status: 400 });
  }
  if (targetType === "USER" && !userId) {
    return NextResponse.json({ error: "User ID is required." }, { status: 400 });
  }

  for (const perm of permissions) {
    const existing = await prisma.featurePermission.findFirst({
      where: {
        organizationId: user.organizationId,
        featureKey: perm.featureKey,
        ...(targetType === "ROLE" ? { role, userId: null } : { userId }),
      },
    });

    if (existing) {
      await prisma.featurePermission.update({
        where: { id: existing.id },
        data: {
          canView: perm.canView,
          canCreate: perm.canCreate,
          canEdit: perm.canEdit,
          canDelete: perm.canDelete,
          canApprove: perm.canApprove,
          canExport: perm.canExport,
          dataScope: perm.dataScope,
          updatedById: user.id,
        },
      });
    } else {
      await prisma.featurePermission.create({
        data: {
          organizationId: user.organizationId,
          role: targetType === "ROLE" ? role! : null,
          userId: targetType === "USER" ? userId! : null,
          featureKey: perm.featureKey,
          canView: perm.canView,
          canCreate: perm.canCreate,
          canEdit: perm.canEdit,
          canDelete: perm.canDelete,
          canApprove: perm.canApprove,
          canExport: perm.canExport,
          dataScope: perm.dataScope,
          updatedById: user.id,
        },
      });
    }
  }

  await logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    action: "UPDATE_PERMISSIONS",
    entityType: "FeaturePermission",
    entityId: targetType === "ROLE" ? `ROLE:${role}` : `USER:${userId}`,
    changes: { targetType, role, userId, count: permissions.length },
  });

  return NextResponse.json({ success: true });
}
