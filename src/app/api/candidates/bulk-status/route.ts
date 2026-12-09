import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { deriveLifecycleStageFromStatus } from "@/lib/lifecycle";
import { getTodayIso } from "@/lib/utils";

const bulkStatusSchema = z.object({
  candidateIds: z.array(z.string().min(1)).min(1, "Select at least one candidate."),
  status: z.string().min(1, "Select a target status."),
  joinedDate: z.string().optional(),
  remarks: z.string().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const body = await request.json().catch(() => null);
  const parsed = bulkStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid bulk status update payload." },
      { status: 400 }
    );
  }

  const { candidateIds, status, joinedDate, remarks } = parsed.data;
  const uniqueIds = Array.from(new Set(candidateIds));

  const where: Record<string, unknown> = {
    organizationId: user.organizationId,
    id: { in: uniqueIds },
  };
  if (user.role === "RECRUITER" && user.recruiterId) {
    where.recruiterId = user.recruiterId;
  } else if (user.role === "MANAGER" && user.managerId) {
    where.recruiter = { managerId: user.managerId };
  }

  const candidates = await prisma.candidate.findMany({
    where,
    select: { id: true, status: true, joinedDate: true, offeredAt: true, billedAt: true },
  });

  if (candidates.length === 0) {
    return NextResponse.json(
      { error: "No authorized candidates found for bulk update." },
      { status: 404 }
    );
  }

  const nextStage = deriveLifecycleStageFromStatus(status);
  const today = getTodayIso();
  const effectiveJoinedDate =
    nextStage === "JOINED" || nextStage === "BILLED"
      ? (joinedDate && joinedDate.trim()) || today
      : undefined;

  await prisma.$transaction(async (tx) => {
    for (const c of candidates) {
      await tx.candidate.update({
        where: { id: c.id },
        data: {
          status,
          lifecycleStage: nextStage,
          ...(nextStage === "TO_BE_JOINED" && !c.offeredAt ? { offeredAt: new Date() } : {}),
          ...(effectiveJoinedDate && !c.joinedDate ? { joinedDate: effectiveJoinedDate } : {}),
          ...(nextStage === "BILLED" && !c.billedAt ? { billedAt: new Date() } : {}),
        },
      });

      await tx.candidateStatusHistory.create({
        data: {
          organizationId: user.organizationId,
          candidateId: c.id,
          fromStatus: c.status,
          toStatus: status,
          changedById: user.id,
          remarks: remarks?.trim() || "Bulk status update",
        },
      });
    }
  });

  await logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    action: "BULK_UPDATE_CANDIDATE_STATUS",
    entityType: "Candidate",
    entityId: `BULK:${candidates.length}`,
    changes: {
      count: candidates.length,
      status,
      lifecycleStage: nextStage,
      candidateIds: candidates.map((c) => c.id),
    },
  });

  return NextResponse.json({
    updatedCount: candidates.length,
    status,
    lifecycleStage: nextStage,
  });
}
