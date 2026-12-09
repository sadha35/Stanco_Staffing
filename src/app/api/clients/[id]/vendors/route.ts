import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";

const putSchema = z.object({
  vendorIds: z.array(z.string()),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id: clientId } = await context.params;

  const assignments = await prisma.clientVendorAssignment.findMany({
    where: {
      organizationId: user.organizationId,
      clientId,
      isActive: true,
    },
    include: {
      vendor: { select: { id: true, name: true, city: true, status: true, approvalStatus: true } },
    },
  });

  return NextResponse.json({ assignments });
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id: clientId } = await context.params;

  const body = await request.json().catch(() => null);
  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid vendor allocation payload." }, { status: 400 });
  }

  const client = await prisma.client.findFirst({
    where: { id: clientId, organizationId: user.organizationId },
  });
  if (!client) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  const uniqueIds = Array.from(new Set(parsed.data.vendorIds.filter(Boolean)));
  if (uniqueIds.length > 0) {
    const approvedVendors = await prisma.vendor.findMany({
      where: {
        organizationId: user.organizationId,
        id: { in: uniqueIds },
        approvalStatus: "APPROVED",
        status: "ACTIVE",
      },
      select: { id: true },
    });
    if (approvedVendors.length !== uniqueIds.length) {
      return NextResponse.json(
        { error: "Only active, Manager-approved vendors can be allocated to a client." },
        { status: 400 }
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.clientVendorAssignment.updateMany({
      where: { organizationId: user.organizationId, clientId },
      data: { isActive: false },
    });
    for (const vendorId of uniqueIds) {
      await tx.clientVendorAssignment.upsert({
        where: { clientId_vendorId: { clientId, vendorId } },
        create: {
          organizationId: user.organizationId,
          clientId,
          vendorId,
          assignedById: user.id,
          isActive: true,
        },
        update: {
          isActive: true,
          assignedById: user.id,
        },
      });
    }
  });

  await logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    action: "UPDATE_CLIENT_VENDORS",
    entityType: "Client",
    entityId: clientId,
    changes: { vendorIds: uniqueIds },
  });

  return NextResponse.json({ success: true, vendorIds: uniqueIds });
}
