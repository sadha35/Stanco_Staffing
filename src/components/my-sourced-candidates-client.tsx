"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Loader2,
  UserPlus,
  Users,
} from "lucide-react";
import { AdvancedFilterBar, type ColumnToggleDef } from "./advanced-filter-bar";
import { ReportBuilderModal } from "./report-builder-modal";
import type { FilterFieldDefinition, FilterGroup } from "@/lib/filter-engine";

interface SourcedCandidateRow {
  id: string;
  candidateCode: string;
  fullName: string;
  mobile: string;
  email: string;
  clientName: string;
  jobCode: string;
  jobTitle: string;
  lifecycleStage: string;
  lifecycleLabel: string;
  status: string;
  sourceType: string;
  vendorName: string;
  workLocation: string;
  qualification: string;
  experienceYears: number;
  sourcingDate: string;
  joinedDate: string | null;
  hasCv: boolean;
  attachments: Array<{ id: string; originalName: string }>;
  remarks: string;
}

const ALL_COLUMNS: ColumnToggleDef[] = [
  { key: "candidateCode", label: "Code" },
  { key: "fullName", label: "Candidate" },
  { key: "clientName", label: "Client & Job" },
  { key: "lifecycleLabel", label: "Lifecycle Stage" },
  { key: "sourceType", label: "Source" },
  { key: "workLocation", label: "Location" },
  { key: "qualification", label: "Qualification" },
  { key: "experienceYears", label: "Exp (Yrs)" },
  { key: "sourcingDate", label: "Sourcing Date" },
  { key: "joinedDate", label: "Joined Date" },
  { key: "hasCv", label: "CV" },
  { key: "remarks", label: "Remarks" },
];

const STAGE_TABS = [
  { key: "ALL", label: "All Sourced" },
  { key: "SOURCED", label: "Sourced" },
  { key: "TO_BE_INTERVIEWED", label: "To Be Interviewed" },
  { key: "INTERVIEWED", label: "Interviewed" },
  { key: "TO_BE_JOINED", label: "To Be Joined" },
  { key: "JOINED", label: "Joined" },
  { key: "BILLED", label: "Billed" },
];

