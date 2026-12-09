"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Lock,
  RotateCcw,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { SOURCE_TYPE_LABELS } from "@/lib/utils";
import { CvPreviewModal, type CvAttachmentPreview } from "./cv-preview-modal";
import { AdvancedFilterBar } from "./advanced-filter-bar";
import { ReportBuilderModal } from "./report-builder-modal";
import { applyFilterGroup, type FilterFieldDefinition, type FilterGroup } from "@/lib/filter-engine";
import { Button, Card, EmptyState, Input, Modal, StatusBadge } from "./ui/primitives";

interface ReportCandidate {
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
}

interface ReportBulkFile {
  id: string;
  fileName: string;
  hasStoredFile: boolean;
  totalRows: number;
  importedCount: number;
  createdAt: string;
}

interface ReportRow {
  id: string;
  reportDate: string;
  recruiterName: string;
  managerName: string;
  totalSourced: number;
  directSourced: number;
  vendorSourced: number;
  interviewsScheduled: number;
  selected: number;
  joined: number;
  status: string;
  cutoffStatus?: string;
  lateRemarks?: string;
  reviewedByName?: string;
  isLocked: boolean;
  remarks: string;
  managerRemarks: string;
  candidates: ReportCandidate[];
  bulkFiles?: ReportBulkFile[];
}

const PERIOD_PRESETS = [
  { key: "all_time", label: "All Time" },
  { key: "today", label: "Today" },
  { key: "this_week", label: "This Week" },
  { key: "this_month", label: "This Month" },
  { key: "q1", label: "Q1 (Jan – Mar)" },
  { key: "q2", label: "Q2 (Apr – Jun)" },
  { key: "q3", label: "Q3 (Jul – Sep)" },
  { key: "q4", label: "Q4 (Oct – Dec)" },
  { key: "custom", label: "Custom Date Range" },
];

function getPresetBounds(preset: string, customFrom: string, customTo: string): { from: string; to: string } {
  const now = new Date();
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = fmt(now);
  const year = now.getFullYear();

  if (preset === "today") return { from: today, to: today };
  if (preset === "this_week") {
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay());
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { from: fmt(start), to: fmt(end) };
  }
  if (preset === "this_month") {
    return {
      from: `${year}-${String(now.getMonth() + 1).padStart(2, "0")}-01`,
      to: `${year}-${String(now.getMonth() + 1).padStart(2, "0")}-31`,
    };
  }
  if (preset === "q1") return { from: `${year}-01-01`, to: `${year}-03-31` };
  if (preset === "q2") return { from: `${year}-04-01`, to: `${year}-06-30` };
  if (preset === "q3") return { from: `${year}-07-01`, to: `${year}-09-30` };
  if (preset === "q4") return { from: `${year}-10-01`, to: `${year}-12-31` };
  if (preset === "custom") return { from: customFrom, to: customTo };
  return { from: "", to: "" };
}

