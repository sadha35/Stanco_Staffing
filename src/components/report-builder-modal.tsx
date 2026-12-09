"use client";

import { useEffect, useState } from "react";
import { Download, Eye, FileSpreadsheet, Loader2, X } from "lucide-react";
import type { ReportDataSource } from "@/app/api/reports/export/route";

interface ReportBuilderModalProps {
  open: boolean;
  onClose: () => void;
  defaultSource?: ReportDataSource;
  userRole: string;
}

const DATA_SOURCES: Array<{
  key: ReportDataSource;
  label: string;
  roles: string[];
}> = [
  {
    key: "candidate_directory",
    label: "Candidate Directory",
    roles: ["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"],
  },
  {
    key: "my_sourced_candidates",
    label: "My Sourced Candidates",
    roles: ["SUPER_ADMIN", "MANAGER", "RECRUITER"],
  },
  {
    key: "recruitment_lifecycle",
    label: "Recruitment Lifecycle Report",
    roles: ["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"],
  },
  {
    key: "daily_reports",
    label: "Daily Reports",
    roles: ["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"],
  },
  {
    key: "recruiter_performance",
    label: "Recruiter Performance Report",
    roles: ["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"],
  },
  {
    key: "vendor_directory",
    label: "Vendor Directory",
    roles: ["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"],
  },
  {
    key: "college_directory",
    label: "College Directory",
    roles: ["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"],
  },
  {
    key: "clients_requirements",
    label: "Client & Job Requirements",
    roles: ["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER"],
  },
];

export function ReportBuilderModal({
  open,
  onClose,
  defaultSource = "candidate_directory",
  userRole,
}: ReportBuilderModalProps) {
  const allowedSources = DATA_SOURCES.filter((s) => s.roles.includes(userRole));
  const [source, setSource] = useState<ReportDataSource>(defaultSource);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [availableCols, setAvailableCols] = useState<Array<{ key: string; label: string }>>([]);
  const [selectedFields, setSelectedFields] = useState<string[]>([]);
  const [previewRows, setPreviewRows] = useState<Array<Record<string, unknown>>>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setSource(defaultSource);
  }, [open, defaultSource]);

  const loadPreview = async (
    targetSource: ReportDataSource = source,
    fieldsToUse?: string[]
  ) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: targetSource,
          format: "json",
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          search: search || undefined,
          fields: fieldsToUse && fieldsToUse.length > 0 ? fieldsToUse : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate preview.");
      setAvailableCols(data.availableColumns || []);
      if (!fieldsToUse || fieldsToUse.length === 0) {
        setSelectedFields((data.availableColumns || []).map((c: { key: string }) => c.key));
      }
      setPreviewRows(data.previewRows || []);
      setTotalRows(data.totalRows || 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Preview failed.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadPreview(source, []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, source]);

  const handleDownload = async (format: "xlsx" | "csv") => {
    setDownloading(true);
    setError("");
    try {
      const res = await fetch("/api/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source,
          format,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          search: search || undefined,
          fields: selectedFields,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Export failed.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `stanco_${source}_${new Date().toISOString().slice(0, 10)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Download failed.");
    } finally {
      setDownloading(false);
    }
  };

  if (!open) return null;

  const activeCols = availableCols.filter((c) => selectedFields.includes(c.key));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-stanco-navy text-white">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-stanco-gold" />
            <div>
              <h2 className="text-base font-bold">Instant Report Generator</h2>
              <p className="text-xs text-slate-300">
                Select data source, customize fields, preview records, and export to Excel or CSV
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Controls */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Data Source
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as ReportDataSource)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                {allowedSources.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Date From
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Date To
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Keyword Filter
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Optional search..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => loadPreview(source, selectedFields)}
                  className="px-3 py-2 text-xs font-semibold rounded-xl bg-stanco-navy text-white hover:bg-stanco-navy/90 inline-flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview
                </button>
              </div>
            </div>
          </div>

          {/* Field Selection */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50/70 dark:bg-slate-800/40">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Select Export Fields ({selectedFields.length}/{availableCols.length})
              </span>
              <div className="flex gap-3 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setSelectedFields(availableCols.map((c) => c.key))}
                  className="text-stanco-navy dark:text-stanco-gold hover:underline"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedFields(availableCols.length > 0 ? [availableCols[0].key] : [])
                  }
                  className="text-slate-500 hover:underline"
                >
                  Minimal
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {availableCols.map((col) => {
                const checked = selectedFields.includes(col.key);
                return (
                  <label
                    key={col.key}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs cursor-pointer border transition-colors ${
                      checked
                        ? "bg-stanco-navy/10 dark:bg-stanco-gold/15 border-stanco-navy/30 dark:border-stanco-gold/40 text-stanco-navy dark:text-stanco-gold font-semibold"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        if (checked && selectedFields.length > 1) {
                          setSelectedFields((prev) => prev.filter((k) => k !== col.key));
                        } else if (!checked) {
                          setSelectedFields((prev) => [...prev, col.key]);
                        }
                      }}
                      className="rounded border-slate-300 text-stanco-navy"
                    />
                    {col.label}
                  </label>
                );
              })}
            </div>
          </div>

          {/* Preview Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Live Preview ({totalRows} matching records{totalRows > 50 ? ", showing first 50" : ""})
              </span>
              {loading && <Loader2 className="w-4 h-4 animate-spin text-stanco-navy" />}
            </div>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300 sticky top-0">
                  <tr>
                    {activeCols.map((c) => (
                      <th key={c.key} className="px-3 py-2 text-left font-bold whitespace-nowrap">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {previewRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, activeCols.length)}
                        className="px-4 py-8 text-center text-slate-400"
                      >
                        {loading ? "Loading preview..." : "No matching records found for selected filters."}
                      </td>
                    </tr>
                  ) : (
                    previewRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        {activeCols.map((c) => (
                          <td
                            key={c.key}
                            className="px-3 py-2 text-slate-700 dark:text-slate-200 max-w-[240px] whitespace-normal break-words"
                          >
                            {String(row[c.key] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
          <span className="text-xs text-slate-500">
            Exports respect your role permissions and active date/filter criteria.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              Close
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={() => handleDownload("csv")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={() => handleDownload("xlsx")}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-stanco-navy text-white hover:bg-stanco-navy/90 disabled:opacity-50"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5 text-stanco-gold" />
              )}
              Download Excel (.xlsx)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
