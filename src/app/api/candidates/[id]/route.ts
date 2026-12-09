import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { candidateStatusPatchSchema } from "@/lib/validators";
import { getTodayIso } from "@/lib/utils";
import { deleteCvFile, saveCvFile, validateCvFile } from "@/lib/storage";
import { evaluateVendorInvoiceability } from "@/lib/invoiceable";
import { deriveLifecycleStageFromStatus } from "@/lib/lifecycle";
import { evaluateInternalReferral } from "@/lib/referrals";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const existing = await prisma.candidate.findFirst({
    where: { id, organizationId: user.organizationId },
    include: {
      interviews: { orderBy: { createdAt: "desc" }, take: 1 },
      attachments: true,
      vendor: { select: { id: true, name: true, invoiceableDays: true } },
      internalReferral: true,
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Candidate not found." }, { status: 404 });
  }
  if (user.role === "RECRUITER" && existing.recruiterId !== user.recruiterId) {
    return NextResponse.json({ error: "You can only update your own candidates." }, { status: 403 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    let rawPayload: Record<string, unknown> = {};
    let cvFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      for (const [key, value] of formData.entries()) {
        if (key === "cv" && value instanceof File && value.size > 0) {
          cvFile = value;
        } else if (typeof value === "string") {
          rawPayload[key] = value;
        }
      }
    } else {
      rawPayload = await request.json();
    }

    const parsed = candidateStatusPatchSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid candidate update." },
        { status: 400 }
      );
    }

    if (cvFile) {
      const cvCheck = validateCvFile(cvFile);
      if (!cvCheck.valid) {
        return NextResponse.json({ error: cvCheck.error }, { status: 400 });
      }
    }

    let nextClientId = existing.clientId;
    let nextJobId = existing.jobRequirementId;

    if (parsed.data.clientId && parsed.data.clientId !== existing.clientId) {
      const client = await prisma.client.findFirst({
        where: { id: parsed.data.clientId, organizationId: user.organizationId },
      });
      if (!client) {
        return NextResponse.json({ error: "Selected client not found." }, { status: 404 });
      }
      if (user.role === "RECRUITER" && user.recruiterId) {
        const assigned = await prisma.clientTeamMemberAssignment.findFirst({
          where: {
            organizationId: user.organizationId,
            clientId: client.id,
            teamMemberId: user.recruiterId,
            isActive: true,
          },
          select: { id: true },
        });
        if (!assigned) {
          return NextResponse.json(
            { error: `Access denied: client '${client.name}' is not assigned to you.` },
            { status: 403 }
          );
        }
      }
      nextClientId = client.id;
    }

    if (parsed.data.jobRequirementId !== undefined) {
      if (parsed.data.jobRequirementId) {
        const job = await prisma.jobRequirement.findFirst({
          where: { id: parsed.data.jobRequirementId, organizationId: user.organizationId },
          select: { id: true },
        });
        if (job) nextJobId = job.id;
      } else if (nextClientId !== existing.clientId) {
        const fallbackJob = await prisma.jobRequirement.findFirst({
          where: { organizationId: user.organizationId, clientId: nextClientId },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        });
        if (fallbackJob) nextJobId = fallbackJob.id;
      }
    }

    let nextVendorId = existing.vendorId;
    let nextSnapshot = existing.vendorInvoiceableDaysSnapshot;
    const effectiveSourceType = parsed.data.sourceType ?? existing.sourceType;

    if (effectiveSourceType !== "VENDOR") {
      nextVendorId = null;
      nextSnapshot = null;
    } else if (parsed.data.vendorId !== undefined) {
      if (parsed.data.vendorId) {
        const v = await prisma.vendor.findFirst({
          where: { id: parsed.data.vendorId, organizationId: user.organizationId },
        });
        nextVendorId = v?.id ?? null;
        if (v && v.id !== existing.vendorId) {
          nextSnapshot = v.invoiceableDays ?? null;
        }
      } else {
        nextVendorId = null;
        nextSnapshot = null;
      }
    }

    const nextStatus = parsed.data.status ?? existing.status;
    const nextLifecycleStage =
      parsed.data.lifecycleStage ??
      (nextStatus !== existing.status
        ? deriveLifecycleStageFromStatus(nextStatus)
        : existing.lifecycleStage);
    const statusChanged =
      nextStatus !== existing.status || nextLifecycleStage !== existing.lifecycleStage;

    if (
      effectiveSourceType === "VENDOR" &&
      nextVendorId &&
      nextSnapshot === null &&
      (nextStatus === "JOINED" || nextStatus === "BILLED" || nextLifecycleStage === "JOINED")
    ) {
      const v = await prisma.vendor.findUnique({ where: { id: nextVendorId } });
      nextSnapshot = v?.invoiceableDays ?? null;
    }

    const nextJoinedDate =
      parsed.data.joinedDate !== undefined
        ? parsed.data.joinedDate || null
        : nextStatus === "JOINED" || nextStatus === "BILLED" || nextLifecycleStage === "JOINED"
          ? existing.joinedDate || getTodayIso()
          : existing.joinedDate;

    const nextBilledAt =
      existing.billedAt ||
      (nextStatus === "BILLED" ||
      nextLifecycleStage === "BILLED" ||
      Boolean(parsed.data.invoiceRef?.trim())
        ? new Date()
        : null);

    const savedCv = cvFile ? await saveCvFile(user.organizationId, cvFile) : null;
    const refConfig = existing.internalReferral
      ? await prisma.referralConfig.findUnique({ where: { organizationId: user.organizationId } })
      : null;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.candidate.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.fullName !== undefined ? { fullName: parsed.data.fullName } : {}),
          ...(parsed.data.mobile !== undefined ? { mobile: parsed.data.mobile } : {}),
          ...(rawPayload.alternateMobile !== undefined
            ? { alternateMobile: String(rawPayload.alternateMobile || "").trim() }
            : {}),
          ...(parsed.data.email !== undefined ? { email: parsed.data.email } : {}),
          clientId: nextClientId,
          jobRequirementId: nextJobId,
          ...(parsed.data.workLocation !== undefined ? { workLocation: parsed.data.workLocation } : {}),
          ...(parsed.data.experienceYears !== undefined ? { experienceYears: parsed.data.experienceYears } : {}),
          ...(parsed.data.qualification !== undefined ? { qualification: parsed.data.qualification } : {}),
          ...(rawPayload.department !== undefined
            ? { department: String(rawPayload.department || "").trim() }
            : {}),
          ...(parsed.data.gender !== undefined ? { gender: parsed.data.gender } : {}),
          ...(parsed.data.age !== undefined ? { age: parsed.data.age } : {}),
          ...(parsed.data.address !== undefined ? { address: parsed.data.address } : {}),
          ...(parsed.data.sourceType !== undefined ? { sourceType: parsed.data.sourceType } : {}),
          ...(parsed.data.sourceDetail !== undefined ? { sourceDetail: parsed.data.sourceDetail } : {}),
          vendorId: nextVendorId,
          vendorInvoiceableDaysSnapshot: nextSnapshot,
          lifecycleStage: nextLifecycleStage,
          status: nextStatus,
          ...(parsed.data.finalStatus !== undefined ? { finalStatus: parsed.data.finalStatus } : {}),
          joinedDate: nextJoinedDate,
          billedAt: nextBilledAt,
          ...(parsed.data.invoiceRef !== undefined ? { invoiceRef: parsed.data.invoiceRef } : {}),
          ...(parsed.data.remarks !== undefined ? { remarks: parsed.data.remarks } : {}),
        },
      });

      if (statusChanged) {
        await tx.candidateStatusHistory.create({
          data: {
            organizationId: user.organizationId,
            candidateId: existing.id,
            fromStatus: existing.status,
            toStatus: nextStatus,
            changedById: user.id,
            remarks: parsed.data.remarks || `Stage: ${nextLifecycleStage}`,
          },
        });
      }

      // Sync DOJ & eligibility on linked InternalReferral if present
      if (existing.internalReferral && nextJoinedDate !== existing.internalReferral.doj) {
        const effDays =
          existing.internalReferral.eligibilityDaysSnapshot ??
          refConfig?.eligibilityDaysAfterDoj ??
          30;
        const evalRes = evaluateInternalReferral({
          doj: nextJoinedDate,
          eligibilityDays: effDays,
          reminderLeadDays: refConfig?.reminderLeadDays ?? 3,
          currentPaymentStatus: existing.internalReferral.paymentStatus,
        });
        await tx.internalReferral.update({
          where: { id: existing.internalReferral.id },
          data: {
            doj: nextJoinedDate,
            eligibleDate: evalRes.eligibleDate,
            reminderDate: evalRes.reminderDate,
            paymentStatus:
              existing.internalReferral.paymentStatus === "PAID"
                ? "PAID"
                : evalRes.computedStatus,
          },
        });
      }

      if (existing.interviews[0]) {
        const ivUpdate: Record<string, unknown> = {};
        if (nextClientId !== existing.clientId) ivUpdate.clientId = nextClientId;
        if (nextJobId !== existing.jobRequirementId) ivUpdate.jobRequirementId = nextJobId;
        if (parsed.data.workLocation !== undefined) ivUpdate.location = parsed.data.workLocation;
        if (parsed.data.interviewMode) ivUpdate.mode = parsed.data.interviewMode;
        if (parsed.data.interviewStatus) {
          ivUpdate.status = parsed.data.interviewStatus;
        } else if (
          ["INTERVIEWED", "SECOND_ROUND_INTERVIEW", "SELECTED", "JOINED", "BILLED"].includes(
            nextStatus
          ) ||
          ["INTERVIEWED", "SELECTED", "JOINED", "BILLED"].includes(nextLifecycleStage)
        ) {
          ivUpdate.status = "ATTENDED";
        } else if (nextStatus === "POSTPONED") {
          ivUpdate.status = "RESCHEDULED";
        }
        if (parsed.data.interviewResult) {
          ivUpdate.result = parsed.data.interviewResult;
        } else if (
          ["SELECTED", "JOINED", "BILLED"].includes(nextStatus) ||
          ["SELECTED", "JOINED", "BILLED"].includes(nextLifecycleStage)
        ) {
          ivUpdate.result = "SELECTED";
        }
        if (parsed.data.remarks !== undefined) ivUpdate.remarks = parsed.data.remarks;
        if (parsed.data.interviewDate) {
          const dt = new Date(`${parsed.data.interviewDate}T11:00:00`);
          if (!Number.isNaN(dt.getTime())) ivUpdate.interviewAt = dt;
        }
        if (Object.keys(ivUpdate).length > 0) {
          await tx.interview.update({
            where: { id: existing.interviews[0].id },
            data: ivUpdate,
          });
        }
      }

      if (savedCv) {
        if (existing.attachments.length > 0) {
          await tx.candidateAttachment.deleteMany({
            where: { candidateId: existing.id, organizationId: user.organizationId },
          });
        }
        await tx.candidateAttachment.create({
          data: {
            organizationId: user.organizationId,
            candidateId: existing.id,
            storedFileName: savedCv.storedFileName,
            originalName: savedCv.originalName,
            mimeType: savedCv.mimeType,
            sizeBytes: savedCv.sizeBytes,
            uploadedById: user.id,
          },
        });
      }

      return tx.candidate.findUnique({
        where: { id: existing.id },
        include: {
          client: { select: { id: true, name: true } },
          jobRequirement: { select: { id: true, jobCode: true, title: true } },
          vendor: { select: { id: true, name: true, invoiceableDays: true } },
          attachments: {
            orderBy: { createdAt: "desc" },
            include: { uploadedBy: { select: { fullName: true } } },
          },
          interviews: { orderBy: { interviewAt: "desc" }, take: 1 },
          internalReferral: true,
        },
      });
    });

    if (savedCv) {
      for (const old of existing.attachments) {
        await deleteCvFile(user.organizationId, old.storedFileName);
      }
    }

    const invoiceability = updated
      ? evaluateVendorInvoiceability({
          sourceType: updated.sourceType,
          vendorInvoiceableDaysSnapshot: updated.vendorInvoiceableDaysSnapshot,
          vendorCurrentInvoiceableDays: updated.vendor?.invoiceableDays,
          joinedDate: updated.joinedDate,
          status: updated.status,
          billedAt: updated.billedAt,
          invoiceRef: updated.invoiceRef,
        })
      : null;

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: statusChanged ? "UPDATE_CANDIDATE_STATUS" : "UPDATE_CANDIDATE",
      entityType: "Candidate",
      entityId: existing.id,
      changes: {
        fromStatus: existing.status,
        toStatus: nextStatus,
        lifecycleStage: nextLifecycleStage,
        joinedDate: nextJoinedDate,
        updatedCv: Boolean(savedCv),
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ candidate: updated, invoiceability });
  } catch (err) {
    console.error("Update candidate error:", err);
    return NextResponse.json({ error: "Failed to update candidate." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const existing = await prisma.candidate.findFirst({
    where: { id, organizationId: user.organizationId },
    include: { attachments: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Candidate not found." }, { status: 404 });
  }
  if (user.role === "RECRUITER" && existing.recruiterId !== user.recruiterId) {
    return NextResponse.json({ error: "You can only delete your own candidates." }, { status: 403 });
  }

  for (const att of existing.attachments) {
    await deleteCvFile(user.organizationId, att.storedFileName);
  }
  await prisma.candidate.delete({ where: { id: existing.id } });

  await logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    action: "DELETE_CANDIDATE",
    entityType: "Candidate",
    entityId: existing.id,
    changes: { candidateCode: existing.candidateCode, fullName: existing.fullName },
    ipAddress: request.headers.get("x-forwarded-for"),
  });

  return NextResponse.json({ ok: true });
}
