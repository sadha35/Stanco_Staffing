import { NextResponse } from "next/server";
import path from "path";
import crypto from "crypto";
import { mkdir, writeFile } from "fs/promises";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser, resolveEffectiveManagerId } from "@/lib/auth";
import { clientSchema } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const where: Record<string, unknown> = { organizationId: user.organizationId };
  if (user.role === "MANAGER" && user.managerId) {
    where.managerId = user.managerId;
  } else if (user.role === "RECRUITER") {
    if (!user.recruiterId) {
      return NextResponse.json({ clients: [] });
    }
    const assigned = await prisma.clientTeamMemberAssignment.findMany({
      where: {
        organizationId: user.organizationId,
        teamMemberId: user.recruiterId,
        isActive: true,
      },
      select: { clientId: true },
    });
    const assignedIds = assigned.map((a) => a.clientId);
    if (assignedIds.length === 0) {
      return NextResponse.json({ clients: [] });
    }
    where.id = { in: assignedIds };
  }

  const clients = await prisma.client.findMany({
    where,
    include: {
      manager: { include: { user: { select: { fullName: true } } } },
      vendor: { select: { id: true, name: true, status: true } },
      teamAssignments: {
        where: { isActive: true },
        include: {
          teamMember: { include: { user: { select: { fullName: true, email: true } } } },
        },
        orderBy: { assignedAt: "asc" },
      },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ clients });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(["MANAGER", "BUSINESS_HEAD", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const contentType = request.headers.get("content-type") || "";
    let rawBody: Record<string, unknown> = {};
    let commercialFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const fd = await request.formData();
      rawBody = {
        name: String(fd.get("name") || ""),
        industry: String(fd.get("industry") || "Manufacturing"),
        location: String(fd.get("location") || ""),
        status: String(fd.get("status") || "ACTIVE"),
        contactPerson: String(fd.get("contactPerson") || ""),
        email: String(fd.get("email") || ""),
        phone: String(fd.get("phone") || ""),
        commercialTerms: String(fd.get("commercialTerms") || ""),
      };
      const maybeFile = fd.get("commercialFile");
      if (maybeFile instanceof File && maybeFile.size > 0) {
        commercialFile = maybeFile;
      }
    } else {
      rawBody = await request.json();
    }

    const parsed = clientSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid client payload." },
        { status: 400 }
      );
    }

    let attachmentMeta: {
      attachmentFileName?: string;
      attachmentOriginalName?: string;
      attachmentMimeType?: string;
      attachmentSizeBytes?: number;
    } = {};

    if (commercialFile) {
      if (commercialFile.size > 10 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Commercials attachment exceeds 10 MB limit." },
          { status: 400 }
        );
      }
      const ext = path.extname(commercialFile.name || "").toLowerCase() || ".pdf";
      const safeFileName = `client_comm_${Date.now()}_${crypto.randomBytes(4).toString("hex")}${ext}`;
      const dir = path.join(process.cwd(), "protected_media", user.organizationId, "clients");
      await mkdir(dir, { recursive: true });
      const buf = Buffer.from(await commercialFile.arrayBuffer());
      await writeFile(path.join(dir, safeFileName), buf);
      attachmentMeta = {
        attachmentFileName: safeFileName,
        attachmentOriginalName: commercialFile.name,
        attachmentMimeType: commercialFile.type || "application/octet-stream",
        attachmentSizeBytes: commercialFile.size,
      };
    }

    const { vendorId, teamMemberIds, ...clientFields } = parsed.data;
    const normalizedVendorId = vendorId && vendorId.trim() ? vendorId.trim() : null;

    if (normalizedVendorId) {
      const validVendor = await prisma.vendor.findFirst({
        where: {
          id: normalizedVendorId,
          organizationId: user.organizationId,
          approvalStatus: "APPROVED",
          status: "ACTIVE",
        },
        select: { id: true },
      });
      if (!validVendor) {
        return NextResponse.json(
          { error: "Selected vendor does not exist, is not approved, or is inactive." },
          { status: 400 }
        );
      }
    }

    const uniqueMemberIds = Array.from(new Set(teamMemberIds || []));
    if (uniqueMemberIds.length > 0) {
      const validRecruiters = await prisma.teamMember.findMany({
        where: {
          id: { in: uniqueMemberIds },
          organizationId: user.organizationId,
          ...(user.role === "MANAGER" && user.managerId ? { managerId: user.managerId } : {}),
        },
        select: { id: true },
      });
      if (validRecruiters.length !== uniqueMemberIds.length) {
        return NextResponse.json(
          { error: "One or more selected recruiters are outside your authorized scope." },
          { status: 403 }
        );
      }
    }

    const managerId = await resolveEffectiveManagerId(user);

    const created = await prisma.$transaction(async (tx) => {
      const client = await tx.client.create({
        data: {
          organizationId: user.organizationId,
          managerId,
          vendorId: normalizedVendorId,
          ...clientFields,
          ...attachmentMeta,
        },
      });

      for (const teamMemberId of uniqueMemberIds) {
        await tx.clientTeamMemberAssignment.create({
          data: {
            organizationId: user.organizationId,
            clientId: client.id,
            teamMemberId,
            assignedById: user.id,
            isActive: true,
          },
        });
      }

      return tx.client.findUniqueOrThrow({
        where: { id: client.id },
        include: {
          vendor: { select: { id: true, name: true, status: true } },
          teamAssignments: {
            where: { isActive: true },
            include: {
              teamMember: { include: { user: { select: { fullName: true, email: true } } } },
            },
            orderBy: { assignedAt: "asc" },
          },
        },
      });
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "CREATE_CLIENT",
      entityType: "Client",
      entityId: created.id,
      changes: {
        name: created.name,
        status: created.status,
        vendorId: normalizedVendorId,
        assignedRecruiterIds: uniqueMemberIds,
      },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ client: created }, { status: 201 });
  } catch (err) {
    console.error("Create client error:", err);
    return NextResponse.json({ error: "Failed to create client." }, { status: 500 });
  }
}
