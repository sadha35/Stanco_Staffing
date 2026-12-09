"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  Award,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Filter,
  Handshake,
  RotateCcw,
  Search,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  ACTIVE_CANDIDATE_STATUS_OPTIONS,
  CANDIDATE_STATUS_LABELS,
  formatFileSize,
  SOURCE_TYPE_LABELS,
} from "@/lib/utils";
import {
  candidateMatchesLifecycleStage,
  LIFECYCLE_STAGE_LABELS,
  LIFECYCLE_STAGES,
  normalizeLifecycleStage,
  type LifecycleStageKey,
} from "@/lib/lifecycle";
import { evaluateVendorInvoiceability } from "@/lib/invoiceable";
import { applyFilterGroup, type FilterFieldDefinition, type FilterGroup } from "@/lib/filter-engine";
import { AdvancedFilterBar, type ColumnToggleDef } from "./advanced-filter-bar";
import { ReportBuilderModal } from "./report-builder-modal";
import {
  Button,
  Card,
  EmptyState,
  KpiCard,
  Modal,
  StatusBadge,
} from "./ui/primitives";

interface DirectoryCandidate {
  id: string;
  candidateCode: string;
  fullName: string;
  mobile: string;
  email: string;
  gender: string;
  age: number | null;
  address: string;
  experienceYears: number;
  clientName: string;
  jobCode: string;
  jobTitle: string;
  workLocation: string;
  sourceType: string;
  sourceDetail: string;
  vendorName: string | null;
  vendorInvoiceableDays: number | null;
  vendorInvoiceableDaysSnapshot: number | null;
  recruiterId: string;
  recruiterName: string;
  sourcedByRole?: string;
  sourcedByUserId?: string;
  lifecycleStage: string;
  status: string;
  finalStatus: string;
  sourcingDate: string;
  offeredAt: string | null;
  joinedDate: string | null;
  billedAt: string | null;
  interviews: Array<{ status: string; result?: string | null }>;
  attachment: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedByName: string;
    createdAt: string;
  } | null;
}

interface ReassignmentRequestItem {
  id: string;
  candidateCode: string;
  candidateName: string;
  candidateMobile: string;
  currentStage: string;
  currentClientName: string;
  targetClientName: string;
  targetJobTitle: string;
  requestedByName: string;
  reason: string;
  createdAt: string;
}

