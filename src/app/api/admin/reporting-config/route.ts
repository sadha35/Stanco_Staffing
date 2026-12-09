import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { getOrgReportingConfig } from "@/lib/reporting-cutoff";

const configSchema = z.object({
  cutoffTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:mm 24-hour format (e.g. 19:00)"),
  timeZone: z.string().min(2).max(80),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  gracePeriodMinutes: z.number().int().min(0).max(240),
  lateSubmissionPolicy: z.enum(["ALLOW_WITH_REMARK", "FLAG_LATE", "BLOCK"]),
  reminderLeadMinutes: z.number().int().min(0).max(240),
  isActive: z.boolean(),
});

export async function GET() {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const [config, auditLogs] = await Promise.all([
    getOrgReportingConfig(user.organizationId),
    user.role === "SUPER_ADMIN"
      ? prisma.auditLog.findMany({
          where: { organizationId: user.organizationId, entityType: "ReportingConfig" },
          include: { actor: { select: { fullName: true } } },
          orderBy: { createdAt: "desc" },
          take: 25,
        })
      : Promise.resolve([]),
  ]);

  return NextResponse.json({
    config,
    auditLogs: auditLogs.map((a) => ({
      id: a.id,
      action: a.action,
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
  const parsed = configSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid reporting configuration.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const before = await getOrgReportingConfig(user.organizationId);
  const saved = await prisma.reportingConfig.upsert({
    where: { organizationId: user.organizationId },
    create: {
      organizationId: user.organizationId,
      ...parsed.data,
      updatedById: user.id,
    },
    update: {
      ...parsed.data,
      updatedById: user.id,
    },
  });

  await logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    action: "UPDATE_REPORTING_CONFIG",
    entityType: "ReportingConfig",
    entityId: saved.id,
    changes: { before, after: parsed.data },
  });

  return NextResponse.json({ config: saved });
}