export function DailyReportsClient({
  userRole = "MANAGER",
  canVerify,
  initialStatusFilter,
  initialReports,
}: {
  userRole?: string;
  canVerify: boolean;
  initialStatusFilter: string;
  initialReports: ReportRow[];
}) {
  const router = useRouter();
  const [reports, setReports] = useState<ReportRow[]>(initialReports);
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [search, setSearch] = useState("");
  const [filterGroup, setFilterGroup] = useState<FilterGroup>({ logic: "AND", conditions: [] });

  // Consolidated Period Filter Dropdown (with Q1–Q4 + Custom Date Range + Apply/Remove)
  const [periodPreset, setPeriodPreset] = useState("all_time");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [periodOpen, setPeriodOpen] = useState(false);
  const [draftPreset, setDraftPreset] = useState("all_time");
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");

  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [previewCv, setPreviewCv] = useState<CvAttachmentPreview | null>(null);
  const [loadingExcel, setLoadingExcel] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [excelPreview, setExcelPreview] = useState<{
    batchId: string;
    fileName: string;
    totalRows: number;
    headers: string[];
    rows: Array<{ rowNumber: number; values: Record<string, string> }>;
  } | null>(null);

  const filterFields = useMemo<FilterFieldDefinition[]>(() => {
    const recruiters = Array.from(new Set(reports.map((r) => r.recruiterName).filter(Boolean))).sort();
    return [
      {
        key: "recruiterName",
        label: "Recruiter",
        type: "dropdown",
        options: recruiters.map((r) => ({ value: r, label: r })),
      },
      { key: "reportDate", label: "Report Date", type: "date" },
      {
        key: "status",
        label: "Verification Status",
        type: "dropdown",
        options: [
          { value: "PENDING", label: "Pending / Submitted" },
          { value: "UNDER_REVIEW", label: "Under Review" },
          { value: "APPROVED", label: "Approved" },
          { value: "RETURNED", label: "Returned" },
          { value: "REJECTED", label: "Rejected" },
        ],
      },
      {
        key: "cutoffStatus",
        label: "Cut-off Status",
        type: "dropdown",
        options: [
          { value: "ON_TIME", label: "On Time" },
          { value: "LATE", label: "Late" },
        ],
      },
      { key: "totalSourced", label: "Total Sourced", type: "number" },
      { key: "joined", label: "Joined", type: "number" },
    ];
  }, [reports]);

  async function handlePreviewExcel(batchId: string) {
    setLoadingExcel(true);
    try {
      const res = await fetch(`/api/reports/bulk-file/${batchId}?preview=1`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not preview bulk Excel file.");
      } else {
        setExcelPreview({ batchId, ...data });
      }
    } catch {
      toast.error("Network error loading Excel preview.");
    } finally {
      setLoadingExcel(false);
    }
  }

  // Period + Search + FilterBuilder filtered set (pre-status tab)
  const periodFilteredReports = useMemo(() => {
    const { from, to } = getPresetBounds(periodPreset, customFrom, customTo);
    let list = reports;
    if (from) list = list.filter((r) => r.reportDate >= from);
    if (to) list = list.filter((r) => r.reportDate <= to);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((r) =>
        [r.recruiterName, r.reportDate, r.status, r.cutoffStatus, r.remarks, r.managerRemarks]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }
    return applyFilterGroup(list, filterGroup, {
      recruiterName: { type: "text", get: (r) => r.recruiterName },
      reportDate: { type: "date", get: (r) => r.reportDate },
      status: { type: "dropdown", get: (r) => r.status },
      cutoffStatus: { type: "dropdown", get: (r) => r.cutoffStatus || "ON_TIME" },
      totalSourced: { type: "number", get: (r) => r.totalSourced },
      joined: { type: "number", get: (r) => r.joined },
    });
  }, [reports, periodPreset, customFrom, customTo, search, filterGroup]);

  const filteredReports = useMemo(
    () =>
      statusFilter
        ? periodFilteredReports.filter((r) =>
            statusFilter === "PENDING"
              ? r.status === "PENDING" || r.status === "UNDER_REVIEW"
              : r.status === statusFilter
          )
        : periodFilteredReports,
    [periodFilteredReports, statusFilter]
  );

  // Dynamic KPI summary computed strictly from filteredReports!
  const summary = useMemo(
    () => ({
      dailyJoining: filteredReports.reduce((s, r) => s + r.joined, 0),
      interviews: filteredReports.reduce((s, r) => s + r.interviewsScheduled, 0),
      totalCvs: filteredReports.reduce((s, r) => s + r.totalSourced, 0),
      pending: periodFilteredReports.filter(
        (r) => r.status === "PENDING" || r.status === "UNDER_REVIEW"
      ).length,
      approved: periodFilteredReports.filter((r) => r.status === "APPROVED").length,
      returned: periodFilteredReports.filter(
        (r) => r.status === "RETURNED" || r.status === "REJECTED"
      ).length,
    }),
    [filteredReports, periodFilteredReports]
  );

  async function handleVerify(reportId: string, action: "approve" | "return" | "under_review") {
    const managerRemarks = (remarksMap[reportId] || "").trim();
    if (action === "return" && !managerRemarks) {
      toast.error("Correction remarks are mandatory when returning/rejecting a report.");
      return;
    }

    setProcessingId(reportId);
    try {
      const res = await fetch(`/api/reports/${reportId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, managerRemarks }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Unable to verify report.");
      } else {
        setReports((prev) =>
          prev.map((r) =>
            r.id === reportId
              ? {
                  ...r,
                  status: data.report.status,
                  isLocked: data.report.isLocked,
                  managerRemarks: data.report.managerRemarks,
                }
              : r
          )
        );
        toast.success(
          action === "approve"
            ? "Daily report approved and locked."
            : action === "under_review"
              ? "Marked as Under Review."
              : "Daily report returned to recruiter for correction."
        );
        router.refresh();
      }
    } catch {
      toast.error("Network error verifying report.");
    } finally {
      setProcessingId(null);
    }
  }

  async function handleExport(format: "xlsx" | "csv") {
    const { from, to } = getPresetBounds(periodPreset, customFrom, customTo);
    const res = await fetch("/api/reports/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "daily_reports",
        format,
        dateFrom: from || undefined,
        dateTo: to || undefined,
        search,
        filters: JSON.stringify(filterGroup),
      }),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stanco_daily_report_${new Date().toISOString().slice(0, 10)}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const jumpToPendingVerification = () => {
    setStatusFilter("PENDING");
    const firstPending = periodFilteredReports.find(
      (r) => r.status === "PENDING" || r.status === "UNDER_REVIEW"
    );
    if (firstPending) {
      setExpandedId(firstPending.id);
    }
    const el = document.getElementById("daily-report-table");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const activePeriodLabel =
    periodPreset === "custom"
      ? `${customFrom || "..."} → ${customTo || "..."}`
      : PERIOD_PRESETS.find((p) => p.key === periodPreset)?.label || "All Time";

  return (
    <div className="space-y-5">
      <Card className="overflow-visible">
        <div className="bg-[#102840] rounded-2xl px-6 py-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFCB05]">
              STANCO SOLUTIONS &middot; DAILY REPORT
            </div>
            <h1 className="text-xl font-extrabold mt-0.5">Daily Report</h1>
            <p className="text-xs text-slate-300 mt-0.5">
              Unified daily report table with inline verification, cut-off compliance, CV &amp; Bulk Excel inspection
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Consolidated Period Filter Dropdown (with Q1–Q4 + Custom + Apply/Remove) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDraftPreset(periodPreset);
                  setDraftFrom(customFrom);
                  setDraftTo(customTo);
                  setPeriodOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-semibold cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5 text-[#FFCB05]" />
                <span>Filter: {activePeriodLabel}</span>
              </button>

              {periodOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                    <span className="text-xs font-extrabold uppercase tracking-wider">
                      Filter Daily Reports
                    </span>
                    <button
                      type="button"
                      onClick={() => setPeriodOpen(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        Timeline Preset
                      </label>
                      <select
                        value={draftPreset}
                        onChange={(e) => setDraftPreset(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        {PERIOD_PRESETS.map((p) => (
                          <option key={p.key} value={p.key}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    {draftPreset === "custom" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            From
                          </label>
                          <input
                            type="date"
                            value={draftFrom}
                            onChange={(e) => setDraftFrom(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            To
                          </label>
                          <input
                            type="date"
                            value={draftTo}
                            onChange={(e) => setDraftTo(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => {
                        setPeriodPreset("all_time");
                        setCustomFrom("");
                        setCustomTo("");
                        setStatusFilter("");
                        setPeriodOpen(false);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Remove Filter
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPeriodPreset(draftPreset);
                        if (draftPreset === "custom") {
                          setCustomFrom(draftFrom);
                          setCustomTo(draftTo);
                        }
                        setPeriodOpen(false);
                      }}
                      className="px-4 py-1.5 text-xs font-bold rounded-lg bg-[#FFCB05] text-[#102840]"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Clickable Awaiting Verification button -> redirects/filters to pending verification */}
            {canVerify && (
              <button
                type="button"
                onClick={jumpToPendingVerification}
                className="px-3.5 py-1.5 rounded-full bg-[#FFCB05] text-[#102840] text-xs font-extrabold hover:opacity-95 transition cursor-pointer"
                title="Click to jump directly to pending reports awaiting verification"
              >
                {summary.pending} Awaiting Verification &rarr;
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Dynamic Single-Line STANCO Outline-Border KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          {
            label: "Daily Joining",
            value: summary.dailyJoining,
            border: "border-2 border-[#102840] dark:border-[#FFCB05]/70",
            tone: "text-[#102840] dark:text-white",
            icon: UserCheck,
            onClick: () => setStatusFilter(""),
          },
          {
            label: "Interviews",
            value: summary.interviews,
            border: "border-2 border-[#FFCB05]",
            tone: "text-[#102840] dark:text-[#FFCB05]",
            icon: CalendarCheck,
            onClick: () => setStatusFilter(""),
          },
          {
            label: "Total Sourced",
            value: summary.totalCvs,
            border: "border-2 border-[#102840] dark:border-[#FFCB05]/70",
            tone: "text-[#102840] dark:text-white",
            icon: FileText,
            onClick: () => setStatusFilter(""),
          },
          {
            label: "Pending / Review",
            value: summary.pending,
            border: "border-2 border-[#FFCB05]",
            tone: "text-[#102840] dark:text-[#FFCB05]",
            icon: Clock,
            onClick: jumpToPendingVerification,
          },
          {
            label: "Approved",
            value: summary.approved,
            border: "border-2 border-[#102840] dark:border-[#FFCB05]/70",
            tone: "text-[#102840] dark:text-white",
            icon: CheckCircle2,
            onClick: () => setStatusFilter("APPROVED"),
          },
          {
            label: "Returned / Rejected",
            value: summary.returned,
            border: "border-2 border-[#FFCB05]",
            tone: "text-[#102840] dark:text-[#FFCB05]",
            icon: RotateCcw,
            onClick: () => setStatusFilter("RETURNED"),
          },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              type="button"
              onClick={k.onClick}
              className="text-left rounded-xl stanco-light-card bg-white dark:bg-slate-900 px-3 py-2.5 shadow-card hover:shadow-md transition cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 leading-tight">
                  {k.label}
                </span>
                <Icon className={`w-3.5 h-3.5 shrink-0 ${k.tone}`} />
              </div>
              <div className={`text-xl font-extrabold mt-0.5 tabular-nums ${k.tone}`}>{k.value}</div>
            </button>
          );
        })}
      </div>

      {/* Unified Daily Report Table */}
      <div id="daily-report-table">
        <Card className="p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: "", label: `All (${periodFilteredReports.length})` },
              { key: "PENDING", label: `Pending (${summary.pending})` },
              { key: "APPROVED", label: `Approved (${summary.approved})` },
              { key: "RETURNED", label: `Returned (${summary.returned})` },
            ].map((s) => (
              <button
                key={s.key || "ALL"}
                type="button"
                onClick={() => setStatusFilter(s.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  statusFilter === s.key
                    ? "bg-[#102840] text-white border-[#102840]"
                    : "bg-background text-foreground border-border hover:border-[#FFCB05]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <AdvancedFilterBar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search by recruiter, date, status, remarks..."
            fields={filterFields}
            filterGroup={filterGroup}
            onFilterGroupChange={setFilterGroup}
            onExport={handleExport}
            exportSource="daily_reports"
            onOpenReportBuilder={() => setReportOpen(true)}
          />

          {filteredReports.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-6 h-6" />}
              title="No Daily Reports Found"
              description="No daily reports match your active filter criteria."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-xs">
                <thead className="bg-[#102840] text-white">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-bold">Date</th>
                    <th className="px-3 py-2.5 text-left font-bold">Recruiter</th>
                    <th className="px-3 py-2.5 text-right font-bold">Sourced</th>
                    <th className="px-3 py-2.5 text-right font-bold">Interviews</th>
                    <th className="px-3 py-2.5 text-right font-bold">Selected</th>
                    <th className="px-3 py-2.5 text-right font-bold">Joined</th>
                    <th className="px-3 py-2.5 text-left font-bold">Cut-off</th>
                    <th className="px-3 py-2.5 text-left font-bold">Status</th>
                    <th className="px-3 py-2.5 text-left font-bold">Actions &amp; Inspection</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredReports.slice(0, 10).map((rep) => {
                    const isOpen = expandedId === rep.id;
                    const cvCount = rep.candidates.filter((c) => c.attachment).length;
                    const canAct = canVerify && !rep.isLocked;
                    return (
                      <React.Fragment key={rep.id}>
                        <tr className="hover:bg-muted/40">
                          <td className="px-3 py-2.5 font-mono font-semibold whitespace-nowrap">
                            {rep.reportDate}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-bold text-foreground">{rep.recruiterName}</div>
                            {rep.remarks && (
                              <div className="text-[11px] text-muted-foreground max-w-[240px] whitespace-normal break-words">
                                {rep.remarks}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold">{rep.totalSourced}</td>
                          <td className="px-3 py-2.5 text-right">{rep.interviewsScheduled}</td>
                          <td className="px-3 py-2.5 text-right text-indigo-600 font-semibold">
                            {rep.selected}
                          </td>
                          <td className="px-3 py-2.5 text-right text-emerald-600 font-bold">
                            {rep.joined}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                rep.cutoffStatus === "LATE"
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {rep.cutoffStatus === "LATE" ? "Late" : "On Time"}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <StatusBadge status={rep.status} />
                            {rep.reviewedByName && (
                              <div className="text-[10px] text-muted-foreground mt-0.5">
                                By {rep.reviewedByName}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setExpandedId(isOpen ? null : rep.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-muted hover:bg-[#FFCB05]/20 font-semibold"
                              >
                                <FileText className="w-3 h-3" />
                                Inspect ({rep.candidates.length} / {cvCount} CVs)
                                {isOpen ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                              </button>
                              {canAct && (
                                <>
                                  <Input
                                    value={remarksMap[rep.id] || ""}
                                    onChange={(e) =>
                                      setRemarksMap((prev) => ({
                                        ...prev,
                                        [rep.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Remarks..."
                                    className="w-36 h-7 text-[11px]"
                                  />
                                  <Button
                                    variant="success"
                                    size="sm"
                                    loading={processingId === rep.id}
                                    onClick={() => handleVerify(rep.id, "approve")}
                                  >
                                    <Lock className="w-3 h-3" />
                                    Approve
                                  </Button>
                                  <Button
                                    variant="destructive"
                                    size="sm"
                                    loading={processingId === rep.id}
                                    onClick={() => handleVerify(rep.id, "return")}
                                  >
                                    Return
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>

                        {isOpen && (
                          <tr>
                            <td colSpan={9} className="bg-muted/30 p-4 space-y-3">
                              {rep.lateRemarks && (
                                <div className="text-xs text-rose-700 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 rounded-lg">
                                  <strong>Late Submission Remark:</strong> {rep.lateRemarks}
                                </div>
                              )}
                              {rep.managerRemarks && (
                                <div className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-lg">
                                  <strong>Manager Remarks:</strong> {rep.managerRemarks}
                                </div>
                              )}

                              <div className="rounded-xl border border-border overflow-hidden bg-card">
                                <div className="px-4 py-2 border-b border-border text-xs font-bold">
                                  Sourced Candidates &amp; Attached CVs ({rep.candidates.length})
                                </div>
                                {rep.candidates.length === 0 ? (
                                  <div className="p-3 text-xs text-muted-foreground">
                                    No candidate records linked to this date.
                                  </div>
                                ) : (
                                  <div className="divide-y divide-border">
                                    {rep.candidates.map((cand) => (
                                      <div
                                        key={cand.id}
                                        className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                                      >
                                        <div>
                                          <span className="font-bold">{cand.fullName}</span>{" "}
                                          <span className="text-muted-foreground">
                                            ({cand.candidateCode}) · {cand.clientName} ·{" "}
                                            {SOURCE_TYPE_LABELS[cand.sourceType] || cand.sourceType}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          <StatusBadge status={cand.status} />
                                          {cand.attachment ? (
                                            <Button
                                              variant="gold"
                                              size="sm"
                                              onClick={() =>
                                                setPreviewCv({
                                                  ...cand.attachment!,
                                                  candidateName: cand.fullName,
                                                  candidateCode: cand.candidateCode,
                                                })
                                              }
                                            >
                                              <Eye className="w-3.5 h-3.5" />
                                              Preview CV
                                            </Button>
                                          ) : (
                                            <span className="text-muted-foreground">No CV</span>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {rep.bulkFiles && rep.bulkFiles.length > 0 && (
                                <div className="rounded-xl border border-border overflow-hidden bg-card">
                                  <div className="px-4 py-2 bg-muted/60 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                                    Bulk Upload Excel Copies ({rep.bulkFiles.length})
                                  </div>
                                  <div className="divide-y divide-border">
                                    {rep.bulkFiles.map((bf) => (
                                      <div
                                        key={bf.id}
                                        className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                                      >
                                        <div>
                                          <span className="font-bold">{bf.fileName}</span>
                                          <span className="text-muted-foreground ml-2">
                                            ({bf.importedCount}/{bf.totalRows} imported)
                                          </span>
                                        </div>
                                        {bf.hasStoredFile && (
                                          <div className="flex items-center gap-1.5">
                                            <Button
                                              variant="gold"
                                              size="sm"
                                              loading={loadingExcel}
                                              onClick={() => handlePreviewExcel(bf.id)}
                                            >
                                              <Eye className="w-3.5 h-3.5" />
                                              Preview Excel
                                            </Button>
                                            <a
                                              href={`/api/reports/bulk-file/${bf.id}`}
                                              download={bf.fileName}
                                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-card hover:border-[#FFCB05] font-semibold"
                                            >
                                              <Download className="w-3.5 h-3.5" />
                                              Download
                                            </a>
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <CvPreviewModal attachment={previewCv} onClose={() => setPreviewCv(null)} />

      <Modal
        open={Boolean(excelPreview)}
        onClose={() => setExcelPreview(null)}
        title={`Bulk Excel Preview — ${excelPreview?.fileName || ""}`}
      >
        {excelPreview && (
          <div className="space-y-3">
            <div className="text-xs text-muted-foreground">
              Showing {excelPreview.rows.length} of {excelPreview.totalRows} row(s)
            </div>
            <div className="overflow-x-auto max-h-96 rounded-xl border border-border">
              <table className="w-full text-xs">
                <thead className="bg-[#102840] text-white sticky top-0">
                  <tr>
                    <th className="px-2.5 py-2 text-left">#</th>
                    {excelPreview.headers.map((h) => (
                      <th key={h} className="px-2.5 py-2 text-left whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {excelPreview.rows.map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="px-2.5 py-1.5 font-mono text-muted-foreground">{r.rowNumber}</td>
                      {excelPreview.headers.map((h) => (
                        <td key={h} className="px-2.5 py-1.5 whitespace-nowrap">
                          {r.values[h] || ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <ReportBuilderModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        defaultSource="daily_reports"
        userRole={userRole}
      />
    </div>
  );
}
