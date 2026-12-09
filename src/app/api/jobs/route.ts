import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser, resolveEffectiveManagerId } from "@/lib/auth";
import { jobRequirementSchema } from "@/lib/validators";
import { saveProtectedMediaFile } from "@/lib/storage";

const ALLOWED_JD_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".pdf"]);

export async function GET() {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const where: Record<string, unknown> = { organizationId: user.organizationId };
  if (user.role === "MANAGER" && user.managerId) {
    where.assignedManagerId = user.managerId;
  } else if (user.role === "RECRUITER" && user.recruiterManagerId) {
    where.assignedManagerId = user.recruiterManagerId;
  }

  const jobs = await prisma.jobRequirement.findMany({
    where,
    include: {
      client: { select: { id: true, name: true } },
      recruiterAssignments: {
        where: { isActive: true },
        include: { teamMember: { select: { id: true, employeeCode: true, user: { select: { fullName: true } } } } },
      },
      vendorAssignments: {
        where: { isActive: true },
        include: { vendor: { select: { id: true, name: true } } },
      },
      _count: { select: { candidates: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ jobs });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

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
        department: String(fd.get("department") || ""),
        salary: String(fd.get("salary") || ""),
        employeeBenefits: String(fd.get("employeeBenefits") || ""),
        qualification: String(fd.get("qualification") || ""),
        experience: String(fd.get("experience") || ""),
        deadline: String(fd.get("deadline") || ""),
        priority: String(fd.get("priority") || "MEDIUM"),
        recruiterIds: fd.get("recruiterIds") ? JSON.parse(String(fd.get("recruiterIds"))) : [],
        vendorIds: fd.get("vendorIds") ? JSON.parse(String(fd.get("vendorIds"))) : [],
      };
      const f = fd.get("jdImage");
      if (f instanceof File && f.size > 0) jdFile = f;
    } else {
      rawBody = await request.json();
    }

    // If a JD image is attached and text description is short, pad validation cleanly
    const payloadToValidate =
      jdFile && String(rawBody.description || "").trim().length < 5000
        ? {
            ...rawBody,
            description:
              String(rawBody.description || "").trim() ||
              `JD image attached: ${jdFile.name}`,
          }
        : rawBody;

    let validated: {
      clientId: string;
      title: string;
      description: string;
      location: string;
      openings: number;
      status: "OPEN" | "ON_HOLD" | "CLOSED";
    };

    if (jdFile) {
      if (
        !String(payloadToValidate.clientId || "").trim() ||
        String(payloadToValidate.title || "").trim().length < 2 ||
        String(payloadToValidate.location || "").trim().length < 2
      ) {
        return NextResponse.json(
          { error: "Client, Job Title, and Location are required." },
          { status: 400 }
        );
      }
      validated = {
        clientId: String(payloadToValidate.clientId),
        title: String(payloadToValidate.title).trim(),
        description: String(payloadToValidate.description || "").trim(),
        location: String(payloadToValidate.location).trim(),
        openings: Math.max(1, Number(payloadToValidate.openings) || 1),
        status: (["OPEN", "ON_HOLD", "CLOSED"].includes(String(payloadToValidate.status))
          ? String(payloadToValidate.status)
          : "OPEN") as "OPEN" | "ON_HOLD" | "CLOSED",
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
      return NextResponse.json({ error: "Selected client does not exist." }, { status: 404 });
    }

    const managerId = await resolveEffectiveManagerId(user);
    const existingCount = await prisma.jobRequirement.count({
      where: { organizationId: user.organizationId },
    });
    let nextNum = existingCount + 101;
    let jobCode = `JOB-${nextNum}`;
    while (
      await prisma.jobRequirement.findFirst({
        where: { organizationId: user.organizationId, jobCode },
      })
    ) {
      nextNum += 1;
      jobCode = `JOB-${nextNum}`;
    }

    const extraDepartment = String(rawBody.department || "").trim();
    const extraSalary = String(rawBody.salary || "").trim();
    const extraBenefits = String(rawBody.employeeBenefits || "").trim();
    const extraQualification = String(rawBody.qualification || "").trim();
    const extraExperience = String(rawBody.experience || "").trim();
    const extraDeadline = String(rawBody.deadline || "").trim() || null;
    const extraPriority = ["LOW", "MEDIUM", "HIGH", "URGENT"].includes(
      String(rawBody.priority || "").toUpperCase()
    )
      ? String(rawBody.priority).toUpperCase()
      : "MEDIUM";
    const recruiterIds = Array.isArray(rawBody.recruiterIds)
      ? (rawBody.recruiterIds as string[]).filter(Boolean)
      : [];
    const vendorIds = Array.isArray(rawBody.vendorIds)
      ? (rawBody.vendorIds as string[]).filter(Boolean)
      : [];

    const created = await prisma.jobRequirement.create({
      data: {
        organizationId: user.organizationId,
        clientId: client.id,
        jobCode,
        title: validated.title,
        description: validated.description,
        location: validated.location,
        openings: validated.openings,
        department: extraDepartment,
        salary: extraSalary,
        employeeBenefits: extraBenefits,
        qualification: extraQualification,
        experience: extraExperience,
        deadline: extraDeadline,
        priority: extraPriority,
        status: validated.status,
        assignedManagerId: managerId,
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

    if (recruiterIds.length > 0) {
      await prisma.jobRecruiterAssignment.createMany({
        data: recruiterIds.map((teamMemberId) => ({
          organizationId: user.organizationId,
          jobRequirementId: created.id,
          teamMemberId,
          assignedById: user.id,
          isActive: true,
        })),
      });
    }

    if (vendorIds.length > 0) {
      const approvedVendors = await prisma.vendor.findMany({
        where: {
          organizationId: user.organizationId,
          id: { in: vendorIds },
          approvalStatus: "APPROVED",
          status: "ACTIVE",
        },
        select: { id: true },
      });
      if (approvedVendors.length > 0) {
        await prisma.jobVendorAssignment.createMany({
          data: approvedVendors.map((v) => ({
            organizationId: user.organizationId,
            jobRequirementId: created.id,
            vendorId: v.id,
            assignedById: user.id,
            isActive: true,
          })),
        });
      }
    }

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "CREATE_JOB_REQUIREMENT",
      entityType: "JobRequirement",
      entityId: created.id,
      changes: { jobCode: created.jobCode, title: created.title, openings: created.openings },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ job: created }, { status: 201 });
  } catch (err) {
    console.error("Create job error:", err);
    return NextResponse.json({ error: "Failed to create job requirement." }, { status: 500 });
  }
}
