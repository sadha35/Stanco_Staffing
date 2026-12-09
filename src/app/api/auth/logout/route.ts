import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser, logAudit } from "@/lib/auth";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (user) {
    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "USER_LOGOUT",
      entityType: "User",
      entityId: user.id,
      ipAddress: request.headers.get("x-forwarded-for"),
    });
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
