import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";

export async function GET() {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;

  const notifications = await prisma.notification.findMany({
    where: {
      organizationId: auth.user.organizationId,
      recipientId: auth.user.id,
    },
    orderBy: { createdAt: "desc" },
    take: 12,
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return NextResponse.json({ notifications, unreadCount });
}

export async function POST() {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;

  await prisma.notification.updateMany({
    where: {
      organizationId: auth.user.organizationId,
      recipientId: auth.user.id,
      isRead: false,
    },
    data: { isRead: true },
  });

  return NextResponse.json({ ok: true });
}
