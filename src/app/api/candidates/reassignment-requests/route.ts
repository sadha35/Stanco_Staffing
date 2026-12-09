import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import {
  reassignmentRequestCreateSchema,
  reassignmentRequestReviewSchema,
} from "@/lib/validators";

export async function GET() {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "BUSINESS_HEAD", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const where: Record<string, unknown> = { organizationId: user.organizationId };
  if (user.role === "RECRUITER") {
    where.requestedById = user.id;
  }

  const requests = await prisma.candidateReassignmentRequest.findMany({
    where,
    include: {
      candidate: {
        select: {
          id: true,
          candidateCode: true,
          fullName: true,
          mobile: true,
          lifecycleStage: true,
          status: true,
          client: { select: { name: true } },
          recruiter: { include: { user: { select: { fullName: true } } } },
        },
      },
      requestedBy: { select: { id: true, fullName: true, role: true } },
      reviewedBy: { select: { fullName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ requests });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await request.json();
    const parsed = reassignmentRequestCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reassignment request." },
        { status: 400 }
      );
    }

    const candidate = await prisma.candidate.findFirst({
      where: { id: parsed.data.candidateId, organizationId: user.organizationId },
      select: { id: true, candidateCode: true, fullName: true },
    });
    if (!candidate) {
      return NextResponse.json({ error: "Candidate not found." }, { status: 404 });
    }

    const existingPending = await prisma.candidateReassignmentRequest.findFirst({
      where: {
        organizationId: user.organizationId,
        candidateId: candidate.id,
        requestedById: user.id,
        status: "PENDING",
      },
    });
    if (existingPending) {
      return NextResponse.json(
        { error: "You already have a pending reassignment/exception request for this candidate." },
        { status: 409 }
      );
    }

    const created = await prisma.candidateReassignmentRequest.create({
      data: {
        organizationId: user.organizationId,
        candidateId: candidate.id,
        requestedById: user.id,
        targetClientId: parsed.data.targetClientId || null,
        targetJobId: parsed.data.targetJobId || null,
        reason: parsed.data.reason,
        status: "PENDING",
      },
    });

    // Notify Manager
    if (user.recruiterManagerId) {
      const mgr = await prisma.manager.findUnique({
        where: { id: user.recruiterManagerId },
        select: { userId: true },
      });
      if (mgr) {
        await prisma.notification.create({
          data: {
            organizationId: user.organizationId,
            recipientId: mgr.userId,
            title: "Candidate Reassignment Request",
            message: `${user.fullName} requested reassignment/exception for ${candidate.fullName} (${candidate.candidateCode}): ${parsed.data.reason}`,
            category: "VERIFICATION",
            linkUrl: "/candidates",
          },
        });
      }
    }

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "REQUEST_CANDIDATE_REASSIGNMENT",
      entityType: "CandidateReassignmentRequest",
      entityId: created.id,
      changes: {
        candidateId: candidate.id,
        candidateCode: candidate.candidateCode,
        reason: parsed.data.reason,
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ request: created }, { status: 201 });
  } catch (err) {
    console.error("Create reassignment request error:", err);
    return NextResponse.json({ error: "Failed to submit reassignment request." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await request.json();
    const parsed = reassignmentRequestReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid review payload." },
        { status: 400 }
      );
    }

    const reqRow = await prisma.candidateReassignmentRequest.findFirst({
      where: { id: parsed.data.requestId, organizationId: user.organizationId },
      include: {
        candidate: { select: { id: true, candidateCode: true, fullName: true, status: true } },
        requestedBy: {
          select: { id: true, fullName: true, recruiterProfile: { select: { id: true } } },
        },
      },
    });
    if (!reqRow) {
      return NextResponse.json({ error: "Reassignment request not found." }, { status: 404 });
    }
    if (reqRow.status !== "PENDING") {
      return NextResponse.json({ error: "This request has already been reviewed." }, { status: 409 });
    }

    const nextStatus = parsed.data.action === "approve" ? "APPROVED" : "REJECTED";

    const updated = await prisma.$transaction(async (tx) => {
      const savedReq = await tx.candidateReassignmentRequest.update({
        where: { id: reqRow.id },
        data: {
          status: nextStatus,
          reviewedById: user.id,
          reviewRemarks: parsed.data.reviewRemarks,
          reviewedAt: new Date(),
        },
      });

      if (parsed.data.action === "approve") {
        const candUpdate: Record<string, unknown> = {};
        if (reqRow.requestedBy.recruiterProfile?.id) {
          candUpdate.recruiterId = reqRow.requestedBy.recruiterProfile.id;
        }
        if (reqRow.targetClientId) {
          candUpdate.clientId = reqRow.targetClientId;
        }
        if (reqRow.targetJobId) {
          candUpdate.jobRequirementId = reqRow.targetJobId;
        }
        if (Object.keys(candUpdate).length > 0) {
          await tx.candidate.update({
            where: { id: reqRow.candidateId },
            data: candUpdate,
          });
        }

        await tx.candidateStatusHistory.create({
          data: {
            organizationId: user.organizationId,
            candidateId: reqRow.candidateId,
            fromStatus: reqRow.candidate.status,
            toStatus: reqRow.candidate.status,
            changedById: user.id,
            remarks: `Reassignment approved to ${reqRow.requestedBy.fullName}. ${parsed.data.reviewRemarks}`.trim(),
          },
        });
      }

      await tx.notification.create({
        data: {
          organizationId: user.organizationId,
          recipientId: reqRow.requestedById,
          title: `Candidate Reassignment ${nextStatus === "APPROVED" ? "Approved" : "Rejected"}`,
          message: `Your request for ${reqRow.candidate.fullName} (${reqRow.candidate.candidateCode}) was ${nextStatus.toLowerCase()} by ${user.fullName}.`,
          category: "VERIFICATION",
          linkUrl: "/candidates",
        },
      });

      return savedReq;
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: `REASSIGNMENT_${nextStatus}`,
      entityType: "CandidateReassignmentRequest",
      entityId: updated.id,
      changes: {
        candidateId: reqRow.candidateId,
        action: parsed.data.action,
        reviewRemarks: parsed.data.reviewRemarks,
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ request: updated });
  } catch (err) {
    console.error("Review reassignment request error:", err);
    return NextResponse.json({ error: "Failed to review reassignment request." }, { status: 500 });
  }
}