export function MySourcedCandidatesClient({
  userRole,
  initialStage = "ALL",
}: {
  userRole: string;
  initialStage?: string;
}) {
  const [stage, setStage] = useState(initialStage.toUpperCase());
  const [search, setSearch] = useState("");
  const [filterGroup, setFilterGroup] = useState<FilterGroup>({ logic: "AND", conditions: [] });
  const [visibleColumns, setVisibleColumns] = useState<string[]>([
    "candidateCode",
    "fullName",
    "clientName",
    "lifecycleLabel",
    "sourceType",
    "workLocation",
    "sourcingDate",
    "joinedDate",
    "hasCv",
  ]);
  const [sortBy, setSortBy] = useState("sourcingDate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<SourcedCandidateRow[]>([]);
  const [stageCounts, setStageCounts] = useState<Record<string, number>>({});
  const [facets, setFacets] = useState<{ clients: string[]; sourceTypes: string[] }>({
    clients: [],
    sourceTypes: [],
  });
  const [pagination, setPagination] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTargetStatus, setBulkTargetStatus] = useState("TO_BE_INTERVIEWED");
  const [bulkUpdating, setBulkUpdating] = useState(false);

  const filterFields = useMemo<FilterFieldDefinition[]>(
    () => [
      { key: "fullName", label: "Candidate Name", type: "text" },
      { key: "candidateCode", label: "Candidate Code", type: "text" },
      { key: "mobile", label: "Mobile", type: "text" },
      {
        key: "clientName",
        label: "Client",
        type: "dropdown",
        options: facets.clients.map((c) => ({ value: c, label: c })),
      },
      { key: "jobTitle", label: "Job Requirement", type: "text" },
      {
        key: "lifecycleStage",
        label: "Lifecycle Stage",
        type: "dropdown",
        options: [
          { value: "SOURCED", label: "Sourced" },
          { value: "TO_BE_INTERVIEWED", label: "To Be Interviewed" },
          { value: "INTERVIEWED", label: "Interviewed" },
          { value: "TO_BE_JOINED", label: "To Be Joined" },
          { value: "JOINED", label: "Joined" },
          { value: "BILLED", label: "Billed" },
        ],
      },
      {
        key: "sourceType",
        label: "Source Type",
        type: "dropdown",
        options: facets.sourceTypes.map((s) => ({ value: s, label: s.replaceAll("_", " ") })),
      },
      { key: "vendorName", label: "Vendor", type: "text" },
      { key: "workLocation", label: "Location", type: "text" },
      { key: "qualification", label: "Qualification", type: "text" },
      { key: "experienceYears", label: "Experience (Years)", type: "number" },
      { key: "sourcingDate", label: "Sourcing Date", type: "date" },
      { key: "joinedDate", label: "Joined Date", type: "date" },
      { key: "hasCv", label: "Has CV Attached", type: "boolean" },
      { key: "remarks", label: "Remarks", type: "text" },
    ],
    [facets]
  );

  const fetchCandidates = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        scope: "mine",
        page: String(page),
        pageSize: "25",
        sortBy,
        sortDir,
      });
      if (stage && stage !== "ALL") qs.set("stage", stage);
      if (search.trim()) qs.set("search", search.trim());
      if (filterGroup.conditions.length > 0) qs.set("filters", JSON.stringify(filterGroup));

      const res = await fetch(`/api/candidates/query?${qs.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setItems(data.items || []);
        setPagination(data.pagination || { page: 1, pageSize: 25, total: 0, totalPages: 1 });
        setStageCounts(data.stageCounts || {});
        setFacets({
          clients: data.facets?.clients || [],
          sourceTypes: data.facets?.sourceTypes || [],
        });
      }
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortDir, stage, search, filterGroup]);

  useEffect(() => {
    const t = setTimeout(fetchCandidates, 180);
    return () => clearTimeout(t);
  }, [fetchCandidates]);

  const handleBulkUpdate = async () => {
    if (selectedIds.length === 0) return;
    setBulkUpdating(true);
    try {
      const res = await fetch("/api/candidates/bulk-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds: selectedIds, status: bulkTargetStatus }),
      });
      if (res.ok) {
        setSelectedIds([]);
        await fetchCandidates();
      }
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("asc");
    }
  };

  const handleExport = async (format: "xlsx" | "csv") => {
    setExporting(true);
    try {
      const res = await fetch("/api/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "my_sourced_candidates",
          format,
          search,
          filters: JSON.stringify(filterGroup),
          fields: visibleColumns,
        }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `stanco_my_sourced_candidates_${new Date().toISOString().slice(0, 10)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const stageBadge = (s: string) => {
    switch (s) {
      case "BILLED":
        return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300";
      case "JOINED":
        return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300";
      case "TO_BE_JOINED":
        return "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300";
      case "INTERVIEWED":
        return "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300";
      case "TO_BE_INTERVIEWED":
        return "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300";
      default:
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stanco-navy dark:text-white flex items-center gap-2.5">
            <Users className="w-6 h-6 text-stanco-gold" />
            My Sourced Candidates
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Personal sourcing pipeline backed by the central Candidate Directory with advanced filtering &amp; export
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/candidates"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Central Directory
          </Link>
          <Link
            href="/recruiter"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-stanco-navy text-white hover:bg-stanco-navy/90"
          >
            <UserPlus className="w-3.5 h-3.5 text-stanco-gold" />
            Add Candidate
          </Link>
        </div>
      </div>

      {/* Stage Quick Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {STAGE_TABS.map((tab) => {
          const active = stage === tab.key;
          const count =
            tab.key === "ALL" ? stageCounts.SOURCED ?? 0 : stageCounts[tab.key] ?? 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStage(tab.key);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                active
                  ? "bg-stanco-navy text-white border-stanco-navy"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  active
                    ? "bg-stanco-gold text-stanco-navy"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Standardized Filter Builder + Column Visibility + Export */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-4">
        <AdvancedFilterBar
          search={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          searchPlaceholder="Search by name, code, mobile, client, job, location..."
          fields={filterFields}
          filterGroup={filterGroup}
          onFilterGroupChange={(g) => {
            setFilterGroup(g);
            setPage(1);
          }}
          columns={ALL_COLUMNS}
          visibleColumns={visibleColumns}
          onVisibleColumnsChange={setVisibleColumns}
          onExport={handleExport}
          exportSource="my_sourced_candidates"
          exporting={exporting}
          onOpenReportBuilder={() => setReportOpen(true)}
        />

        {/* Bulk Status Update Bar based on active filters */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-2.5 text-xs">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={items.length > 0 && items.every((c) => selectedIds.includes(c.id))}
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedIds(items.map((c) => c.id));
                  } else {
                    setSelectedIds([]);
                  }
                }}
                className="w-4 h-4 rounded border-slate-300"
              />
              <span>Select All Matching ({items.length})</span>
            </label>
            {selectedIds.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-stanco-navy text-stanco-gold text-[11px] font-bold">
                {selectedIds.length} Selected
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Bulk Status:</span>
            <select
              value={bulkTargetStatus}
              onChange={(e) => setBulkTargetStatus(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="SOURCED">Sourced</option>
              <option value="TO_BE_INTERVIEWED">To Be Interviewed</option>
              <option value="INTERVIEWED">Interviewed</option>
              <option value="TO_BE_JOINED">To Be Joined</option>
              <option value="JOINED">Joined</option>
              <option value="BILLED">Billed</option>
              <option value="REJECTED">Rejected</option>
              <option value="DROP_OUT">Drop Out</option>
            </select>
            <button
              type="button"
              disabled={selectedIds.length === 0 || bulkUpdating}
              onClick={handleBulkUpdate}
              className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-stanco-gold text-stanco-navy hover:bg-amber-400 disabled:opacity-50"
            >
              {bulkUpdating ? "Updating..." : `Update Selected (${selectedIds.length})`}
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs">
            <thead className="bg-stanco-navy text-white">
              <tr>
                <th className="px-3 py-2.5 text-center w-10">
                  <input
                    type="checkbox"
                    checked={items.length > 0 && items.every((c) => selectedIds.includes(c.id))}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? items.map((c) => c.id) : [])
                    }
                    className="w-4 h-4 rounded border-slate-300"
                  />
                </th>
                {ALL_COLUMNS.filter((c) => visibleColumns.includes(c.key)).map((col) => (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col.key)}
                    className="px-3 py-2.5 text-left font-bold whitespace-nowrap cursor-pointer select-none hover:text-stanco-gold"
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={visibleColumns.length + 1} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1" />
                    Loading your sourced candidates...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumns.length + 1} className="px-4 py-10 text-center text-slate-400">
                    No candidates match the current filters.
                  </td>
                </tr>
              ) : (
                items.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(c.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked
                              ? Array.from(new Set([...prev, c.id]))
                              : prev.filter((id) => id !== c.id)
                          )
                        }
                        className="w-4 h-4 rounded border-slate-300"
                      />
                    </td>
                    {visibleColumns.includes("candidateCode") && (
                      <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-stanco-navy dark:text-stanco-gold whitespace-nowrap">
                        {c.candidateCode}
                      </td>
                    )}
                    {visibleColumns.includes("fullName") && (
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-slate-800 dark:text-slate-100">{c.fullName}</div>
                        <div className="text-[11px] text-slate-500">{c.mobile}</div>
                      </td>
                    )}
                    {visibleColumns.includes("clientName") && (
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-700 dark:text-slate-200">{c.clientName}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.jobCode} · {c.jobTitle}
                        </div>
                      </td>
                    )}
                    {visibleColumns.includes("lifecycleLabel") && (
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${stageBadge(
                            c.lifecycleStage
                          )}`}
                        >
                          {c.lifecycleLabel}
                        </span>
                      </td>
                    )}
                    {visibleColumns.includes("sourceType") && (
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        <div>{c.sourceType.replaceAll("_", " ")}</div>
                        {c.vendorName && (
                          <div className="text-[10px] text-slate-400">{c.vendorName}</div>
                        )}
                      </td>
                    )}
                    {visibleColumns.includes("workLocation") && (
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {c.workLocation || "—"}
                      </td>
                    )}
                    {visibleColumns.includes("qualification") && (
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                        {c.qualification || "—"}
                      </td>
                    )}
                    {visibleColumns.includes("experienceYears") && (
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {c.experienceYears} yrs
                      </td>
                    )}
                    {visibleColumns.includes("sourcingDate") && (
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {c.sourcingDate}
                      </td>
                    )}
                    {visibleColumns.includes("joinedDate") && (
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {c.joinedDate || "—"}
                      </td>
                    )}
                    {visibleColumns.includes("hasCv") && (
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {c.attachments.length > 0 ? (
                          <a
                            href={`/api/attachments/${c.attachments[0].id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-stanco-navy dark:text-stanco-gold font-semibold hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            View CV
                          </a>
                        ) : (
                          <span className="text-slate-400">None</span>
                        )}
                      </td>
                    )}
                    {visibleColumns.includes("remarks") && (
                      <td className="px-3 py-2.5 text-slate-500 max-w-[240px] whitespace-normal break-words">
                        {c.remarks || "—"}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing <strong>{items.length}</strong> of <strong>{pagination.total}</strong> candidates
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span>
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <ReportBuilderModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        defaultSource="my_sourced_candidates"
        userRole={userRole}
      />
    </div>
  );
}
