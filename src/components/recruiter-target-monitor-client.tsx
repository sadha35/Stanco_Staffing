"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Camera,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  Target,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { RecruiterPerformanceSummary } from "@/lib/performance";
import { ReportBuilderModal } from "./report-builder-modal";
import { ProfilePhotoAdjusterModal } from "./profile-photo-adjuster-modal";

const PRESETS = [
  { key: "this_week", label: "This Week" },
  { key: "last_week", label: "Last Week" },
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this_month", label: "This Month" },
  { key: "last_month", label: "Last Month" },
  { key: "q1", label: "Q1 (Jan – Mar)" },
  { key: "q2", label: "Q2 (Apr – Jun)" },
  { key: "q3", label: "Q3 (Jul – Sep)" },
  { key: "q4", label: "Q4 (Oct – Dec)" },
  { key: "this_quarter", label: "This Quarter" },
  { key: "this_year", label: "This Year" },
  { key: "custom", label: "Custom Date Range" },
];

export function RecruiterTargetMonitorClient({
  userRole,
  userFullName,
  userEmail,
}: {
  userRole: string;
  userFullName: string;
  userEmail: string;
}) {
  const [preset, setPreset] = useState("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftPreset, setDraftPreset] = useState("today");
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [rangeDates, setRangeDates] = useState({ from: "", to: "" });
  const [summary, setSummary] = useState<RecruiterPerformanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [reportOpen, setReportOpen] = useState(false);

  // Date-Wise Daily Performance table local filter
  const [tableFilterOpen, setTableFilterOpen] = useState(false);
  const [tableDateFrom, setTableDateFrom] = useState("");
  const [tableDateTo, setTableDateTo] = useState("");
  const [tableOnlyActive, setTableOnlyActive] = useState(false);
  const [draftTableDateFrom, setDraftTableDateFrom] = useState("");
  const [draftTableDateTo, setDraftTableDateTo] = useState("");
  const [draftTableOnlyActive, setDraftTableOnlyActive] = useState(false);

  // Recruiter Profile Image
  const [avatarUrl, setAvatarUrl] = useState<string | null>(`/api/profile/avatar?t=init`);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ scope: "self", preset });
      if (preset === "custom" && customFrom && customTo) {
        qs.set("from", customFrom);
        qs.set("to", customTo);
      }
      const res = await fetch(`/api/performance?${qs.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setRangeDates({ from: data.range?.from || "", to: data.range?.to || "" });
        setSummary(data.recruiters?.[0] ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [preset, customFrom, customTo]);

  useEffect(() => {
    if (preset === "custom" && (!customFrom || !customTo)) return;
    loadData();
  }, [loadData, preset, customFrom, customTo]);

  const handleAvatarUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append("avatar", file);
      const res = await fetch("/api/profile/avatar", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not upload profile photo.");
      } else {
        setAvatarFailed(false);
        setAvatarUrl(data.url || `/api/profile/avatar?t=${Date.now()}`);
        toast.success("Profile photo updated.");
      }
    } catch {
      toast.error("Network error uploading profile photo.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const initials = userFullName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleExport = async (
    format: "xlsx" | "csv",
    overrideFrom?: string,
    overrideTo?: string
  ) => {
    const exportFrom = overrideFrom || rangeDates.from;
    const exportTo = overrideTo || rangeDates.to;
    const res = await fetch("/api/reports/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "recruiter_performance",
        format,
        dateFrom: exportFrom,
        dateTo: exportTo,
      }),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stanco_target_monitor_${exportFrom || "report"}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredDailyRows = useMemo(() => {
    const rows = summary?.dailyRows || [];
    return rows.filter((row) => {
      if (tableDateFrom && row.date < tableDateFrom) return false;
      if (tableDateTo && row.date > tableDateTo) return false;
      if (
        tableOnlyActive &&
        row.sourced === 0 &&
        row.toBeInterviewed === 0 &&
        row.interviewed === 0 &&
        row.toBeJoined === 0 &&
        row.joined === 0 &&
        row.billed === 0
      ) {
        return false;
      }
      return true;
    });
  }, [summary?.dailyRows, tableDateFrom, tableDateTo, tableOnlyActive]);

  // Show only the latest 5 records in the Date-Wise Daily Performance view table
  const visibleDailyRows = useMemo(
    () => filteredDailyRows.slice(0, 5),
    [filteredDailyRows]
  );

  const hasTableFilter = Boolean(tableDateFrom || tableDateTo || tableOnlyActive);

  const pct = summary?.targetAchievementPct ?? 0;
  const activePresetLabel =
    preset === "custom"
      ? `${customFrom} → ${customTo}`
      : PRESETS.find((p) => p.key === preset)?.label || "This Week";

  return (
    <div className="space-y-5">
      {/* Recruiter Profile Header with Uploadable Profile Photo & Filter Dropdown before Excel */}
      <div className="rounded-2xl bg-gradient-to-r from-stanco-navy to-slate-800 text-white p-5 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <label
            className="relative w-14 h-14 rounded-2xl bg-stanco-gold text-stanco-navy font-extrabold text-xl flex items-center justify-center shadow overflow-hidden cursor-pointer group shrink-0"
            title="Click to upload / change profile photo"
          >
            {avatarUrl && !avatarFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt={userFullName}
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{initials}</span>
            )}
            <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              {uploadingAvatar ? (
                <Loader2 className="w-4 h-4 text-white animate-spin" />
              ) : (
                <Camera className="w-4 h-4 text-white" />
              )}
            </span>
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp"
              className="hidden"
              disabled={uploadingAvatar}
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                if (f) setPendingAvatarFile(f);
                e.target.value = "";
              }}
            />
          </label>
          <div>
            <h1 className="text-xl font-extrabold">{summary?.fullName || userFullName}</h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 mt-0.5">
              <span>{summary?.designation || "Recruiter"}</span>
              <span>•</span>
              <span className="font-mono text-stanco-gold font-semibold">
                {summary?.employeeCode || "REC"}
              </span>
              <span>•</span>
              <span>{userEmail}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filter Dropdown positioned directly BEFORE Excel */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setDraftPreset(preset);
                setDraftFrom(customFrom);
                setDraftTo(customTo);
                setFilterOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 cursor-pointer"
            >
              <Filter className="w-3.5 h-3.5 text-stanco-gold" />
              <span>Filter: {activePresetLabel}</span>
            </button>

            {filterOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xl p-4 z-40 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                  <span className="text-xs font-extrabold uppercase tracking-wider">
                    Filter Period (Q1–Q4 / Date Range)
                  </span>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(false)}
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
                      {PRESETS.map((p) => (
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
                      setPreset("today");
                      setCustomFrom("");
                      setCustomTo("");
                      setFilterOpen(false);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Remove Filter
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreset(draftPreset);
                      if (draftPreset === "custom") {
                        setCustomFrom(draftFrom);
                        setCustomTo(draftTo);
                      }
                      setFilterOpen(false);
                    }}
                    className="px-4 py-1.5 text-xs font-bold rounded-lg bg-stanco-gold text-stanco-navy hover:bg-amber-400"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleExport("xlsx")}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-white/10 hover:bg-white/20 text-white"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-stanco-gold" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport("csv")}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-white/10 hover:bg-white/20 text-white"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-stanco-gold text-stanco-navy hover:bg-amber-400"
          >
            Instant Report
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
          Computing date-wise target &amp; performance metrics...
        </div>
      ) : (
        <>
          {/* Performance Overview Cards (STANCO Outline Borders Only) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "Sourced", value: summary?.sourced ?? 0, border: "border-2 border-[#102840] dark:border-[#FFCB05]/70", tone: "text-[#102840] dark:text-white" },
              { label: "To Be Interviewed", value: summary?.toBeInterviewed ?? 0, border: "border-2 border-[#FFCB05]", tone: "text-[#102840] dark:text-[#FFCB05]" },
              { label: "Interviewed", value: summary?.interviewed ?? 0, border: "border-2 border-[#102840] dark:border-[#FFCB05]/70", tone: "text-[#102840] dark:text-white" },
              { label: "Selected", value: summary?.toBeJoined ?? 0, border: "border-2 border-[#FFCB05]", tone: "text-[#102840] dark:text-[#FFCB05]" },
              { label: "Joined", value: summary?.joined ?? 0, border: "border-2 border-[#102840] dark:border-[#FFCB05]/70", tone: "text-[#102840] dark:text-white" },
              { label: "Billed", value: summary?.billed ?? 0, border: "border-2 border-[#FFCB05]", tone: "text-[#102840] dark:text-[#FFCB05]" },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl bg-white dark:bg-slate-900 p-4 shadow-card hover:shadow-float transition-shadow"
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {card.label}
                </div>
                <div className={`text-2xl font-extrabold mt-1 tabular-nums ${card.tone}`}>{card.value}</div>
              </div>
            ))}
          </div>

          {/* Target Achievement */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-stanco-navy dark:text-white flex items-center gap-2">
                <Target className="w-4 h-4 text-stanco-gold" />
                Target Achievement
              </h2>
              <span className="text-lg font-extrabold text-stanco-navy dark:text-stanco-gold">
                {summary?.targetAchievementPct !== null && summary?.targetAchievementPct !== undefined
                  ? `${summary.targetAchievementPct}%`
                  : "Unassigned"}
              </span>
            </div>
            <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-stanco-navy to-stanco-gold transition-all"
                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div className="text-[11px] text-slate-500">Assigned Target</div>
                <div className="text-base font-extrabold text-slate-800 dark:text-white">
                  {summary?.assignedTarget ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400">Achieved</div>
                <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                  {summary?.achieved ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30">
                <div className="text-[11px] text-amber-700 dark:text-amber-400">Remaining</div>
                <div className="text-base font-extrabold text-amber-700 dark:text-amber-300">
                  {summary?.remaining ?? 0}
                </div>
              </div>
            </div>
          </div>

          {/* Date-Wise Daily Performance Table (Latest 5 Records + Filter + Report Generation) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-visible">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-stanco-navy dark:text-white">
                  Date-Wise Daily Performance
                </h2>
                <span className="text-xs text-slate-500">
                  Showing latest {visibleDailyRows.length} of {filteredDailyRows.length} day(s)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Table Filter Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTableDateFrom(tableDateFrom);
                      setDraftTableDateTo(tableDateTo);
                      setDraftTableOnlyActive(tableOnlyActive);
                      setTableFilterOpen((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition cursor-pointer ${
                      hasTableFilter
                        ? "bg-stanco-navy text-white border-stanco-navy"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                    }`}
                  >
                    <Filter className="w-3.5 h-3.5 text-stanco-gold" />
                    <span>Filter</span>
                    {hasTableFilter && (
                      <span className="px-1.5 py-0.2 rounded-full bg-stanco-gold text-stanco-navy text-[10px] font-extrabold">
                        On
                      </span>
                    )}
                  </button>

                  {tableFilterOpen && (
                    <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xl p-4 z-40 space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                        <span className="text-xs font-extrabold uppercase tracking-wider">
                          Filter Daily Performance
                        </span>
                        <button
                          type="button"
                          onClick={() => setTableFilterOpen(false)}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-500 mb-1">
                              Date From
                            </label>
                            <input
                              type="date"
                              value={draftTableDateFrom}
                              onChange={(e) => setDraftTableDateFrom(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-500 mb-1">
                              Date To
                            </label>
                            <input
                              type="date"
                              value={draftTableDateTo}
                              onChange={(e) => setDraftTableDateTo(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={draftTableOnlyActive}
                            onChange={(e) => setDraftTableOnlyActive(e.target.checked)}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-stanco-navy"
                          />
                          <span>Only days with activity</span>
                        </label>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => {
                            setTableDateFrom("");
                            setTableDateTo("");
                            setTableOnlyActive(false);
                            setDraftTableDateFrom("");
                            setDraftTableDateTo("");
                            setDraftTableOnlyActive(false);
                            setTableFilterOpen(false);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Remove Filter
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTableDateFrom(draftTableDateFrom);
                            setTableDateTo(draftTableDateTo);
                            setTableOnlyActive(draftTableOnlyActive);
                            setTableFilterOpen(false);
                          }}
                          className="px-4 py-1.5 text-xs font-bold rounded-lg bg-stanco-gold text-stanco-navy hover:bg-amber-400"
                        >
                          Apply
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Report Generation Actions */}
                <button
                  type="button"
                  onClick={() => handleExport("xlsx", tableDateFrom || undefined, tableDateTo || undefined)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("csv", tableDateFrom || undefined, tableDateTo || undefined)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-stanco-gold text-stanco-navy hover:bg-amber-400"
                >
                  Generate Report
                </button>
              </div>
            </div>
            <div className="overflow-x-auto rounded-b-2xl">
              <table className="w-full text-xs">
                <thead className="bg-stanco-navy text-white">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-bold">Date</th>
                    <th className="px-3 py-2.5 text-right font-bold">Sourced</th>
                    <th className="px-3 py-2.5 text-right font-bold">To Be Interviewed</th>
                    <th className="px-3 py-2.5 text-right font-bold">Interviewed</th>
                    <th className="px-3 py-2.5 text-right font-bold">To Be Joined</th>
                    <th className="px-3 py-2.5 text-right font-bold">Joined</th>
                    <th className="px-3 py-2.5 text-right font-bold">Billed</th>
                    <th className="px-3 py-2.5 text-right font-bold">Daily Target</th>
                    <th className="px-3 py-2.5 text-right font-bold">Achievement %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleDailyRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-3 py-6 text-center text-slate-400">
                        No daily performance records match the current filter.
                      </td>
                    </tr>
                  ) : (
                    visibleDailyRows.map((row) => (
                      <tr
                        key={row.date}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-3 py-2.5 font-mono font-semibold text-slate-700 dark:text-slate-200">
                          {row.date}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-stanco-navy dark:text-white">
                          {row.sourced}
                        </td>
                        <td className="px-3 py-2.5 text-right text-amber-600">{row.toBeInterviewed}</td>
                        <td className="px-3 py-2.5 text-right text-sky-600">{row.interviewed}</td>
                        <td className="px-3 py-2.5 text-right text-indigo-600">{row.toBeJoined}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-emerald-600">
                          {row.joined}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-amber-500">
                          {row.billed}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-500">{row.target}</td>
                        <td className="px-3 py-2.5 text-right font-bold">
                          {row.achievementPct !== null ? `${row.achievementPct}%` : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <ReportBuilderModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        defaultSource="recruiter_performance"
        userRole={userRole}
      />

      <ProfilePhotoAdjusterModal
        file={pendingAvatarFile}
        uploading={uploadingAvatar}
        onCancel={() => setPendingAvatarFile(null)}
        onSave={async (adjusted) => {
          await handleAvatarUpload(adjusted);
          setPendingAvatarFile(null);
        }}
      />
    </div>
  );
}
