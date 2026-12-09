import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";

export async function GET(request: Request) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "BUSINESS_HEAD", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const url = new URL(request.url);
  const code = (url.searchParams.get("code") || "").trim();
  if (!code) {
    return NextResponse.json({ error: "Employee code is required." }, { status: 400 });
  }

  const normalized = code.toUpperCase();

  // 1. Check active TeamMember (Recruiter) records
  const teamMember = await prisma.teamMember.findFirst({
    where: {
      organizationId: user.organizationId,
      employeeCode: normalized,
    },
    include: { user: { select: { fullName: true, email: true, phone: true } } },
  });
  if (teamMember) {
    return NextResponse.json({
      found: true,
      employee: {
        code: teamMember.employeeCode,
        name: teamMember.user.fullName,
        source: "STAFF_RECRUITER",
        contact: teamMember.user.phone || teamMember.user.email,
      },
    });
  }

  // 2. Check Manager records
  const manager = await prisma.manager.findFirst({
    where: {
      organizationId: user.organizationId,
      employeeCode: normalized,
    },
    include: { user: { select: { fullName: true, email: true, phone: true } } },
  });
  if (manager) {
    return NextResponse.json({
      found: true,
      employee: {
        code: manager.employeeCode,
        name: manager.user.fullName,
        source: "STAFF_MANAGER",
        contact: manager.user.phone || manager.user.email,
      },
    });
  }

  // 3. Check previously sourced & joined candidates (CAND-XXXX) who are now employees
  const joinedCandidate = await prisma.candidate.findFirst({
    where: {
      organizationId: user.organizationId,
      candidateCode: normalized,
      status: { in: ["JOINED", "BILLED"] },
    },
    include: { client: { select: { name: true } } },
  });
  if (joinedCandidate) {
    return NextResponse.json({
      found: true,
      employee: {
        code: joinedCandidate.candidateCode,
        name: joinedCandidate.fullName,
        source: "JOINED_ASSOCIATE",
        clientName: joinedCandidate.client.name,
        joinedDate: joinedCandidate.joinedDate,
        contact: joinedCandidate.mobile,
      },
    });
  }

  return NextResponse.json({
    found: false,
    error: `No employee or joined associate found matching code '${normalized}'.`,
  });
}
