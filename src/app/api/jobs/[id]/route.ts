import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { jobRequirementSchema } from "@/lib/validators";
import { saveProtectedMediaFile } from "@/lib/storage";

const ALLOWED_JD_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".pdf"]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const existing = await prisma.jobRequirement.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Job requirement not found." }, { status: 404 });
  }
  if (user.role === "MANAGER" && existing.assignedManagerId !== user.managerId) {
    return NextResponse.json(
      { error: "You can only edit job requirements assigned to your team." },
      { status: 403 }
    );
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    let rawBody: Record<string, unknown> = {};
    let jdFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const fd = await request.formData();
      rawBody = {
        clientId: String(fd.get("clientId") || ""),
        title: String(fd.get("title") || ""),
        description: String(fd.get("description") || ""),
        location: String(fd.get("location") || ""),
        openings: Number(fd.get("openings") || 1),
        status: String(fd.get("status") || "OPEN"),
      };
      const f = fd.get("jdImage");
      if (f instanceof File && f.size > 0) jdFile = f;
    } else {
      rawBody = await request.json();
    }

    const hasJdAttachment = Boolean(jdFile || existing.jdAttachmentFileName);
    let validated: {
      clientId: string;
      title: string;
      description: string;
      location: string;
      openings: number;
      status: "OPEN" | "ON_HOLD" | "CLOSED";
    };

    if (hasJdAttachment) {
      validated = {
        clientId: String(rawBody.clientId || existing.clientId),
        title: String(rawBody.title || existing.title).trim(),
        description: String(rawBody.description ?? existing.description).trim(),
        location: String(rawBody.location || existing.location).trim(),
        openings: Math.max(1, Number(rawBody.openings) || existing.openings),
        status: (["OPEN", "ON_HOLD", "CLOSED"].includes(String(rawBody.status))
          ? String(rawBody.status)
          : existing.status) as "OPEN" | "ON_HOLD" | "CLOSED",
      };
    } else {
      const parsed = jobRequirementSchema.safeParse(rawBody);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid job requirement payload." },
          { status: 400 }
        );
      }
      validated = parsed.data;
    }

    const savedJd = jdFile
      ? await saveProtectedMediaFile(user.organizationId, "jds", jdFile, ALLOWED_JD_EXTS)
      : null;

    const client = await prisma.client.findFirst({
      where: { id: validated.clientId, organizationId: user.organizationId },
    });
    if (!client) {
      return NextResponse.json({ error: "Selected client not found." }, { status: 404 });
    }

    const updated = await prisma.jobRequirement.update({
      where: { id: existing.id },
      data: {
        clientId: client.id,
        title: validated.title,
        description: validated.description,
        location: validated.location,
        openings: validated.openings,
        status: validated.status,
        ...(savedJd
          ? {
              jdAttachmentFileName: savedJd.storedFileName,
              jdAttachmentOriginalName: savedJd.originalName,
              jdAttachmentMimeType: savedJd.mimeType,
              jdAttachmentSizeBytes: savedJd.sizeBytes,
            }
          : {}),
      },
      include: {
        client: { select: { id: true, name: true } },
        _count: { select: { candidates: true } },
      },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "UPDATE_JOB_REQUIREMENT",
      entityType: "JobRequirement",
      entityId: updated.id,
      changes: {
        jobCode: updated.jobCode,
        title: updated.title,
        openings: updated.openings,
        status: updated.status,
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ job: updated });
  } catch (err) {
    console.error("Update job error:", err);
    return NextResponse.json({ error: "Failed to update job requirement." }, { status: 500 });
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

  const existing = await prisma.jobRequirement.findFirst({
    where: { id, organizationId: user.organizationId },
    include: { _count: { select: { candidates: true, interviews: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Job requirement not found." }, { status: 404 });
  }
  if (user.role === "MANAGER" && existing.assignedManagerId !== user.managerId) {
    return NextResponse.json(
      { error: "You can only delete job requirements assigned to your team." },
      { status: 403 }
    );
  }

  if (existing._count.candidates > 0 || existing._count.interviews > 0) {
    return NextResponse.json(
      {
        error: `Cannot delete ${existing.jobCode} because ${existing._count.candidates} candidate(s) are mapped to it. Change its status to Closed instead.`,
      },
      { status: 409 }
    );
  }

  await prisma.jobRequirement.delete({ where: { id: existing.id } });
  await logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    action: "DELETE_JOB_REQUIREMENT",
    entityType: "JobRequirement",
    entityId: existing.id,
    changes: { jobCode: existing.jobCode, title: existing.title },
    ipAddress: request.headers.get("x-forwarded-for"),
  });

  return NextResponse.json({ ok: true });
}
