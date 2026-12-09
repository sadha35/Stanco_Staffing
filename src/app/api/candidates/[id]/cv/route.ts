import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { deleteCvFile, saveCvFile, validateCvFile } from "@/lib/storage";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const candidate = await prisma.candidate.findFirst({
    where: { id, organizationId: user.organizationId },
    include: { attachments: true },
  });
  if (!candidate) {
    return NextResponse.json({ error: "Candidate not found." }, { status: 404 });
  }
  if (user.role === "RECRUITER" && candidate.recruiterId !== user.recruiterId) {
    return NextResponse.json(
      { error: "You can only upload CVs for your own sourced candidates." },
      { status: 403 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("cv");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Please select a CV file to upload." }, { status: 400 });
    }

    const check = validateCvFile(file);
    if (!check.valid) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const saved = await saveCvFile(user.organizationId, file);

    // Replace previous CV attachments cleanly so each candidate has an up-to-date primary CV
    for (const old of candidate.attachments) {
      await deleteCvFile(user.organizationId, old.storedFileName);
    }
    if (candidate.attachments.length > 0) {
      await prisma.candidateAttachment.deleteMany({
        where: { candidateId: candidate.id, organizationId: user.organizationId },
      });
    }

    const attachment = await prisma.candidateAttachment.create({
      data: {
        organizationId: user.organizationId,
        candidateId: candidate.id,
        storedFileName: saved.storedFileName,
        originalName: saved.originalName,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        uploadedById: user.id,
      },
      include: { uploadedBy: { select: { fullName: true } } },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "UPLOAD_CANDIDATE_CV",
      entityType: "CandidateAttachment",
      entityId: attachment.id,
      changes: {
        candidateCode: candidate.candidateCode,
        originalName: attachment.originalName,
        sizeBytes: attachment.sizeBytes,
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ attachment }, { status: 201 });
  } catch (err) {
    console.error("Upload CV error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload CV." },
      { status: 500 }
    );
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

  const candidate = await prisma.candidate.findFirst({
    where: { id, organizationId: user.organizationId },
    include: { attachments: true },
  });
  if (!candidate) {
    return NextResponse.json({ error: "Candidate not found." }, { status: 404 });
  }
  if (user.role === "RECRUITER" && candidate.recruiterId !== user.recruiterId) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }

  for (const att of candidate.attachments) {
    await deleteCvFile(user.organizationId, att.storedFileName);
  }
  await prisma.candidateAttachment.deleteMany({
    where: { candidateId: candidate.id, organizationId: user.organizationId },
  });

  await logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    action: "DELETE_CANDIDATE_CV",
    entityType: "Candidate",
    entityId: candidate.id,
    ipAddress: request.headers.get("x-forwarded-for"),
  });

  return NextResponse.json({ ok: true });
}
