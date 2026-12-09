import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { vendorApprovalActionSchema } from "@/lib/validators";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["MANAGER", "BUSINESS_HEAD", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const existing = await prisma.vendor.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Vendor not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    if (body && typeof body.action === "string") {
      body.action = body.action.toLowerCase();
    }
    const parsed = vendorApprovalActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid approval action." },
        { status: 400 }
      );
    }

    const { action, remarks } = parsed.data;
    const nextApprovalStatus =
      action === "approve"
        ? "APPROVED"
        : action === "reject"
          ? "REJECTED"
          : "UNDER_REVIEW";

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.vendor.update({
        where: { id: existing.id },
        data: {
          approvalStatus: nextApprovalStatus,
          status: action === "approve" ? "ACTIVE" : existing.status,
          reviewedById: user.id,
          reviewedAt: new Date(),
          rejectionRemarks: action === "reject" ? remarks : "",
        },
      });

      await tx.vendorApprovalHistory.create({
        data: {
          organizationId: user.organizationId,
          vendorId: saved.id,
          action: nextApprovalStatus,
          actorId: user.id,
          remarks:
            remarks ||
            (action === "approve"
              ? "Approved by Manager for operational use."
              : "Moved to Under Review."),
        },
      });

      // Automatically sync approved vendor into centralized Vendor Directory
      if (action === "approve") {
        const dirExists = await tx.directoryEntry.findFirst({
          where: {
            organizationId: user.organizationId,
            recordType: "VENDOR",
            name: saved.name,
          },
        });
        if (dirExists) {
          await tx.directoryEntry.update({
            where: { id: dirExists.id },
            data: {
              city: saved.city || dirExists.city,
              address: saved.address || dirExists.address,
              contactPerson: saved.contactPerson || dirExists.contactPerson,
              primaryPhone: saved.phone || dirExists.primaryPhone,
              email: saved.email || dirExists.email,
              isActive: true,
              updatedById: user.id,
            },
          });
        } else {
          await tx.directoryEntry.create({
            data: {
              organizationId: user.organizationId,
              recordType: "VENDOR",
              name: saved.name,
              city: saved.city || "General",
              address: saved.address,
              contactPerson: saved.contactPerson,
              primaryPhone: saved.phone,
              email: saved.email,
              notes: saved.commercialTerms
                ? `Commercial Terms: ${saved.commercialTerms.slice(0, 400)}`
                : "",
              isActive: true,
              createdById: user.id,
              updatedById: user.id,
            },
          });
        }
      }

      if (existing.submittedById && existing.submittedById !== user.id) {
        await tx.notification.create({
          data: {
            organizationId: user.organizationId,
            recipientId: existing.submittedById,
            title:
              action === "approve"
                ? `Vendor Approved: ${saved.name}`
                : action === "reject"
                  ? `Vendor Rejected: ${saved.name}`
                  : `Vendor Under Review: ${saved.name}`,
            message:
              action === "approve"
                ? `${user.fullName} approved vendor "${saved.name}". It is now active in the Vendor Directory.`
                : action === "reject"
                  ? `${user.fullName} rejected vendor "${saved.name}". Remarks: ${remarks}`
                  : `${user.fullName} is reviewing vendor "${saved.name}".`,
            category: "VERIFICATION",
            linkUrl: "/vendors",
          },
        });
      }

      return saved;
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: `VENDOR_${nextApprovalStatus}`,
      entityType: "Vendor",
      entityId: updated.id,
      changes: {
        name: updated.name,
        fromApprovalStatus: existing.approvalStatus,
        toApprovalStatus: nextApprovalStatus,
        remarks,
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ vendor: updated });
  } catch (err) {
    console.error("Vendor approval error:", err);
    return NextResponse.json({ error: "Failed to process vendor approval." }, { status: 500 });
  }
}
