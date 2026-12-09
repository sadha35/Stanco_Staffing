import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

export type UserRole = "SUPER_ADMIN" | "BUSINESS_HEAD" | "MANAGER" | "RECRUITER";

export interface SessionUser {
  id: string;
  organizationId: string;
  organizationName: string;
  email: string;
  fullName: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  managerId: string | null;
  recruiterId: string | null;
  recruiterManagerId: string | null;
}

const SESSION_COOKIE_NAME = "stanco_gsms_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSessionSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.SECRET_KEY ||
    "stanco-gsms-fallback-dev-secret-change-in-prod"
  );
}

interface TokenPayload {
  uid: string;
  org: string;
  exp: number;
}

function signPayload(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as TokenPayload;
    if (!parsed.uid || !parsed.org || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionCookie(userId: string, organizationId: string): Promise<void> {
  const token = signPayload({
    uid: userId,
    org: organizationId,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = verifyToken(token);
  if (!payload) return null;

  const user = await prisma.user.findFirst({
    where: {
      id: payload.uid,
      organizationId: payload.org,
      isActive: true,
    },
    include: {
      organization: { select: { name: true, isActive: true } },
      managerProfile: { select: { id: true } },
      recruiterProfile: { select: { id: true, managerId: true } },
    },
  });

  if (!user || !user.organization.isActive) return null;

  return {
    id: user.id,
    organizationId: user.organizationId,
    organizationName: user.organization.name,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role as UserRole,
    isActive: user.isActive,
    managerId: user.managerProfile?.id ?? null,
    recruiterId: user.recruiterProfile?.id ?? null,
    recruiterManagerId: user.recruiterProfile?.managerId ?? null,
  };
}

export async function requirePageUser(allowedRoles?: UserRole[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    redirect(getDefaultRouteForRole(user.role));
  }
  return user;
}

export async function requireApiUser(
  allowedRoles?: UserRole[]
): Promise<{ user: SessionUser } | { error: NextResponse }> {
  const user = await getSessionUser();
  if (!user) {
    return {
      error: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      error: NextResponse.json({ error: "You do not have permission for this action." }, { status: 403 }),
    };
  }
  return { user };
}

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "/admin";
    case "BUSINESS_HEAD":
      return "/business-head";
    case "MANAGER":
      return "/manager";
    case "RECRUITER":
    default:
      return "/recruiter";
  }
}

export async function resolveEffectiveManagerId(user: SessionUser): Promise<string | null> {
  if (user.role === "MANAGER") return user.managerId;
  if (user.role === "RECRUITER") return user.recruiterManagerId;
  if (user.role === "SUPER_ADMIN" || user.role === "BUSINESS_HEAD") {
    const firstManager = await prisma.manager.findFirst({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    return firstManager?.id ?? null;
  }
  return null;
}

export async function logAudit(params: {
  organizationId: string;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string;
  changes?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        organizationId: params.organizationId,
        actorId: params.actorId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? "",
        changesJson: JSON.stringify(params.changes ?? {}),
        ipAddress: params.ipAddress ?? null,
      },
    });
  } catch (err) {
    console.error("Audit log failed:", err);
  }
}

// Simple in-memory login rate limiter (5 failed attempts / 15 min per email+ip)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    return { allowed: true };
  }
  if (entry.count >= 5) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

export function recordFailedLogin(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

export function clearFailedLogin(key: string): void {
  loginAttempts.delete(key);
}
