import React from "react";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { UsersManagementClient } from "@/components/users-management-client";

export default async function UserManagementPage() {
  const user = await requirePageUser(["SUPER_ADMIN"]);

  const [allUsers, managers, teams, employees] = await Promise.all([
    prisma.user.findMany({
      where: { organizationId: user.organizationId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
      },
      orderBy: { fullName: "asc" },
    }),
    prisma.manager.findMany({
      where: { organizationId: user.organizationId },
      include: { user: { select: { fullName: true } } },
      orderBy: { employeeCode: "asc" },
    }),
    prisma.team.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
    prisma.teamMember.findMany({
      where: { organizationId: user.organizationId },
      include: { user: { select: { id: true, fullName: true, email: true } } },
      orderBy: { employeeCode: "asc" },
    }),
  ]);

  return (
    <UsersManagementClient
      currentUserId={user.id}
      users={allUsers}
      managers={managers.map((m) => ({
        id: m.id,
        name: m.user.fullName,
        employeeCode: m.employeeCode,
      }))}
      teams={teams.map((t) => ({ id: t.id, name: t.name }))}
      employees={employees.map((e) => ({
        id: e.id,
        userId: e.user.id,
        fullName: e.user.fullName,
        email: e.user.email,
        employeeCode: e.employeeCode,
        managerId: e.managerId,
        teamId: e.teamId || "",
      }))}
    />
  );
}
