import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { VendorCollegeManagementClient } from "@/components/vendor-college-management-client";

export default async function VendorsCollegesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await requirePageUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"]);
  const sp = await searchParams;

  const [vendors, colleges, importBatches] = await Promise.all([
    prisma.vendor.findMany({
      where: { organizationId: user.organizationId },
      include: {
        submittedBy: { select: { fullName: true } },
        reviewedBy: { select: { fullName: true } },
        approvalHistory: {
          include: { actor: { select: { fullName: true } } },
          orderBy: { createdAt: "desc" },
        },
        _count: { select: { candidates: true } },
      },
      orderBy: [{ createdAt: "desc" }],
    }),
    prisma.directoryEntry.findMany({
      where: { organizationId: user.organizationId, recordType: "COLLEGE" },
      include: {
        createdBy: { select: { fullName: true } },
        activities: {
          include: { actor: { select: { fullName: true } } },
          orderBy: { createdAt: "desc" },
          take: 15,
        },
      },
      orderBy: [{ city: "asc" }, { name: "asc" }],
    }),
    prisma.importBatch.findMany({
      where: { organizationId: user.organizationId, importType: "DIRECTORY" },
      include: { uploadedBy: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return (
    <VendorCollegeManagementClient
      userRole={user.role}
      initialTab={sp.tab || "vendors"}
      vendors={vendors.map((v) => ({
        id: v.id,
        name: v.name,
        contactPerson: v.contactPerson,
        phone: v.phone,
        email: v.email,
        city: v.city,
        address: v.address,
        commercialTerms: v.commercialTerms,
        invoiceableDays: v.invoiceableDays,
        status: v.status,
        approvalStatus: v.approvalStatus,
        rejectionRemarks: v.rejectionRemarks,
        attachmentOriginalName: v.attachmentOriginalName,
        submittedBy: v.submittedBy?.fullName || "",
        reviewedBy: v.reviewedBy?.fullName || "",
        candidatesCount: v._count.candidates,
        createdAt: v.createdAt.toISOString(),
        approvalHistory: v.approvalHistory.map((h) => ({
          id: h.id,
          action: h.action,
          actorName: h.actor?.fullName || "System",
          remarks: h.remarks,
          createdAt: h.createdAt.toISOString(),
        })),
      }))}
      colleges={colleges.map((c) => ({
        id: c.id,
        name: c.name,
        city: c.city,
        state: c.state,
        address: c.address,
        contactPerson: c.contactPerson,
        designation: c.designation,
        primaryPhone: c.primaryPhone,
        email: c.email,
        category: c.category,
        courses: c.courses,
        notes: c.notes,
        isActive: c.isActive,
        createdBy: c.createdBy?.fullName || "",
        createdAt: c.createdAt.toISOString(),
        activities: c.activities.map((a) => ({
          id: a.id,
          action: a.action,
          actorName: a.actor?.fullName || "System",
          remarks: a.remarks,
          createdAt: a.createdAt.toISOString(),
        })),
      }))}
      importBatches={importBatches.map((b) => ({
        id: b.id,
        fileName: b.fileName,
        totalRows: b.totalRows,
        importedCount: b.importedCount,
        skippedCount: b.skippedCount,
        failedCount: b.failedCount,
        uploadedBy: b.uploadedBy?.fullName || "System",
        createdAt: b.createdAt.toISOString(),
      }))}
    />
  );
}
