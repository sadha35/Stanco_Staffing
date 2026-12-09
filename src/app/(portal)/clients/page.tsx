import { prisma } from "@/lib/prisma";
import { requirePageUser, resolveEffectiveManagerId } from "@/lib/auth";
import { ClientRequirementHubClient } from "@/components/client-requirement-hub-client";

export default async function ClientsPage() {
  const user = await requirePageUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"]);
  const canEdit = user.role === "MANAGER" || user.role === "SUPER_ADMIN" || user.role === "BUSINESS_HEAD";
  const managerId = await resolveEffectiveManagerId(user);

  const clientWhere: Record<string, unknown> = { organizationId: user.organizationId };
  if (user.role === "MANAGER" && managerId) {
    clientWhere.managerId = managerId;
  } else if (user.role === "RECRUITER" && user.recruiterId) {
    const explicit = await prisma.clientTeamMemberAssignment.findMany({
      where: { organizationId: user.organizationId, teamMemberId: user.recruiterId, isActive: true },
      select: { clientId: true },
    });
    clientWhere.id = { in: explicit.length > 0 ? explicit.map((e) => e.clientId) : ["__none__"] };
  }

  const [clients, jobs, recruiters, approvedVendors] = await Promise.all([
    prisma.client.findMany({
      where: clientWhere,
      include: {
        teamAssignments: {
          where: { isActive: true },
          include: {
            teamMember: { select: { id: true, employeeCode: true, user: { select: { fullName: true } } } },
          },
        },
        vendorAssignments: {
          where: { isActive: true },
          include: { vendor: { select: { id: true, name: true } } },
        },
        _count: { select: { jobRequirements: true, candidates: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.jobRequirement.findMany({
      where: {
        organizationId: user.organizationId,
        ...(user.role === "MANAGER" && managerId ? { client: { managerId } } : {}),
      },
      include: {
        client: { select: { id: true, name: true } },
        recruiterAssignments: {
          where: { isActive: true },
          include: {
            teamMember: { select: { id: true, employeeCode: true, user: { select: { fullName: true } } } },
          },
        },
        vendorAssignments: {
          where: { isActive: true },
          include: { vendor: { select: { id: true, name: true } } },
        },
        _count: { select: { candidates: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.teamMember.findMany({
      where: {
        organizationId: user.organizationId,
        isActive: true,
        ...(user.role === "MANAGER" && managerId ? { managerId } : {}),
      },
      select: { id: true, employeeCode: true, user: { select: { fullName: true } } },
      orderBy: { user: { fullName: "asc" } },
    }),
    prisma.vendor.findMany({
      where: {
        organizationId: user.organizationId,
        status: "ACTIVE",
        approvalStatus: "APPROVED",
      },
      select: { id: true, name: true, city: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <ClientRequirementHubClient
      userRole={user.role}
      canEdit={canEdit}
      clients={clients.map((c) => ({
        id: c.id,
        name: c.name,
        industry: c.industry,
        location: c.location,
        status: c.status,
        contactPerson: c.contactPerson,
        email: c.email,
        phone: c.phone,
        requirementsCount: c._count.jobRequirements,
        candidatesCount: c._count.candidates,
        recruiters: c.teamAssignments.map((a) => ({
          id: a.teamMember.id,
          name: a.teamMember.user.fullName,
          employeeCode: a.teamMember.employeeCode,
        })),
        vendors: c.vendorAssignments.map((v) => ({
          id: v.vendor.id,
          name: v.vendor.name,
        })),
      }))}
      jobs={jobs.map((j) => ({
        id: j.id,
        clientId: j.client.id,
        clientName: j.client.name,
        jobCode: j.jobCode,
        title: j.title,
        department: j.department,
        location: j.location,
        openings: j.openings,
        salary: j.salary,
        employeeBenefits: j.employeeBenefits,
        qualification: j.qualification,
        experience: j.experience,
        deadline: j.deadline || "",
        priority: j.priority,
        status: j.status,
        jdAttachmentOriginalName: j.jdAttachmentOriginalName,
        candidatesCount: j._count.candidates,
        recruiters: j.recruiterAssignments.map((a) => ({
          id: a.teamMember.id,
          name: a.teamMember.user.fullName,
        })),
        vendors: j.vendorAssignments.map((v) => ({
          id: v.vendor.id,
          name: v.vendor.name,
        })),
      }))}
      allRecruiters={recruiters.map((r) => ({
        id: r.id,
        name: r.user.fullName,
        employeeCode: r.employeeCode,
      }))}
      approvedVendors={approvedVendors}
    />
  );
}
