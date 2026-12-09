import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, logAudit, requireApiUser } from "@/lib/auth";
import { userCreateSchema } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiUser(["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const users = await prisma.user.findMany({
    where: { organizationId: user.organizationId },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
      managerProfile: { select: { id: true, employeeCode: true, department: true } },
      recruiterProfile: { select: { id: true, employeeCode: true, managerId: true, teamId: true } },
    },
    orderBy: { fullName: "asc" },
  });

  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await request.json();
    const parsed = userCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid user details." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) {
      return NextResponse.json(
        { error: `A login with email '${email}' already exists.` },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);

    const created = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          organizationId: user.organizationId,
          email,
          passwordHash,
          fullName: parsed.data.fullName,
          phone: parsed.data.phone,
          role: parsed.data.role,
          isActive: true,
        },
      });

      if (parsed.data.role === "MANAGER") {
        const mgrCount = await tx.manager.count({
          where: { organizationId: user.organizationId },
        });
        await tx.manager.create({
          data: {
            organizationId: user.organizationId,
            userId: newUser.id,
            employeeCode: parsed.data.employeeCode || `MGR-${String(mgrCount + 1).padStart(3, "0")}`,
            department: parsed.data.department || "General Staffing",
          },
        });
      } else if (parsed.data.role === "RECRUITER") {
        let managerId = parsed.data.managerId || "";
        if (!managerId) {
          const defaultMgr = await tx.manager.findFirst({
            where: { organizationId: user.organizationId },
            select: { id: true },
          });
          managerId = defaultMgr?.id || "";
        }
        if (!managerId) {
          throw new Error("Create at least one Manager before adding a Team Member.");
        }

        const recCount = await tx.teamMember.count({
          where: { organizationId: user.organizationId },
        });
        await tx.teamMember.create({
          data: {
            organizationId: user.organizationId,
            userId: newUser.id,
            managerId,
            teamId: parsed.data.teamId || null,
            employeeCode: parsed.data.employeeCode || `REC-${String(recCount + 1).padStart(3, "0")}`,
            isActive: true,
          },
        });
      }

      return newUser;
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "CREATE_USER",
      entityType: "User",
      entityId: created.id,
      changes: { email: created.email, role: created.role },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json(
      {
        user: {
          id: created.id,
          email: created.email,
          fullName: created.fullName,
          role: created.role,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create user error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create login." },
      { status: 500 }
    );
  }
}
