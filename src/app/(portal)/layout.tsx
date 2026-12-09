import React from "react";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageUser();

  const notifications = await prisma.notification.findMany({
    where: {
      organizationId: user.organizationId,
      recipientId: user.id,
    },
    orderBy: { createdAt: "desc" },
    take: 12,
  });

  const serializedNotifications = notifications.map((n) => ({
    id: n.id,
    title: n.title,
    message: n.message,
    linkUrl: n.linkUrl,
    isRead: n.isRead,
    createdAt: n.createdAt.toISOString(),
  }));

  return (
    <AppShell user={user} initialNotifications={serializedNotifications}>
      {children}
    </AppShell>
  );
}
