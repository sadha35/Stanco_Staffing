import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";

const putSchema = z.object({
  recruiterIds: z.array(z.string()).optional(),
  vendorIds: z.array(z.string()).optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id: jobRequirementId } = await context.params;

  const [recruiters, vendors] = await Promise.all([
    prisma.jobRecruiterAssignment.findMany({
      where: { organizationId: user.organizationId, jobRequirementId, isActive: true },
      include: {
        teamMember: {
          select: { id: true, employeeCode: true, user: { select: { fullName: true } } },
        },
      },
    }),
    prisma.jobVendorAssignment.findMany({
      where: { organizationId: user.organizationId, jobRequirementId, isActive: true },
      include: {
        vendor: { select: { id: true, name: true, city: true, approvalStatus: true, status: true } },
      },
    }),
  ]);

  return NextResponse.json({ recruiters, vendors });
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id: jobRequirementId } = await context.params;

  const body = await request.json().catch(() => null);
  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid job assignment payload." }, { status: 400 });
  }

  const job = await prisma.jobRequirement.findFirst({
    where: { id: jobRequirementId, organizationId: user.organizationId },
  });
  if (!job) {
    return NextResponse.json({ error: "Job requirement not found." }, { status: 404 });
  }

  const recruiterIds = parsed.data.recruiterIds
    ? Array.from(new Set(parsed.data.recruiterIds.filter(Boolean)))
    : undefined;
  const vendorIds = parsed.data.vendorIds
    ? Array.from(new Set(parsed.data.vendorIds.filter(Boolean)))
    : undefined;

  if (vendorIds && vendorIds.length > 0) {
    const approvedVendors = await prisma.vendor.findMany({
      where: {
        organizationId: user.organizationId,
        id: { in: vendorIds },
        approvalStatus: "APPROVED",
        status: "ACTIVE",
      },
      select: { id: true },
    });
    if (approvedVendors.length !== vendorIds.length) {
      return NextResponse.json(
        { error: "Only active, approved vendors can be allocated to a job requirement." },
        { status: 400 }
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    if (recruiterIds !== undefined) {
      await tx.jobRecruiterAssignment.updateMany({
        where: { organizationId: user.organizationId, jobRequirementId },
        data: { isActive: false },
      });
      for (const teamMemberId of recruiterIds) {
        await tx.jobRecruiterAssignment.upsert({
          where: { jobRequirementId_teamMemberId: { jobRequirementId, teamMemberId } },
          create: {
            organizationId: user.organizationId,
            jobRequirementId,
            teamMemberId,
            assignedById: user.id,
            isActive: true,
          },
          update: { isActive: true, assignedById: user.id },
        });
      }
    }

    if (vendorIds !== undefined) {
      await tx.jobVendorAssignment.updateMany({
        where: { organizationId: user.organizationId, jobRequirementId },
        data: { isActive: false },
      });
      for (const vendorId of vendorIds) {
        await tx.jobVendorAssignment.upsert({
          where: { jobRequirementId_vendorId: { jobRequirementId, vendorId } },
          create: {
            organizationId: user.organizationId,
            jobRequirementId,
            vendorId,
            assignedById: user.id,
            isActive: true,
          },
          update: { isActive: true, assignedById: user.id },
        });
      }
    }
  });

  await logAudit({
    organizationId: user.organizationId,
    actorId: user.id,
    action: "UPDATE_JOB_ASSIGNMENTS",
    entityType: "JobRequirement",
    entityId: jobRequirementId,
    changes: { recruiterIds, vendorIds },
  });

  return NextResponse.json({ success: true, recruiterIds, vendorIds });
}
