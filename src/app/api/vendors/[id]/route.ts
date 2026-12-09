import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { vendorPatchSchema } from "@/lib/validators";
import { saveProtectedMediaFile } from "@/lib/storage";

const ALLOWED_VENDOR_EXTS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".xlsx",
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const existing = await prisma.vendor.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Vendor not found." }, { status: 404 });
  }

  // Recruiters can only edit their own DRAFT or REJECTED vendor submissions
  if (user.role === "RECRUITER") {
    if (existing.submittedById !== user.id) {
      return NextResponse.json(
        { error: "You can only edit vendors you submitted." },
        { status: 403 }
      );
    }
    if (!["DRAFT", "REJECTED"].includes(existing.approvalStatus)) {
      return NextResponse.json(
        { error: "Submitted or approved vendors can only be modified by a Manager." },
        { status: 403 }
      );
    }
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    let body: Record<string, unknown> = {};
    let attachmentFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const fd = await request.formData();
      const rawDays = String(fd.get("invoiceableDays") || "").trim();
      body = {
        name: String(fd.get("name") || ""),
        contactPerson: String(fd.get("contactPerson") || ""),
        phone: String(fd.get("phone") || ""),
        email: String(fd.get("email") || ""),
        city: String(fd.get("city") || ""),
        address: String(fd.get("address") || ""),
        commercialTerms: String(fd.get("commercialTerms") || ""),
        invoiceableDays: rawDays === "" ? null : Number(rawDays),
        status: String(fd.get("status") || existing.status),
        submitForApproval: String(fd.get("submitForApproval") || "false") === "true",
      };
      const f = fd.get("attachment");
      if (f instanceof File && f.size > 0) attachmentFile = f;
    } else {
      body = await request.json();
    }

    const parsed = vendorPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid vendor update." },
        { status: 400 }
      );
    }

    const { submitForApproval, ...patchFields } = parsed.data;
    const savedAttachment = attachmentFile
      ? await saveProtectedMediaFile(
          user.organizationId,
          "vendors",
          attachmentFile,
          ALLOWED_VENDOR_EXTS
        )
      : null;

    if (patchFields.name && patchFields.name.trim().toLowerCase() !== existing.name.toLowerCase()) {
      const others = await prisma.vendor.findMany({
        where: { organizationId: user.organizationId, NOT: { id: existing.id } },
        select: { name: true },
      });
      if (others.some((v) => v.name.trim().toLowerCase() === patchFields.name!.trim().toLowerCase())) {
        return NextResponse.json(
          { error: `Another vendor named '${patchFields.name}' already exists.` },
          { status: 409 }
        );
      }
    }

    const updateData: Record<string, unknown> = {
      ...patchFields,
      ...(savedAttachment
        ? {
            attachmentFileName: savedAttachment.storedFileName,
            attachmentOriginalName: savedAttachment.originalName,
            attachmentMimeType: savedAttachment.mimeType,
            attachmentSizeBytes: savedAttachment.sizeBytes,
          }
        : {}),
    };
    if (user.role === "RECRUITER") {
      delete updateData.status; // Recruiters cannot activate unapproved vendors
      if (submitForApproval) {
        updateData.approvalStatus = "SUBMITTED";
        updateData.submittedAt = new Date();
        updateData.rejectionRemarks = "";
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.vendor.update({
        where: { id: existing.id },
        data: updateData,
      });

      if (user.role === "RECRUITER" && submitForApproval) {
        await tx.vendorApprovalHistory.create({
          data: {
            organizationId: user.organizationId,
            vendorId: saved.id,
            action: "SUBMITTED",
            actorId: user.id,
            remarks: "Resubmitted by Recruiter for Manager approval.",
          },
        });
      }

      return saved;
    });

    const commercialTermsChanged =
      patchFields.commercialTerms !== undefined &&
      patchFields.commercialTerms !== existing.commercialTerms;

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: commercialTermsChanged ? "UPDATE_VENDOR_COMMERCIAL_TERMS" : "UPDATE_VENDOR",
      entityType: "Vendor",
      entityId: updated.id,
      changes: {
        ...patchFields,
        ...(commercialTermsChanged
          ? { previousCommercialTerms: existing.commercialTerms.slice(0, 300) }
          : {}),
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ vendor: updated });
  } catch (err) {
    console.error("Update vendor error:", err);
    return NextResponse.json({ error: "Failed to update vendor." }, { status: 500 });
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

  const existing = await prisma.vendor.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Vendor not found." }, { status: 404 });
  }

  await prisma.vendor.delete({ where: { id: existing.id } });

  await logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    action: "DELETE_VENDOR",
    entityType: "Vendor",
    entityId: existing.id,
    changes: { name: existing.name },
    ipAddress: request.headers.get("x-forwarded-for"),
  });

  return NextResponse.json({ ok: true });
}