export function CandidatesDirectoryClient({
  currentUserRole,
  currentUserId,
  currentRecruiterId,
  initialStage = "",
  initialQuery = "",
  initialCandidates,
  initialReassignmentRequests = [],
}: {
  currentUserRole: string;
  currentUserId: string;
  currentRecruiterId: string | null;
  initialStage?: string;
  initialQuery?: string;
  initialCandidates: DirectoryCandidate[];
  initialReassignmentRequests?: ReassignmentRequestItem[];
}) {
  const router = useRouter();
  const [candidates, setCandidates] = useState<DirectoryCandidate[]>(initialCandidates);
  const [reassignmentRequests, setReassignmentRequests] = useState<ReassignmentRequestItem[]>(
    initialReassignmentRequests
  );
  const [reviewingReqId, setReviewingReqId] = useState<string | null>(null);
  const [detailRequest, setDetailRequest] = useState<ReassignmentRequestItem | null>(null);
  const [search, setSearch] = useState(initialQuery);
  const [filterGroup, setFilterGroup] = useState<FilterGroup>(() =>
    initialStage
      ? {
          logic: "AND",
          conditions: [
            {
              id: "init-stage",
              field: "lifecycleStage",
              operator: "equals",
              value: initialStage,
            },
          ],
        }
      : { logic: "AND", conditions: [] }
  );
  const [visibleColumns, setVisibleColumns] = useState<string[]>([
    "candidate",
    "clientJob",
    "sourcedBy",
    "sourceVendor",
    "stageStatus",
    "cv",
  ]);
  const [reportOpen, setReportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const scopedCandidates = candidates;

  const DIRECTORY_COLUMNS: ColumnToggleDef[] = [
    { key: "candidate", label: "Candidate" },
    { key: "clientJob", label: "Client & Role" },
    { key: "sourcedBy", label: "Sourced By" },
    { key: "sourceVendor", label: "Source / Vendor" },
    { key: "stageStatus", label: "Stage & Status" },
    { key: "cv", label: "Sourced CV" },
  ];

  const availableClients = useMemo(
    () => Array.from(new Set(scopedCandidates.map((c) => c.clientName).filter(Boolean))).sort(),
    [scopedCandidates]
  );

  const availableRecruiters = useMemo(
    () => Array.from(new Set(scopedCandidates.map((c) => c.recruiterName).filter(Boolean))).sort(),
    [scopedCandidates]
  );

  const filterFields = useMemo<FilterFieldDefinition[]>(() => {
    const uniq = (arr: string[]) =>
      Array.from(new Set(arr.map((s) => s.trim()).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b))
        .map((v) => ({ value: v, label: v }));
    return [
      { key: "fullName", label: "Candidate Name", type: "dropdown", options: uniq(scopedCandidates.map((c) => c.fullName)) },
      { key: "candidateCode", label: "Candidate Code", type: "dropdown", options: uniq(scopedCandidates.map((c) => c.candidateCode)) },
      { key: "mobile", label: "Mobile", type: "dropdown", options: uniq(scopedCandidates.map((c) => c.mobile)) },
      {
        key: "lifecycleStage",
        label: "Lifecycle Stage",
        type: "dropdown",
        options: LIFECYCLE_STAGES.map((st) => ({ value: st.key, label: st.label })),
      },
      {
        key: "status",
        label: "Current Status",
        type: "dropdown",
        options: Object.entries(ACTIVE_CANDIDATE_STATUS_OPTIONS).map(([k, v]) => ({
          value: k,
          label: v,
        })),
      },
      {
        key: "clientName",
        label: "Client",
        type: "dropdown",
        options: availableClients.map((cl) => ({ value: cl, label: cl })),
      },
      {
        key: "recruiterName",
        label: "Recruiter / Owner",
        type: "dropdown",
        options: availableRecruiters.map((r) => ({ value: r, label: r })),
      },
      {
        key: "sourceType",
        label: "Sourcing Channel",
        type: "dropdown",
        options: Object.entries(SOURCE_TYPE_LABELS).map(([k, v]) => ({ value: k, label: v })),
      },
      { key: "hasCv", label: "Has CV Attached", type: "boolean" },
      {
        key: "gender",
        label: "Gender",
        type: "dropdown",
        options: [
          { value: "Male", label: "Male" },
          { value: "Female", label: "Female" },
          { value: "Other", label: "Other" },
        ],
      },
      { key: "sourcingDate", label: "Sourcing Date", type: "date" },
      { key: "workLocation", label: "Location", type: "dropdown", options: uniq(scopedCandidates.map((c) => c.workLocation)) },
    ];
  }, [scopedCandidates, availableClients, availableRecruiters]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = scopedCandidates;
    if (q) {
      list = list.filter((c) =>
        [
          c.fullName,
          c.candidateCode,
          c.mobile,
          c.email,
          c.clientName,
          c.recruiterName,
          c.jobTitle,
          c.workLocation,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }
    return applyFilterGroup(list, filterGroup, {
      fullName: { type: "text", get: (c) => c.fullName },
      candidateCode: { type: "text", get: (c) => c.candidateCode },
      mobile: { type: "text", get: (c) => c.mobile },
      lifecycleStage: {
        type: "dropdown",
        get: (c) => normalizeLifecycleStage(c.lifecycleStage) || c.lifecycleStage,
      },
      status: { type: "dropdown", get: (c) => c.status },
      clientName: { type: "dropdown", get: (c) => c.clientName },
      recruiterName: { type: "dropdown", get: (c) => c.recruiterName },
      sourceType: { type: "dropdown", get: (c) => c.sourceType },
      hasCv: { type: "boolean", get: (c) => Boolean(c.attachment) },
      gender: { type: "dropdown", get: (c) => c.gender },
      sourcingDate: { type: "date", get: (c) => c.sourcingDate },
      workLocation: { type: "text", get: (c) => c.workLocation },
    });
  }, [scopedCandidates, search, filterGroup]);

  async function handleExportDirectory(format: "xlsx" | "csv") {
    setExporting(true);
    try {
      const res = await fetch("/api/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "candidate_directory",
          format,
          search,
          filters: JSON.stringify(filterGroup),
        }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `stanco_candidate_directory_${new Date().toISOString().slice(0, 10)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  const withCvCount = scopedCandidates.filter((c) => c.attachment).length;
  const selectedJoined = scopedCandidates.filter((c) =>
    ["TO_BE_JOINED", "SELECTED", "OFFERED", "JOINED", "BILLED"].includes(c.status) ||
    ["TO_BE_JOINED", "JOINED", "BILLED"].includes(c.lifecycleStage)
  ).length;
  const vendorCount = scopedCandidates.filter((c) => c.sourceType === "VENDOR").length;

  async function handleReviewReassignment(requestId: string, action: "approve" | "reject") {
    setReviewingReqId(requestId);
    try {
      const res = await fetch("/api/candidates/reassignment-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          action,
          reviewRemarks: action === "approve" ? "Approved by Manager" : "Rejected by Manager",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not process reassignment request.");
      } else {
        setReassignmentRequests((prev) => prev.filter((r) => r.id !== requestId));
        toast.success(
          action === "approve"
            ? "Candidate reassigned to requested client/job."
            : "Reassignment request rejected."
        );
        router.refresh();
      }
    } catch {
      toast.error("Network error processing request.");
    } finally {
      setReviewingReqId(null);
    }
  }

  function canUploadForCandidate(c: DirectoryCandidate) {
    if (currentUserRole === "MANAGER" || currentUserRole === "SUPER_ADMIN") return true;
    return currentUserRole === "RECRUITER" && c.recruiterId === currentRecruiterId;
  }

  async function handleUploadCv(candidateId: string, file: File | null) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("CV file exceeds maximum 5 MB limit.");
      return;
    }
    setUploadingId(candidateId);
    try {
      const fd = new FormData();
      fd.append("cv", file);
      const res = await fetch(`/api/candidates/${candidateId}/cv`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not upload CV.");
      } else {
        setCandidates((prev) =>
          prev.map((c) =>
            c.id === candidateId
              ? {
                  ...c,
                  attachment: {
                    id: data.attachment.id,
                    originalName: data.attachment.originalName,
                    mimeType: data.attachment.mimeType,
                    sizeBytes: data.attachment.sizeBytes,
                    uploadedByName: data.attachment.uploadedBy?.fullName || "User",
                    createdAt: data.attachment.createdAt,
                  },
                }
              : c
          )
        );
        toast.success(`Uploaded CV "${data.attachment.originalName}".`);
        router.refresh();
      }
    } catch {
      toast.error("Network error uploading CV.");
    } finally {
      setUploadingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="bg-[#102840] px-5 py-3.5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFCB05]">
              CENTRALIZED TALENT REPOSITORY
            </div>
            <h2 className="text-xl font-extrabold mt-0.5">Centralized Candidate Directory</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Shared organization-wide candidate repository with duplicate protection, lifecycle stages, and owner visibility
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3.5 py-1.5 rounded-full bg-white/10 text-white border border-white/15 text-xs font-bold">
              All Centralized ({candidates.length})
            </span>
            <span className="px-3.5 py-1.5 rounded-full bg-[#FFCB05]/20 text-[#FFCB05] border border-[#FFCB05]/40 text-xs font-bold">
              {withCvCount} Sourced CVs
            </span>
          </div>
        </div>
      </Card>

      {/* Pending Reassignment Requests (Managers & Super Admins) */}
      {reassignmentRequests.length > 0 && (
        <Card className="overflow-hidden border-amber-300 dark:border-amber-700">
          <div className="px-5 py-3 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-sm font-bold text-foreground">
                Pending Candidate Reassignment Requests ({reassignmentRequests.length})
              </h3>
            </div>
          </div>
          <div className="divide-y divide-border">
            {reassignmentRequests.map((req) => (
              <div
                key={req.id}
                className="px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-bold text-foreground">
                    {req.candidateName} ({req.candidateCode}) &middot; {req.candidateMobile}
                  </div>
                  <div className="text-muted-foreground">
                    Current: <strong>{req.currentClientName}</strong> ({req.currentStage}) &rarr;
                    Requested: <strong>{req.targetClientName}</strong> ({req.targetJobTitle}) by{" "}
                    <strong>{req.requestedByName}</strong>
                  </div>
                  <div className="text-foreground/80">Reason: {req.reason}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setDetailRequest(req)}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View Details
                  </Button>
                  <Button
                    size="sm"
                    variant="gold"
                    loading={reviewingReqId === req.id}
                    onClick={() => handleReviewReassignment(req.id, "approve")}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve Reassignment
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    loading={reviewingReqId === req.id}
                    onClick={() => handleReviewReassignment(req.id, "reject")}
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* KPI viewcards removed per clean Centralized Candidate Directory layout */}

      {/* Standardized Filter Icon, Filter Builder, Column Visibility Checkboxes & Export */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Filter className="w-3.5 h-3.5 text-[#102840] dark:text-[#FFCB05]" />
            <span>Candidate Directory Filters</span>
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            Showing <strong className="text-foreground">{filtered.length}</strong> of{" "}
            {scopedCandidates.length} candidates
          </span>
        </div>

        <AdvancedFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search name, code, mobile, email, client, job role, location..."
          fields={filterFields}
          filterGroup={filterGroup}
          onFilterGroupChange={setFilterGroup}
          columns={DIRECTORY_COLUMNS}
          visibleColumns={visibleColumns}
          onVisibleColumnsChange={setVisibleColumns}
          onExport={handleExportDirectory}
          exportSource="candidate_directory"
          exporting={exporting}
          onOpenReportBuilder={() => setReportOpen(true)}
        />
      </Card>

      {/* Candidates & Sourced CVs Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#102840] text-white text-[11px] uppercase tracking-wider">
              <tr>
                {visibleColumns.includes("candidate") && (
                  <th className="px-4 py-3.5 text-left font-bold text-[#FFCB05]">Candidate</th>
                )}
                {visibleColumns.includes("clientJob") && (
                  <th className="px-3 py-3.5 text-left font-bold">Client &amp; Role</th>
                )}
                {visibleColumns.includes("sourcedBy") && (
                  <th className="px-3 py-3.5 text-left font-bold">Sourced By</th>
                )}
                {visibleColumns.includes("sourceVendor") && (
                  <th className="px-3 py-3.5 text-left font-bold">Source / Vendor</th>
                )}
                {visibleColumns.includes("stageStatus") && (
                  <th className="px-3 py-3.5 text-left font-bold">Stage &amp; Status</th>
                )}
                {visibleColumns.includes("cv") && (
                  <th className="px-4 py-3.5 text-right font-bold">Sourced CV</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, visibleColumns.length)}>
                    <EmptyState
                      icon={<FileText className="w-6 h-6" />}
                      title="No sourced candidates match your filter"
                      description="Candidates logged by recruiters will appear here for authorized roles."
                    />
                  </td>
                </tr>
              ) : (
                filtered.slice(0, 10).map((c) => (
                  <tr key={c.id} className="hover:bg-[#FFCB05]/10 transition">
                    {visibleColumns.includes("candidate") && (
                      <td className="px-4 py-3">
                        <div className="font-bold text-foreground">{c.fullName}</div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {c.candidateCode} &middot; {c.mobile}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {[c.email, c.gender, c.age ? `${c.age}y` : "", `${c.experienceYears} yrs`]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </td>
                    )}
                    {visibleColumns.includes("clientJob") && (
                      <td className="px-3 py-3">
                        <div className="text-xs font-semibold text-foreground">{c.clientName}</div>
                        <div className="text-[11px] text-muted-foreground break-words">
                          {c.jobCode} &middot; {c.jobTitle}
                        </div>
                      </td>
                    )}
                    {visibleColumns.includes("sourcedBy") && (
                      <td className="px-3 py-3">
                        <div className="text-xs font-semibold text-foreground">{c.recruiterName}</div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          {c.sourcingDate}
                        </div>
                      </td>
                    )}
                    {visibleColumns.includes("sourceVendor") && (
                      <td className="px-3 py-3 text-xs">
                        <span className="px-2 py-0.5 rounded-md bg-muted border border-border font-medium">
                          {SOURCE_TYPE_LABELS[c.sourceType] || c.sourceType}
                          {c.sourceDetail ? ` (${c.sourceDetail})` : ""}
                        </span>
                        {c.vendorName && (
                          <div className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 mt-0.5">
                            {c.vendorName}
                          </div>
                        )}
                        {c.sourceType === "VENDOR" &&
                          (() => {
                            const inv = evaluateVendorInvoiceability({
                              sourceType: c.sourceType,
                              vendorCurrentInvoiceableDays: c.vendorInvoiceableDays,
                              vendorInvoiceableDaysSnapshot: c.vendorInvoiceableDaysSnapshot,
                              joinedDate: c.joinedDate,
                              status: c.status,
                            });
                            if (!inv) return null;
                            const badgeClass =
                              inv.status === "ELIGIBLE" || inv.status === "BILLED"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : inv.status === "NOT_CONFIGURED"
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                  : "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300";
                            const label =
                              inv.status === "ELIGIBLE"
                                ? "Invoiceable"
                                : inv.status === "BILLED"
                                  ? "Billed"
                                  : inv.status === "NOT_CONFIGURED"
                                    ? "Days not configured"
                                    : inv.status === "IN_WINDOW"
                                      ? `${inv.daysRemaining}d to bill`
                                      : `${inv.invoiceableDays}d window`;
                            return (
                              <div
                                className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeClass}`}
                                title={inv.summary}
                              >
                                {label}
                              </div>
                            );
                          })()}
                      </td>
                    )}
                    {visibleColumns.includes("stageStatus") && (
                      <td className="px-3 py-3">
                        <div className="flex flex-col items-start gap-1">
                          {(() => {
                            const normStage = normalizeLifecycleStage(c.lifecycleStage) || "SOURCED";
                            return (
                              <StatusBadge
                                status={normStage}
                                label={LIFECYCLE_STAGE_LABELS[normStage]}
                              />
                            );
                          })()}
                          {c.status &&
                            normalizeLifecycleStage(c.status) !==
                              normalizeLifecycleStage(c.lifecycleStage) && (
                              <span className="text-[10.5px] font-medium text-muted-foreground">
                                Status: {CANDIDATE_STATUS_LABELS[c.status] || c.status}
                              </span>
                            )}
                        </div>
                        {c.joinedDate && (
                          <div className="text-[10.5px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                            DOJ: {c.joinedDate}
                          </div>
                        )}
                      </td>
                    )}
                    {visibleColumns.includes("cv") && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {c.attachment ? (
                            <a
                              href={`/api/attachments/${c.attachment.id}?download=1`}
                              download={c.attachment.originalName}
                              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-card hover:border-[#FFCB05] text-xs font-semibold text-foreground transition"
                              title={`Download ${c.attachment.originalName} (${formatFileSize(
                                c.attachment.sizeBytes
                              )})`}
                            >
                              <Download className="w-3.5 h-3.5" />
                              Download CV
                            </a>
                          ) : (
                            <span className="text-xs text-muted-foreground mr-1">No CV</span>
                          )}

                          {!c.attachment && canUploadForCandidate(c) && (
                            <label className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-card hover:border-[#FFCB05] text-[11px] font-semibold cursor-pointer transition">
                              <Upload className="w-3 h-3" />
                              {uploadingId === c.id ? "..." : "Attach"}
                              <input
                                type="file"
                                accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                                className="hidden"
                                disabled={uploadingId === c.id}
                                onChange={(e) => {
                                  handleUploadCv(c.id, e.target.files?.[0] || null);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(detailRequest)}
        onClose={() => setDetailRequest(null)}
        title={`Reassignment Request Details — ${detailRequest?.candidateName || ""}`}
      >
        {detailRequest && (() => {
          const matchedCand = candidates.find(
            (c) => c.candidateCode === detailRequest.candidateCode || c.mobile === detailRequest.candidateMobile
          );
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border-2 border-[#102840]/20 bg-muted/30 space-y-1.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                    Candidate Profile
                  </div>
                  <div className="font-extrabold text-sm text-foreground">
                    {detailRequest.candidateName}{" "}
                    <span className="font-mono text-xs text-muted-foreground">
                      ({detailRequest.candidateCode})
                    </span>
                  </div>
                  <div>Mobile: <strong>{detailRequest.candidateMobile}</strong></div>
                  {matchedCand && (
                    <>
                      <div>Email: <strong>{matchedCand.email || "—"}</strong></div>
                      <div>
                        Experience / Gender / Age:{" "}
                        <strong>
                          {matchedCand.experienceYears} yrs · {matchedCand.gender || "—"} ·{" "}
                          {matchedCand.age ? `${matchedCand.age}y` : "—"}
                        </strong>
                      </div>
                      <div>Location: <strong>{matchedCand.workLocation || "—"}</strong></div>
                      {matchedCand.attachment && (
                        <a
                          href={`/api/attachments/${matchedCand.attachment.id}?download=1`}
                          download={matchedCand.attachment.originalName}
                          className="inline-flex items-center gap-1 mt-1 text-[#102840] dark:text-[#FFCB05] font-bold hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download CV ({matchedCand.attachment.originalName})
                        </a>
                      )}
                    </>
                  )}
                </div>

                <div className="p-3.5 rounded-xl border-2 border-[#FFCB05] bg-amber-50/40 dark:bg-amber-950/20 space-y-1.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                    Transfer / Reassignment Summary
                  </div>
                  <div>
                    Current Client: <strong>{detailRequest.currentClientName}</strong>
                  </div>
                  <div>
                    Current Stage: <strong>{detailRequest.currentStage}</strong>
                  </div>
                  {matchedCand && (
                    <div>
                      Current Owner: <strong>{matchedCand.recruiterName}</strong> (Sourced{" "}
                      {matchedCand.sourcingDate})
                    </div>
                  )}
                  <div className="pt-1 border-t border-border">
                    Requested Client: <strong>{detailRequest.targetClientName}</strong>
                  </div>
                  <div>
                    Requested Role: <strong>{detailRequest.targetJobTitle}</strong>
                  </div>
                  <div>
                    Requested By: <strong>{detailRequest.requestedByName}</strong>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Submitted: {new Date(detailRequest.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-muted/50 border border-border">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                  Justification / Reason
                </div>
                <p className="text-foreground leading-relaxed">{detailRequest.reason}</p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button variant="secondary" size="sm" onClick={() => setDetailRequest(null)}>
                  Close
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  loading={reviewingReqId === detailRequest.id}
                  onClick={async () => {
                    await handleReviewReassignment(detailRequest.id, "reject");
                    setDetailRequest(null);
                  }}
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Reject
                </Button>
                <Button
                  size="sm"
                  variant="gold"
                  loading={reviewingReqId === detailRequest.id}
                  onClick={async () => {
                    await handleReviewReassignment(detailRequest.id, "approve");
                    setDetailRequest(null);
                  }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve Reassignment
                </Button>
              </div>
            </div>
          );
        })()}
      </Modal>

      <ReportBuilderModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        defaultSource="candidate_directory"
        userRole={currentUserRole}
      />
    </div>
  );
}
