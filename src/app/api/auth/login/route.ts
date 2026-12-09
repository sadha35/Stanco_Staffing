import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  checkLoginRateLimit,
  clearFailedLogin,
  createSessionCookie,
  getDefaultRouteForRole,
  logAudit,
  recordFailedLogin,
  type UserRole,
  verifyPassword,
} from "@/lib/auth";
import { loginSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials format." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const ip = request.headers.get("x-forwarded-for") || "local";
    const rateKey = `${email}:${ip}`;

    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed sign-in attempts. Please wait ${Math.ceil(
            (rate.retryAfterSec || 60) / 60
          )} minute(s) and try again.`,
        },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { organization: { select: { isActive: true, name: true } } },
    });

    if (!user || !user.isActive || !user.organization.isActive) {
      recordFailedLogin(rateKey);
      return NextResponse.json(
        { error: "Invalid email address or password." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      recordFailedLogin(rateKey);
      return NextResponse.json(
        { error: "Invalid email address or password." },
        { status: 401 }
      );
    }

    clearFailedLogin(rateKey);
    await createSessionCookie(user.id, user.organizationId);
    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "USER_LOGIN",
      entityType: "User",
      entityId: user.id,
      changes: { email: user.email, role: user.role },
      ipAddress: ip,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        organizationName: user.organization.name,
      },
      redirectTo: getDefaultRouteForRole(user.role as UserRole),
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Unable to sign in right now." }, { status: 500 });
  }
}
