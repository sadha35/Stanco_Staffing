"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  BarChart3,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Loader2,
  Target,
  Trophy,
  X,
} from "lucide-react";
import type { RecruiterPerformanceSummary } from "@/lib/performance";
import { ReportBuilderModal } from "./report-builder-modal";

const PRESETS = [
  { key: "this_week", label: "This Week" },
  { key: "last_week", label: "Last Week" },
  { key: "today", label: "Today" },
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

interface PerfResponse {
  range: { from: string; to: string; label: string };
  recruiters: RecruiterPerformanceSummary[];
  totals: {
    sourced: number;
    toBeInterviewed: number;
    interviewed: number;
    toBeJoined: number;
    joined: number;
    billed: number;
    assignedTarget: number;
    achieved: number;
    remaining: number;
    targetAchievementPct: number | null;
    recruitmentConversionPct: number | null;
  };
  options: {
    recruiters: Array<{ id: string; name: string; employeeCode: string }>;
    clients: Array<{ id: string; name: string }>;
    jobs: Array<{ id: string; jobCode: string; title: string; clientId: string }>;
  };
}

function calcStrikeRate(joined: number, interviewed: number): number {
  if (interviewed <= 0) return 0;
  return Math.round((joined / interviewed) * 1000) / 10;
}

export function ManagerPerformanceClient({ userRole }: { userRole: string }) {
  // Active filters (default: today)
  const [preset, setPreset] = useState("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [recruiterId, setRecruiterId] = useState("");
  const [clientId, setClientId] = useState("");
  const [jobId, setJobId] = useState("");

  // Consolidated Filter Dropdown draft state
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftPreset, setDraftPreset] = useState("today");
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [draftRecruiterId, setDraftRecruiterId] = useState("");
  const [draftClientId, setDraftClientId] = useState("");
  const [draftJobId, setDraftJobId] = useState("");

  const [data, setData] = useState<PerfResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedRecruiter, setSelectedRecruiter] =
    useState<RecruiterPerformanceSummary | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const [cardRecruiterFilter, setCardRecruiterFilter] = useState<string>("TOP_3");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ scope: "team", preset });
      if (preset === "custom" && customFrom && customTo) {
        qs.set("from", customFrom);
        qs.set("to", customTo);
      }
      if (recruiterId) qs.set("recruiterId", recruiterId);
      if (clientId) qs.set("clientId", clientId);
      if (jobId) qs.set("jobId", jobId);

      const res = await fetch(`/api/performance?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) setData(json);
    } finally {
      setLoading(false);
    }
  }, [preset, customFrom, customTo, recruiterId, clientId, jobId]);

  useEffect(() => {
    if (preset === "custom" && (!customFrom || !customTo)) return;
    loadData();
  }, [loadData, preset, customFrom, customTo]);

  // Rank recruiters highest performer first (Target Achievement % -> Joined -> Sourced -> Strike Rate)
  const rankedRecruiters = useMemo(() => {
    const list = (data?.recruiters || []).map((r) => ({
      ...r,
      strikeRatePct: calcStrikeRate(r.joined, r.interviewed),
    }));
    return list.sort((a, b) => {
      const pctA = a.targetAchievementPct ?? -1;
      const pctB = b.targetAchievementPct ?? -1;
      if (pctB !== pctA) return pctB - pctA;
      if (b.joined !== a.joined) return b.joined - a.joined;
      if (b.achieved !== a.achieved) return b.achieved - a.achieved;
      return b.strikeRatePct - a.strikeRatePct;
    });
  }, [data?.recruiters]);

  const teamStrikeRate = useMemo(
    () => calcStrikeRate(data?.totals.joined ?? 0, data?.totals.interviewed ?? 0),
    [data?.totals.joined, data?.totals.interviewed]
  );

  const activeFilterCount = [
    preset !== "this_week",
    Boolean(recruiterId),
    Boolean(clientId),
    Boolean(jobId),
  ].filter(Boolean).length;

  const activePresetLabel =
    preset === "custom"
      ? `${customFrom} → ${customTo}`
      : PRESETS.find((p) => p.key === preset)?.label || "This Week";

  const handleExport = async (format: "xlsx" | "csv") => {
    const res = await fetch("/api/reports/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "recruiter_performance",
        format,
        dateFrom: data?.range.from,
        dateTo: data?.range.to,
      }),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stanco_recruiter_performance_${data?.range.from || "report"}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header with Consolidated Filter Dropdown BEFORE Excel */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stanco-navy dark:text-white flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-stanco-gold" />
            Recruiter Performance Monitor
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Head-to-head recruiter leaderboard, achieved targets, strike rates &amp; client conversion
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Consolidated Filter Dropdown BEFORE Excel */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setDraftPreset(preset);
                setDraftFrom(customFrom);
                setDraftTo(customTo);
                setDraftRecruiterId(recruiterId);
                setDraftClientId(clientId);
                setDraftJobId(jobId);
                setFilterOpen((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
                activeFilterCount > 0 || filterOpen
                  ? "bg-[#102840] text-white border-[#102840]"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#FFCB05]"
              }`}
            >
              <Filter className="w-3.5 h-3.5 text-[#FFCB05]" />
              <span>Filter: {activePresetLabel}</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#FFCB05] text-[#102840] text-[10px] font-extrabold">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {filterOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-4 z-50 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                  <span className="text-xs font-extrabold uppercase tracking-wider">
                    Performance Filters
                  </span>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(false)}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      Timeline Preset (incl. Q1–Q4)
                    </label>
                    <select
                      value={draftPreset}
                      onChange={(e) => setDraftPreset(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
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
                          className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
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
                          className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      Recruiter
                    </label>
                    <select
                      value={draftRecruiterId}
                      onChange={(e) => setDraftRecruiterId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="">All Authorized Recruiters</option>
                      {(data?.options.recruiters || []).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.employeeCode})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Client</label>
                    <select
                      value={draftClientId}
                      onChange={(e) => {
                        setDraftClientId(e.target.value);
                        setDraftJobId("");
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="">All Clients</option>
                      {(data?.options.clients || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      Job Requirement
                    </label>
                    <select
                      value={draftJobId}
                      onChange={(e) => setDraftJobId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="">All Job Requirements</option>
                      {(data?.options.jobs || [])
                        .filter((j) => !draftClientId || j.clientId === draftClientId)
                        .map((j) => (
                          <option key={j.id} value={j.id}>
                            {j.jobCode} · {j.title}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => {
                      setPreset("today");
                      setCustomFrom("");
                      setCustomTo("");
                      setRecruiterId("");
                      setClientId("");
                      setJobId("");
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
                      setRecruiterId(draftRecruiterId);
                      setClientId(draftClientId);
                      setJobId(draftJobId);
                      setFilterOpen(false);
                    }}
                    className="px-4 py-1.5 text-xs font-bold rounded-lg bg-[#FFCB05] text-[#102840]"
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
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport("csv")}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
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
          Loading recruiter performance analytics...
        </div>
      ) : (
        <>
          {/* Dynamic STANCO Outline-Border Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {[
              {
                label: "Sourced",
                value: data?.totals.sourced ?? 0,
                border: "border-2 border-[#102840] dark:border-[#FFCB05]/70",
                tone: "text-[#102840] dark:text-white",
              },
              {
                label: "Interviewed",
                value: data?.totals.interviewed ?? 0,
                border: "border-2 border-[#FFCB05]",
                tone: "text-[#102840] dark:text-[#FFCB05]",
              },
              {
                label: "Selected",
                value: data?.totals.toBeJoined ?? 0,
                border: "border-2 border-[#102840] dark:border-[#FFCB05]/70",
                tone: "text-[#102840] dark:text-white",
              },
              {
                label: "Joined",
                value: data?.totals.joined ?? 0,
                border: "border-2 border-[#FFCB05]",
                tone: "text-[#102840] dark:text-[#FFCB05]",
              },
              {
                label: "Billed",
                value: data?.totals.billed ?? 0,
                border: "border-2 border-[#102840] dark:border-[#FFCB05]/70",
                tone: "text-[#102840] dark:text-white",
              },
              {
                label: "Achieved",
                value: `${data?.totals.achieved ?? 0}/${data?.totals.assignedTarget ?? 0}`,
                border: "border-2 border-[#FFCB05]",
                tone: "text-[#102840] dark:text-[#FFCB05]",
              },
              {
                label: "Strike Rate",
                value: `${teamStrikeRate}%`,
                border: "border-2 border-[#102840] dark:border-[#FFCB05]/70",
                tone: "text-[#102840] dark:text-white",
              },
              {
                label: "Conversion",
                value:
                  data?.totals.recruitmentConversionPct !== null &&
                  data?.totals.recruitmentConversionPct !== undefined
                    ? `${data.totals.recruitmentConversionPct}%`
                    : "0%",
                border: "border-2 border-[#FFCB05]",
                tone: "text-[#102840] dark:text-[#FFCB05]",
              },
            ].map((k) => (
              <div
                key={k.label}
                className="rounded-xl bg-white dark:bg-slate-900 px-3 py-2.5 shadow-card hover:shadow-float transition-shadow"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {k.label}
                </div>
                <div className={`text-xl font-extrabold mt-0.5 tabular-nums ${k.tone}`}>
                  {k.value}
                </div>
              </div>
            ))}
          </div>

          {/* Individual Recruiter Performance Showcase Cards (Top 3 Default + Full Text Labels) */}
          {rankedRecruiters.length > 0 && (() => {
            const visibleCards =
              cardRecruiterFilter === "ALL"
                ? rankedRecruiters
                : cardRecruiterFilter === "TOP_3"
                  ? rankedRecruiters.slice(0, 3)
                  : rankedRecruiters.filter((r) => r.recruiterId === cardRecruiterFilter);

            return (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-extrabold text-[#102840] dark:text-white flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-[#FFCB05]" />
                      Individual Recruiter Performance Cards
                    </h2>
                    <span className="text-[11px] text-slate-500 hidden sm:inline">
                      ({visibleCards.length} of {rankedRecruiters.length})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-semibold text-slate-500">
                      Recruiter View:
                    </label>
                    <select
                      value={cardRecruiterFilter}
                      onChange={(e) => setCardRecruiterFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 cursor-pointer"
                    >
                      <option value="TOP_3">Top 3 Recruiters</option>
                      <option value="ALL">All Recruiters ({rankedRecruiters.length})</option>
                      {rankedRecruiters.map((rec, i) => (
                        <option key={rec.recruiterId} value={rec.recruiterId}>
                          #{i + 1} {rec.fullName} ({rec.employeeCode})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div
                  className={`grid gap-3 ${
                    visibleCards.length === 1
                      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                      : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                  }`}
                >
                  {visibleCards.map((r) => {
                    const rankIdx = rankedRecruiters.findIndex((x) => x.recruiterId === r.recruiterId);
                    const initials = r.fullName
                      .split(" ")
                      .map((p) => p[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase();
                    const pct = Math.min(100, Math.max(0, r.targetAchievementPct ?? 0));
                    const radius = 17;
                    const circumference = 2 * Math.PI * radius;
                    const dashOffset = circumference - (pct / 100) * circumference;
                    const isTop = rankIdx === 0;

                    return (
                      <div
                        key={r.recruiterId}
                        onClick={() => setSelectedRecruiter(r)}
                        className="group rounded-2xl bg-white dark:bg-slate-900 p-3 shadow-card hover:shadow-float transition-all cursor-pointer space-y-2"
                      >
                        {/* Compact Top Row: Avatar + Name + Circular SVG Gauge */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative w-9 h-9 rounded-xl bg-[#102840] text-[#FFCB05] font-extrabold text-xs flex items-center justify-center overflow-hidden shrink-0 border-2 border-[#FFCB05]">
                              {!failedAvatars[r.userId] ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={`/api/profile/avatar?userId=${r.userId}`}
                                  alt={r.fullName}
                                  onError={() =>
                                    setFailedAvatars((prev) => ({ ...prev, [r.userId]: true }))
                                  }
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span>{initials}</span>
                              )}
                              <span
                                className={`absolute -bottom-0.5 -right-0.5 px-1 py-0 rounded-tl-md text-[8px] font-extrabold ${
                                  isTop
                                    ? "bg-[#FFCB05] text-[#102840]"
                                    : "bg-[#102840] text-white"
                                }`}
                              >
                                #{rankIdx + 1}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <div className="font-extrabold text-xs text-[#102840] dark:text-white leading-snug break-words">
                                {r.fullName}
                              </div>
                              <div className="text-[10px] text-slate-500 leading-snug break-words">
                                {r.employeeCode} · {r.teamName}
                              </div>
                            </div>
                          </div>

                          {/* Compact Circular Target Achievement Gauge */}
                          <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
                            <svg className="w-10 h-10 -rotate-90" viewBox="0 0 44 44">
                              <circle
                                cx="22"
                                cy="22"
                                r={radius}
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="4"
                                className="text-slate-200 dark:text-slate-800"
                              />
                              <circle
                                cx="22"
                                cy="22"
                                r={radius}
                                fill="none"
                                stroke="#FFCB05"
                                strokeWidth="4"
                                strokeLinecap="round"
                                strokeDasharray={circumference}
                                strokeDashoffset={dashOffset}
                              />
                            </svg>
                            <span className="absolute text-[9.5px] font-extrabold text-[#102840] dark:text-[#FFCB05] tabular-nums">
                              {r.targetAchievementPct !== null ? `${Math.round(r.targetAchievementPct)}%` : "—"}
                            </span>
                          </div>
                        </div>

                        {/* Compact Key Highlights */}
                        <div className="grid grid-cols-3 gap-1.5 text-center">
                          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 px-1.5 py-1.5 border border-slate-200/70 dark:border-slate-700">
                            <div className="text-[9px] font-bold uppercase text-slate-500">Achieved</div>
                            <div className="text-xs font-extrabold text-[#102840] dark:text-white tabular-nums">
                              {r.achieved}/{r.assignedTarget}
                            </div>
                          </div>
                          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 px-1.5 py-1.5 border border-slate-200/70 dark:border-slate-700">
                            <div className="text-[9px] font-bold uppercase text-slate-500">Strike Rate</div>
                            <div className="text-xs font-extrabold text-[#102840] dark:text-[#FFCB05] tabular-nums">
                              {r.strikeRatePct}%
                            </div>
                          </div>
                          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 px-1.5 py-1.5 border border-slate-200/70 dark:border-slate-700">
                            <div className="text-[9px] font-bold uppercase text-slate-500">Conversion</div>
                            <div className="text-xs font-extrabold text-[#102840] dark:text-white tabular-nums">
                              {r.recruitmentConversionPct !== null ? `${r.recruitmentConversionPct}%` : "0%"}
                            </div>
                          </div>
                        </div>

                        {/* Full-Text 5-Stage Funnel Strip */}
                        <div className="grid grid-cols-5 gap-1 pt-1.5 border-t border-slate-100 dark:border-slate-800 text-center text-[10px]">
                          <div>
                            <div className="font-extrabold text-[#102840] dark:text-white tabular-nums">{r.sourced}</div>
                            <div className="text-slate-500 text-[9.5px] font-medium">Sourced</div>
                          </div>
                          <div>
                            <div className="font-extrabold text-[#102840] dark:text-white tabular-nums">{r.interviewed}</div>
                            <div className="text-slate-500 text-[9.5px] font-medium">Interviewed</div>
                          </div>
                          <div>
                            <div className="font-extrabold text-[#102840] dark:text-white tabular-nums">{r.toBeJoined}</div>
                            <div className="text-slate-500 text-[9.5px] font-medium">Selected</div>
                          </div>
                          <div>
                            <div className="font-extrabold text-[#102840] dark:text-[#FFCB05] tabular-nums">{r.joined}</div>
                            <div className="text-slate-500 text-[9.5px] font-medium">Joined</div>
                          </div>
                          <div>
                            <div className="font-extrabold text-[#102840] dark:text-[#FFCB05] tabular-nums">{r.billed}</div>
                            <div className="text-slate-500 text-[9.5px] font-medium">Billed</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Ranked Recruiter Performance Breakdown (Highest Performer on Top) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-stanco-navy dark:text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#FFCB05]" />
                Recruiter Performance Leaderboard ({rankedRecruiters.length})
              </h2>
              <span className="text-xs text-slate-500">
                Ranked highest performer first · Click Inspect for daily &amp; client breakdown
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#102840] text-white">
                  <tr>
                    <th className="px-3 py-2.5 text-center font-bold">Rank</th>
                    <th className="px-3 py-2.5 text-left font-bold">Recruiter</th>
                    <th className="px-3 py-2.5 text-right font-bold">Target</th>
                    <th className="px-3 py-2.5 text-right font-bold">Achieved</th>
                    <th className="px-3 py-2.5 text-right font-bold">Target %</th>
                    <th className="px-3 py-2.5 text-right font-bold">Interviewed</th>
                    <th className="px-3 py-2.5 text-right font-bold">Selected</th>
                    <th className="px-3 py-2.5 text-right font-bold">Joined</th>
                    <th className="px-3 py-2.5 text-right font-bold">Billed</th>
                    <th className="px-3 py-2.5 text-right font-bold">Strike Rate</th>
                    <th className="px-3 py-2.5 text-right font-bold">Conversion</th>
                    <th className="px-3 py-2.5 text-center font-bold">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rankedRecruiters.slice(0, 10).map((r, idx) => (
                    <tr
                      key={r.recruiterId}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                        idx === 0 ? "bg-amber-50/40 dark:bg-amber-950/15" : ""
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center">
                        {idx === 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFCB05] text-[#102840] font-extrabold text-[11px]">
                            <Award className="w-3 h-3" /> #1
                          </span>
                        ) : (
                          <span className="font-mono font-bold text-slate-500">#{idx + 1}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-slate-800 dark:text-slate-100">{r.fullName}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.employeeCode} · {r.teamName}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">
                        {r.assignedTarget}
                      </td>
                      <td className="px-3 py-2.5 text-right font-extrabold text-[#102840] dark:text-white tabular-nums">
                        {r.achieved}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-stanco-navy dark:text-stanco-gold tabular-nums">
                        {r.targetAchievementPct !== null ? `${r.targetAchievementPct}%` : "N/A"}
                      </td>
                      <td className="px-3 py-2.5 text-right text-sky-600 tabular-nums">
                        {r.interviewed}
                      </td>
                      <td className="px-3 py-2.5 text-right text-indigo-600 tabular-nums">
                        {r.toBeJoined}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-emerald-600 tabular-nums">
                        {r.joined}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-amber-600 tabular-nums">
                        {r.billed}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-violet-600 dark:text-violet-400 tabular-nums">
                        {r.strikeRatePct}%
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-emerald-600 tabular-nums">
                        {r.recruitmentConversionPct !== null ? `${r.recruitmentConversionPct}%` : "0%"}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedRecruiter(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-[#102840] hover:text-white transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Recruiter Detail Drawer */}
      {selectedRecruiter && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 h-full overflow-y-auto shadow-2xl border-l border-slate-200 dark:border-slate-700 flex flex-col">
            <div className="px-5 py-4 bg-[#102840] text-white flex items-center justify-between sticky top-0 z-10">
              <div>
                <h2 className="text-base font-extrabold">{selectedRecruiter.fullName}</h2>
                <p className="text-xs text-slate-300">
                  {selectedRecruiter.employeeCode} · {selectedRecruiter.teamName} · {selectedRecruiter.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecruiter(null)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 flex-1">
              {/* Stage Distribution */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                {[
                  { label: "Sourced", val: selectedRecruiter.sourced },
                  { label: "To Be Int.", val: selectedRecruiter.toBeInterviewed },
                  { label: "Interviewed", val: selectedRecruiter.interviewed },
                  { label: "Selected", val: selectedRecruiter.toBeJoined },
                  { label: "Joined", val: selectedRecruiter.joined },
                  { label: "Billed", val: selectedRecruiter.billed },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700"
                  >
                    <div className="text-[10px] font-bold text-slate-500">{s.label}</div>
                    <div className="text-lg font-extrabold text-stanco-navy dark:text-white">{s.val}</div>
                  </div>
                ))}
              </div>

              {/* Client-wise Sourcing & Joining Conversion */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Client-Wise Sourcing &amp; Joining Conversion
                </h3>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800">
                      <tr>
                        <th className="px-3 py-2 text-left">Client</th>
                        <th className="px-3 py-2 text-right">Sourced</th>
                        <th className="px-3 py-2 text-right">Selected</th>
                        <th className="px-3 py-2 text-right">Joined</th>
                        <th className="px-3 py-2 text-right">Conversion %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedRecruiter.clientBreakdown.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3 py-4 text-center text-slate-400">
                            No client activity in selected period.
                          </td>
                        </tr>
                      ) : (
                        selectedRecruiter.clientBreakdown.map((c) => (
                          <tr key={c.clientId}>
                            <td className="px-3 py-2 font-semibold">{c.clientName}</td>
                            <td className="px-3 py-2 text-right">{c.sourced}</td>
                            <td className="px-3 py-2 text-right text-indigo-600">{c.toBeJoined}</td>
                            <td className="px-3 py-2 text-right text-emerald-600 font-semibold">{c.joined}</td>
                            <td className="px-3 py-2 text-right font-bold">
                              {c.conversionPct !== null ? `${c.conversionPct}%` : "0%"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Daily Breakdown */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Date-Wise Activity Breakdown
                </h3>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden max-h-60 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 text-left">Date</th>
                        <th className="px-3 py-2 text-right">Sourced</th>
                        <th className="px-3 py-2 text-right">Interviewed</th>
                        <th className="px-3 py-2 text-right">Joined</th>
                        <th className="px-3 py-2 text-right">Billed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedRecruiter.dailyRows.map((d) => (
                        <tr key={d.date}>
                          <td className="px-3 py-1.5 font-mono">{d.date}</td>
                          <td className="px-3 py-1.5 text-right font-semibold">{d.sourced}</td>
                          <td className="px-3 py-1.5 text-right">{d.interviewed}</td>
                          <td className="px-3 py-1.5 text-right text-emerald-600">{d.joined}</td>
                          <td className="px-3 py-1.5 text-right text-amber-600">{d.billed}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Target History */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-stanco-gold" />
                  Assigned Target History
                </h3>
                <div className="space-y-1.5">
                  {selectedRecruiter.targetHistory.length === 0 ? (
                    <p className="text-xs text-slate-400">No historical target records found.</p>
                  ) : (
                    selectedRecruiter.targetHistory.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs"
                      >
                        <span className="font-semibold">
                          {t.periodType} · {t.targetDate}
                        </span>
                        <span>
                          Sourcing: <strong>{t.sourcingTarget}</strong> · Interview:{" "}
                          <strong>{t.interviewTarget}</strong> · Selection:{" "}
                          <strong>{t.selectionTarget}</strong>
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ReportBuilderModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        defaultSource="recruiter_performance"
        userRole={userRole}
      />
    </div>
  );
}
