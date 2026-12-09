import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { vendorSchema } from "@/lib/validators";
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

export async function GET(request: Request) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN", "BUSINESS_HEAD", "RECRUITER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const url = new URL(request.url);
  const approvedOnly = url.searchParams.get("approvedOnly") === "1";

  const where: Record<string, unknown> = { organizationId: user.organizationId };
  if (approvedOnly) {
    where.approvalStatus = "APPROVED";
    where.status = "ACTIVE";
  }

  const vendors = await prisma.vendor.findMany({
    where,
    include: {
      candidates: { select: { status: true } },
      submittedBy: { select: { id: true, fullName: true, role: true } },
      reviewedBy: { select: { id: true, fullName: true } },
      approvalHistory: {
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { actor: { select: { fullName: true } } },
      },
    },
    orderBy: [{ createdAt: "desc" }, { name: "asc" }],
  });

  const formatted = vendors.map((v) => ({
    id: v.id,
    name: v.name,
    contactPerson: v.contactPerson,
    phone: v.phone,
    email: v.email,
    city: v.city,
    address: v.address,
    commercialTerms: v.commercialTerms,
    attachmentOriginalName: v.attachmentOriginalName || null,
    attachmentMimeType: v.attachmentMimeType || null,
    invoiceableDays: v.invoiceableDays,
    status: v.status,
    approvalStatus: v.approvalStatus,
    submittedById: v.submittedById,
    submittedByName: v.submittedBy?.fullName || "System",
    reviewedByName: v.reviewedBy?.fullName || null,
    submittedAt: v.submittedAt ? v.submittedAt.toISOString() : null,
    reviewedAt: v.reviewedAt ? v.reviewedAt.toISOString() : null,
    rejectionRemarks: v.rejectionRemarks,
    approvalHistory: v.approvalHistory.map((h) => ({
      id: h.id,
      action: h.action,
      actorName: h.actor?.fullName || "System",
      remarks: h.remarks,
      createdAt: h.createdAt.toISOString(),
    })),
    totalSourced: v.candidates.length,
    selectedCount: v.candidates.filter((c) =>
      ["TO_BE_JOINED", "SELECTED", "OFFERED", "JOINED", "BILLED"].includes(c.status)
    ).length,
    joinedCount: v.candidates.filter((c) => ["JOINED", "BILLED"].includes(c.status)).length,
  }));

  return NextResponse.json({ vendors: formatted });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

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
        status: String(fd.get("status") || "ACTIVE"),
        submitForApproval: String(fd.get("submitForApproval") || "true") === "true",
      };
      const f = fd.get("attachment");
      if (f instanceof File && f.size > 0) attachmentFile = f;
    } else {
      body = await request.json();
    }

    const parsed = vendorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid vendor payload." },
        { status: 400 }
      );
    }

    const { submitForApproval, ...vendorData } = parsed.data;
    const savedAttachment = attachmentFile
      ? await saveProtectedMediaFile(
          user.organizationId,
          "vendors",
          attachmentFile,
          ALLOWED_VENDOR_EXTS
        )
      : null;

    // Case-insensitive duplicate check
    const existingVendors = await prisma.vendor.findMany({
      where: { organizationId: user.organizationId },
      select: { id: true, name: true },
    });
    const duplicate = existingVendors.find(
      (v) => v.name.trim().toLowerCase() === vendorData.name.trim().toLowerCase()
    );
    if (duplicate) {
      return NextResponse.json(
        { error: `Vendor '${vendorData.name}' already exists in Vendor Onboarding.` },
        { status: 409 }
      );
    }

    const isRecruiter = user.role === "RECRUITER";
    const approvalStatus = isRecruiter
      ? submitForApproval
        ? "SUBMITTED"
        : "DRAFT"
      : "APPROVED";

    const vendor = await prisma.$transaction(async (tx) => {
      const created = await tx.vendor.create({
        data: {
          organizationId: user.organizationId,
          ...vendorData,
          ...(savedAttachment
            ? {
                attachmentFileName: savedAttachment.storedFileName,
                attachmentOriginalName: savedAttachment.originalName,
                attachmentMimeType: savedAttachment.mimeType,
                attachmentSizeBytes: savedAttachment.sizeBytes,
              }
            : {}),
          status: isRecruiter ? "INACTIVE" : vendorData.status,
          approvalStatus,
          submittedById: user.id,
          submittedAt: approvalStatus === "SUBMITTED" || !isRecruiter ? new Date() : null,
          reviewedById: !isRecruiter ? user.id : null,
          reviewedAt: !isRecruiter ? new Date() : null,
        },
      });

      await tx.vendorApprovalHistory.create({
        data: {
          organizationId: user.organizationId,
          vendorId: created.id,
          action: approvalStatus,
          actorId: user.id,
          remarks: isRecruiter
            ? approvalStatus === "SUBMITTED"
              ? "Submitted by Recruiter for Manager approval."
              : "Saved as Draft by Recruiter."
            : "Directly onboarded and approved by Manager/Admin.",
        },
      });

      // Auto-sync approved vendors into centralized Vendor Directory
      if (approvalStatus === "APPROVED") {
        const existingDir = await tx.directoryEntry.findFirst({
          where: {
            organizationId: user.organizationId,
            recordType: "VENDOR",
            name: created.name,
          },
        });
        if (!existingDir) {
          await tx.directoryEntry.create({
            data: {
              organizationId: user.organizationId,
              recordType: "VENDOR",
              name: created.name,
              city: created.city || "General",
              address: created.address,
              contactPerson: created.contactPerson,
              primaryPhone: created.phone,
              email: created.email,
              notes: created.commercialTerms
                ? `Commercial Terms: ${created.commercialTerms.slice(0, 400)}`
                : "",
              isActive: created.status === "ACTIVE",
              createdById: user.id,
              updatedById: user.id,
            },
          });
        }
      }

      // Notify reporting Manager when Recruiter submits vendor for approval
      if (isRecruiter && approvalStatus === "SUBMITTED" && user.recruiterManagerId) {
        const mgr = await tx.manager.findUnique({
          where: { id: user.recruiterManagerId },
          select: { userId: true },
        });
        if (mgr) {
          await tx.notification.create({
            data: {
              organizationId: user.organizationId,
              recipientId: mgr.userId,
              title: "New Vendor Pending Approval",
              message: `${user.fullName} submitted vendor "${created.name}" for your review and approval.`,
              category: "VERIFICATION",
              linkUrl: "/vendors",
            },
          });
        }
      }

      return created;
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: isRecruiter ? "SUBMIT_VENDOR_ONBOARDING" : "ONBOARD_VENDOR",
      entityType: "Vendor",
      entityId: vendor.id,
      changes: {
        name: vendor.name,
        approvalStatus,
        hasCommercialTerms: Boolean(vendor.commercialTerms),
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ vendor }, { status: 201 });
  } catch (err) {
    console.error("Create vendor error:", err);
    return NextResponse.json({ error: "Failed to onboard vendor." }, { status: 500 });
  }
}
