import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import {
  ACTIVE_LOCKED_STAGES,
  getCandidateHighestLifecycleStage,
  LIFECYCLE_STAGE_LABELS,
} from "@/lib/lifecycle";

export async function GET(request: Request) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "BUSINESS_HEAD", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const url = new URL(request.url);
  const mobile = (url.searchParams.get("mobile") || "").replace(/\s+/g, "").trim();
  const email = (url.searchParams.get("email") || "").trim().toLowerCase();

  if (mobile.length < 7 && !email) {
    return NextResponse.json({
      exists: false,
      found: false,
      isActiveLocked: false,
      match: null,
      matches: [],
    });
  }

  const orConditions: Array<Record<string, unknown>> = [];
  if (mobile.length >= 7) {
    orConditions.push({ mobile });
  }
  if (email && email.includes("@")) {
    orConditions.push({ email });
  }

  const matches = await prisma.candidate.findMany({
    where: {
      organizationId: user.organizationId,
      OR: orConditions,
    },
    include: {
      client: { select: { id: true, name: true } },
      jobRequirement: { select: { id: true, jobCode: true, title: true } },
      recruiter: { include: { user: { select: { fullName: true } } } },
      sourcedByUser: { select: { fullName: true, role: true } },
      interviews: { select: { status: true, result: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  if (matches.length === 0) {
    return NextResponse.json({
      exists: false,
      found: false,
      isActiveLocked: false,
      match: null,
      matches: [],
    });
  }

  const formatted = matches.map((c) => {
    const stage = getCandidateHighestLifecycleStage({
      id: c.id,
      status: c.status,
      lifecycleStage: c.lifecycleStage,
      joinedDate: c.joinedDate,
      billedAt: c.billedAt,
      invoiceRef: c.invoiceRef,
      interviews: c.interviews,
    });
    const isActiveLocked =
      ACTIVE_LOCKED_STAGES.has(stage) &&
      !["REJECTED", "NOT_INTERESTED"].includes(c.status);

    const ownerName = c.sourcedByUser?.fullName || c.recruiter.user.fullName;

    return {
      id: c.id,
      candidateCode: c.candidateCode,
      fullName: c.fullName,
      mobile: c.mobile,
      email: c.email,
      clientId: c.clientId,
      clientName: c.client.name,
      jobCode: c.jobRequirement.jobCode,
      jobTitle: c.jobRequirement.title,
      recruiterName: ownerName,
      ownerName,
      sourcingDate: c.sourcingDate,
      lifecycleStage: stage,
      lifecycleStageLabel: LIFECYCLE_STAGE_LABELS[stage] || stage,
      status: c.status,
      isActiveLocked,
    };
  });

  return NextResponse.json({
    exists: true,
    found: true,
    isActiveLocked: formatted.some((m) => m.isActiveLocked),
    primaryMatch: formatted[0],
    match: formatted[0],
    matches: formatted,
  });
}
