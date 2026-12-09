import React from "react";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { autoFinalizeExpiredDraftReports } from "@/lib/auto-finalize-reports";
import { DailyReportsClient } from "@/components/daily-reports-client";

export default async function DailyReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await requirePageUser(["MANAGER", "BUSINESS_HEAD", "SUPER_ADMIN"]);
  await autoFinalizeExpiredDraftReports(user.organizationId);
  const sp = await searchParams;
  const statusFilter = (sp.status || "").toUpperCase();

  const where: Record<string, unknown> = {
    organizationId: user.organizationId,
    NOT: { status: "DRAFT" },
  };
  if (user.role === "MANAGER" && user.managerId) {
    where.managerId = user.managerId;
  }

  const reports = await prisma.dailyReport.findMany({
    where,
    include: {
      recruiter: { include: { user: { select: { id: true, fullName: true } } } },
      manager: { include: { user: { select: { fullName: true } } } },
      reviewedBy: { select: { fullName: true } },
    },
    orderBy: [{ reportDate: "desc" }, { createdAt: "desc" }],
  });

  // Load candidate & CV attachments + Bulk Upload Excel copies for those recruiters
  const recruiterIds = Array.from(new Set(reports.map((r) => r.recruiterId)));
  const recruiterUserIds = Array.from(new Set(reports.map((r) => r.recruiter.user.id)));
  const [candidates, importBatches] = await Promise.all([
    recruiterIds.length > 0
      ? prisma.candidate.findMany({
          where: {
            organizationId: user.organizationId,
            recruiterId: { in: recruiterIds },
          },
          include: {
            client: { select: { name: true } },
            vendor: { select: { name: true } },
            attachments: {
              orderBy: { createdAt: "desc" },
              include: { uploadedBy: { select: { fullName: true } } },
            },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    recruiterUserIds.length > 0
      ? prisma.importBatch.findMany({
          where: {
            organizationId: user.organizationId,
            importType: "SOURCED_CANDIDATES",
            uploadedById: { in: recruiterUserIds },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : Promise.resolve([]),
  ]);

  const batchesByUserDate = new Map<
    string,
    Array<{
      id: string;
      fileName: string;
      hasStoredFile: boolean;
      totalRows: number;
      importedCount: number;
      createdAt: string;
    }>
  >();
  for (const b of importBatches) {
    if (!b.uploadedById) continue;
    const d = b.createdAt;
    const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const key = `${b.uploadedById}:${dateKey}`;
    if (!batchesByUserDate.has(key)) batchesByUserDate.set(key, []);
    batchesByUserDate.get(key)!.push({
      id: b.id,
      fileName: b.fileName,
      hasStoredFile: Boolean(b.storedFileName),
      totalRows: b.totalRows,
      importedCount: b.importedCount,
      createdAt: b.createdAt.toISOString(),
    });
  }

  const candByRecruiterDate = new Map<
    string,
    Array<{
      id: string;
      candidateCode: string;
      fullName: string;
      clientName: string;
      sourceType: string;
      vendorName: string | null;
      status: string;
      attachment: {
        id: string;
        originalName: string;
        mimeType: string;
        sizeBytes: number;
        uploadedByName: string;
        createdAt: string;
      } | null;
    }>
  >();

  for (const c of candidates) {
    const key = `${c.recruiterId}:${c.sourcingDate}`;
    if (!candByRecruiterDate.has(key)) candByRecruiterDate.set(key, []);
    candByRecruiterDate.get(key)!.push({
      id: c.id,
      candidateCode: c.candidateCode,
      fullName: c.fullName,
      clientName: c.client.name,
      sourceType: c.sourceType,
      vendorName: c.vendor?.name || null,
      status: c.status,
      attachment: c.attachments[0]
        ? {
            id: c.attachments[0].id,
            originalName: c.attachments[0].originalName,
            mimeType: c.attachments[0].mimeType,
            sizeBytes: c.attachments[0].sizeBytes,
            uploadedByName: c.attachments[0].uploadedBy?.fullName || "Recruiter",
            createdAt: c.attachments[0].createdAt.toISOString(),
          }
        : null,
    });
  }

  const serializedReports = reports.map((r) => ({
    id: r.id,
    reportDate: r.reportDate,
    recruiterName: r.recruiter.user.fullName,
    managerName: r.manager.user.fullName,
    totalSourced: r.totalSourced,
    directSourced: r.directSourced,
    vendorSourced: r.vendorSourced,
    interviewsScheduled: r.interviewsScheduled,
    selected: r.selected,
    joined: r.joined,
    status: r.status,
    cutoffStatus: r.cutoffStatus || "ON_TIME",
    lateRemarks: r.lateRemarks || "",
    reviewedByName: r.reviewedBy?.fullName || "",
    isLocked: r.isLocked,
    remarks: r.remarks,
    managerRemarks: r.managerRemarks,
    candidates: candByRecruiterDate.get(`${r.recruiterId}:${r.reportDate}`) || [],
    bulkFiles: batchesByUserDate.get(`${r.recruiter.user.id}:${r.reportDate}`) || [],
  }));

  return (
    <DailyReportsClient
      userRole={user.role}
      canVerify={user.role === "MANAGER" || user.role === "SUPER_ADMIN"}
      initialStatusFilter={
        ["PENDING", "APPROVED", "RETURNED"].includes(statusFilter) ? statusFilter : ""
      }
      initialReports={serializedReports}
    />
  );
}
