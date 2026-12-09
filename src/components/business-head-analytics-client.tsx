"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  GitCompare,
  Layers,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BusinessHeadAnalyticsData } from "@/lib/business-head-analytics";
import { cn } from "@/lib/utils";
import { Card, EmptyState, StatusBadge } from "./ui/primitives";

export type AnalyticsSection =
  | "overall"
  | "clients"
  | "recruiters"
  | "monitor"
  | "daily-joining"
  | "targets"
  | "comparison";

const SECTION_META: Record<
  AnalyticsSection,
  { title: string; subtitle: string; path: string; badge: string }
> = {
  overall: {
    title: "Overall Staffing Performance",
    subtitle: "Executive command view of lifecycle conversion, trends & client mix",
    path: "/business-head/analytics",
    badge: "Executive BI",
  },
  clients: {
    title: "Client-Wise Performance",
    subtitle: "Comparative sourcing, fulfilment progress & joining conversion by client",
    path: "/business-head/analytics/clients",
    badge: "Client Intelligence",
  },
  recruiters: {
    title: "Recruiter-Wise Performance",
    subtitle: "Organization-wide recruiter productivity, ranking & target attainment",
    path: "/business-head/analytics/recruiters",
    badge: "Team Productivity",
  },
  monitor: {
    title: "Recruiter Performance Monitor",
    subtitle: "Individual recruiter daily telemetry, targets & recent recruitment activity",
    path: "/business-head/analytics/monitor",
    badge: "Individual Telemetry",
  },
  "daily-joining": {
    title: "Daily Joining Reports",
    subtitle: "Real-time onboarding tracker, activity heatmap & upcoming DOJ schedule",
    path: "/business-head/analytics/daily-joining",
    badge: "Onboarding Feed",
  },
  targets: {
    title: "Target Achievement",
    subtitle: "Sourcing quota attainment vs recruitment conversion across the organization",
    path: "/business-head/analytics/targets",
    badge: "Quota Governance",
  },
  comparison: {
    title: "Performance Comparison",
    subtitle: "Consistent-period benchmarks across recruiters, clients, departments & periods",
    path: "/business-head/analytics/comparison",
    badge: "Benchmarking",
  },
};

const PIE_COLORS = ["#102840", "#FFCB05", "#0284C7", "#10B981", "#6366F1", "#F59E0B", "#64748B"];

function deltaPct(curr: number, prev: number): { text: string; positive: boolean } {
  if (prev === 0 && curr === 0) return { text: "0%", positive: true };
  if (prev === 0) return { text: "+100%", positive: true };
  const pct = Math.round(((curr - prev) / prev) * 100);
  return { text: `${pct >= 0 ? "+" : ""}${pct}%`, positive: pct >= 0 };
}

function ExecKpiCard({
  label,
  value,
  subtext,
  delta,
  icon,
  accent = "navy",
}: {
  label: string;
  value: string | number;
  subtext?: string;
  delta?: { text: string; positive: boolean };
  icon: React.ReactNode;
  accent?: "navy" | "gold" | "emerald" | "sky" | "amber" | "rose";
}) {
  const iconBg: Record<string, string> = {
    navy: "bg-[#102840]/10 text-[#102840] dark:bg-[#FFCB05]/15 dark:text-[#FFCB05]",
    gold: "bg-[#FFCB05]/20 text-[#9A7800] dark:bg-[#FFCB05]/20 dark:text-[#FFCB05]",
    emerald: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    sky: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
    amber: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    rose: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  };
  return (
    <div className="rounded-2xl bg-card p-4 shadow-card hover:shadow-float transition-shadow duration-200 flex flex-col justify-between gap-2">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground leading-snug">
          {label}
        </span>
        <div className={cn("w-8 h-8 rounded-xl flex items-center justify-center shrink-0", iconBg[accent])}>
          {icon}
        </div>
      </div>
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="text-2xl font-extrabold font-heading tabular-nums text-foreground leading-none">
            {value}
          </div>
          {subtext && (
            <div className="text-[11px] text-muted-foreground mt-1 leading-snug">{subtext}</div>
          )}
        </div>
        {delta && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0",
              delta.positive
                ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/12 text-rose-700 dark:text-rose-300"
            )}
          >
            {delta.positive ? (
              <ArrowUpRight className="w-3 h-3" />
            ) : (
              <ArrowDownRight className="w-3 h-3" />
            )}
            {delta.text}
          </span>
        )}
      </div>
    </div>
  );
}

function ProgressBar({ pct }: { pct: number }) {
  const clamped = Math.min(100, Math.max(0, pct));
  const color =
    pct >= 100
      ? "bg-emerald-500"
      : pct >= 70
        ? "bg-[#FFCB05]"
        : "bg-[#102840] dark:bg-sky-400";
  return (
    <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
      <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${clamped}%` }} />
    </div>
  );
}

export function BusinessHeadAnalyticsClient({
  userName,
  section,
  data,
}: {
  userName: string;
  section: AnalyticsSection;
  data: BusinessHeadAnalyticsData;
}) {
  const router = useRouter();
  const meta = SECTION_META[section];
  const {
    startDate,
    endDate,
    prevStartDate,
    prevEndDate,
    activePreset,
    selectedYear,
    overview,
    previousOverview,
    channelBreakdown,
    managerPerformance,
    clientPerformance,
    recruiterPerformance,
    dailyTrend,
    monthlyTrend,
    joiningSummary,
    upcomingJoiners,
    departments,
    dailyJoining,
    recentJoiners,
  } = data;

  // Global Consolidated Filter State
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftPreset, setDraftPreset] = useState(activePreset || "today");
  const [draftYear, setDraftYear] = useState(selectedYear);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);

  const [clientFilter, setClientFilter] = useState("");
  const [recruiterFilter, setRecruiterFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [draftClientFilter, setDraftClientFilter] = useState("");
  const [draftRecruiterFilter, setDraftRecruiterFilter] = useState("");
  const [draftDepartmentFilter, setDraftDepartmentFilter] = useState("");

  // Interactive drill-down & section states
  const [selectedClient, setSelectedClient] =
    useState<BusinessHeadAnalyticsData["clientPerformance"][number] | null>(null);
  const [monitorRecruiterId, setMonitorRecruiterId] = useState<string>(
    recruiterPerformance[0]?.id || ""
  );
  const [compareMode, setCompareMode] = useState<"periods" | "recruiters" | "clients">(
    "periods"
  );
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});

  const currentYear = new Date().getFullYear();
  const years = [currentYear - 1, currentYear, currentYear + 1];

  // Apply filtered slices across all views
  const filteredClients = useMemo(() => {
    return clientPerformance.filter((c) => {
      if (clientFilter && c.id !== clientFilter) return false;
      if (departmentFilter && c.department !== departmentFilter) return false;
      if (recruiterFilter) {
        const recName = recruiterPerformance.find((r) => r.id === recruiterFilter)?.name;
        if (recName && !c.assignedRecruiters.includes(recName)) return false;
      }
      return true;
    });
  }, [clientPerformance, clientFilter, departmentFilter, recruiterFilter, recruiterPerformance]);

  const filteredRecruiters = useMemo(() => {
    return recruiterPerformance
      .filter((r) => {
        if (recruiterFilter && r.id !== recruiterFilter) return false;
        if (departmentFilter && r.department !== departmentFilter) return false;
        if (clientFilter) {
          const cl = clientPerformance.find((c) => c.id === clientFilter);
          if (cl && !cl.assignedRecruiters.includes(r.name)) return false;
        }
        return true;
      })
      .sort((a, b) => b.sourced - a.sourced || b.joined - a.joined);
  }, [recruiterPerformance, recruiterFilter, departmentFilter, clientFilter, clientPerformance]);

  const filteredManagers = useMemo(() => {
    return managerPerformance.filter((m) => {
      if (departmentFilter && m.department !== departmentFilter) return false;
      return true;
    });
  }, [managerPerformance, departmentFilter]);

  const filteredRecentJoiners = useMemo(() => {
    return recentJoiners.filter((j) => {
      if (clientFilter && j.clientId !== clientFilter) return false;
      if (recruiterFilter && j.recruiterId !== recruiterFilter) return false;
      return true;
    });
  }, [recentJoiners, clientFilter, recruiterFilter]);

  const filteredUpcomingJoiners = useMemo(() => {
    return upcomingJoiners.filter((j) => {
      if (clientFilter && j.clientId !== clientFilter) return false;
      if (recruiterFilter && j.recruiterId !== recruiterFilter) return false;
      return true;
    });
  }, [upcomingJoiners, clientFilter, recruiterFilter]);

  const hasDimensionFilter = Boolean(clientFilter || recruiterFilter || departmentFilter);

  // Dynamically recompute headline KPIs when Client / Recruiter / Department filters are active
  const dynamicOverview = useMemo(() => {
    if (!hasDimensionFilter) return overview;
    const baseList = clientFilter ? filteredClients : filteredRecruiters;
    const sourced = baseList.reduce((s, x) => s + x.sourced, 0);
    const interviewed = baseList.reduce((s, x) => s + x.interviews, 0);
    const toBeJoined = baseList.reduce((s, x) => s + x.toBeJoined, 0);
    const joined = baseList.reduce((s, x) => s + x.joined, 0);
    const billed = baseList.reduce((s, x) => s + x.billed, 0);
    const totalTarget = filteredRecruiters.reduce((s, r) => s + r.target, 0);
    const totalOpenings = filteredClients.reduce((s, c) => s + c.openings, 0);
    const openReqsCount = filteredClients.reduce((s, c) => s + c.openReqsCount, 0);
    return {
      ...overview,
      sourced,
      interviewed,
      toBeJoined,
      joined,
      billed,
      totalTarget,
      totalOpenings,
      openReqsCount,
      activeClients: filteredClients.filter((c) => c.status !== "CLOSED").length,
      targetAchievementPct: totalTarget > 0 ? Math.round((sourced / totalTarget) * 1000) / 10 : 0,
      joinConversionPct: sourced > 0 ? Math.round((joined / sourced) * 1000) / 10 : 0,
      fillRatePct: totalOpenings > 0 ? Math.min(100, Math.round((joined / totalOpenings) * 1000) / 10) : 0,
    };
  }, [hasDimensionFilter, overview, clientFilter, filteredClients, filteredRecruiters]);

  // Funnel stages for Overall Staffing Performance
  const funnelStages = useMemo(() => {
    const maxVal = Math.max(1, dynamicOverview.sourced);
    return [
      { label: "Sourced", count: dynamicOverview.sourced, pct: 100, color: "bg-[#102840]" },
      {
        label: "Interviewed",
        count: dynamicOverview.interviewed,
        pct: Math.round((dynamicOverview.interviewed / maxVal) * 100),
        color: "bg-sky-600",
      },
      {
        label: "To Be Joined",
        count: dynamicOverview.toBeJoined,
        pct: Math.round((dynamicOverview.toBeJoined / maxVal) * 100),
        color: "bg-indigo-600",
      },
      {
        label: "Joined",
        count: dynamicOverview.joined,
        pct: Math.round((dynamicOverview.joined / maxVal) * 100),
        color: "bg-emerald-600",
      },
      {
        label: "Billed",
        count: dynamicOverview.billed,
        pct: Math.round((dynamicOverview.billed / maxVal) * 100),
        color: "bg-[#FFCB05]",
      },
    ];
  }, [dynamicOverview]);

  // Client contribution donut data
  const clientDonutData = useMemo(() => {
    const active = [...filteredClients]
      .sort((a, b) => b.sourced - a.sourced || b.openings - a.openings)
      .slice(0, 6);
    return active.map((c) => ({
      name: c.name,
      value: c.sourced > 0 ? c.sourced : c.openings,
    }));
  }, [filteredClients]);

  // Target achievement distribution donut
  const targetDistData = useMemo(() => {
    const meeting = filteredRecruiters.filter((r) => r.achievementPct >= 100).length;
    const onTrack = filteredRecruiters.filter((r) => r.achievementPct >= 70 && r.achievementPct < 100).length;
    const below = filteredRecruiters.filter((r) => r.achievementPct < 70).length;
    return [
      { name: "Meeting Target (≥100%)", value: meeting },
      { name: "On Track (70–99%)", value: onTrack },
      { name: "Below Target (<70%)", value: below },
    ].filter((d) => d.value > 0);
  }, [filteredRecruiters]);

  // Client-wise joining distribution donut (for Daily Joining Reports)
  const clientJoiningDonut = useMemo(() => {
    const map = new Map<string, number>();
    for (const j of filteredRecentJoiners) {
      map.set(j.clientName, (map.get(j.clientName) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [filteredRecentJoiners]);

  // Active monitor recruiter
  const monitoredRecruiter = useMemo(() => {
    return (
      filteredRecruiters.find((r) => r.id === monitorRecruiterId) ||
      filteredRecruiters[0] ||
      recruiterPerformance[0] ||
      null
    );
  }, [filteredRecruiters, monitorRecruiterId, recruiterPerformance]);

  // Global Filter Handlers
  const handleApplyGlobalFilters = () => {
    setClientFilter(draftClientFilter);
    setRecruiterFilter(draftRecruiterFilter);
    setDepartmentFilter(draftDepartmentFilter);
    if (draftRecruiterFilter) setMonitorRecruiterId(draftRecruiterFilter);
    setFilterOpen(false);

    const periodChanged =
      draftPreset !== (activePreset || "today") ||
      draftYear !== selectedYear ||
      (draftPreset === "custom" && (draftStart !== startDate || draftEnd !== endDate));

    if (periodChanged) {
      const params = new URLSearchParams();
      params.set("year", String(draftYear));
      if (draftPreset === "custom" && draftStart && draftEnd) {
        params.set("start_date", draftStart);
        params.set("end_date", draftEnd);
      } else if (draftPreset && draftPreset !== "custom") {
        params.set("preset", draftPreset);
      }
      router.push(`${meta.path}?${params.toString()}`);
    }
  };

  const handleClearAllFilters = () => {
    setClientFilter("");
    setRecruiterFilter("");
    setDepartmentFilter("");
    setDraftClientFilter("");
    setDraftRecruiterFilter("");
    setDraftDepartmentFilter("");
    setDraftPreset("today");
    setDraftYear(currentYear);
    setFilterOpen(false);
    router.push(meta.path);
  };

  // Export CSV reflecting active filters & current section
  const handleExportReport = () => {
    let headers: string[] = [];
    let rows: Array<Array<string | number>> = [];

    if (section === "clients") {
      headers = ["Client", "Location", "Open Reqs", "Openings", "Sourced", "Interviewed", "To Be Joined", "Joined", "Billed", "Conversion %", "Fill Rate %"];
      rows = filteredClients.map((c) => [
        c.name,
        c.location,
        c.openReqsCount,
        c.openings,
        c.sourced,
        c.interviews,
        c.toBeJoined,
        c.joined,
        c.billed,
        `${c.joinConversionPct}%`,
        `${c.fillRatePct}%`,
      ]);
    } else if (section === "recruiters" || section === "targets") {
      headers = ["Recruiter", "Code", "Department", "Target", "Sourced", "Interviewed", "Joined", "Billed", "Achievement %", "Conversion %"];
      rows = filteredRecruiters.map((r) => [
        r.name,
        r.employeeCode,
        r.department,
        r.target,
        r.sourced,
        r.interviews,
        r.joined,
        r.billed,
        `${r.achievementPct}%`,
        `${r.joinRatePct}%`,
      ]);
    } else if (section === "daily-joining") {
      headers = ["Candidate", "Code", "Client", "Job Requirement", "Recruiter", "Expected DOJ", "Actual DOJ", "Status"];
      rows = filteredRecentJoiners.map((j) => [
        j.fullName,
        j.candidateCode,
        j.clientName,
        j.jobTitle,
        j.recruiterName,
        j.expectedDoj,
        j.joinedDate,
        j.status,
      ]);
    } else {
      headers = ["Metric", "Current Period", "Previous Period"];
      rows = [
        ["Sourced", dynamicOverview.sourced, previousOverview.sourced],
        ["Interviewed", dynamicOverview.interviewed, previousOverview.interviewed],
        ["To Be Joined", dynamicOverview.toBeJoined, previousOverview.toBeJoined],
        ["Joined", dynamicOverview.joined, previousOverview.joined],
        ["Billed", dynamicOverview.billed, previousOverview.billed],
      ];
    }

    const csv = [headers, ...rows]
      .map((line) => line.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stanco_${section}_${startDate}_to_${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeFilterCount =
    (clientFilter ? 1 : 0) +
    (recruiterFilter ? 1 : 0) +
    (departmentFilter ? 1 : 0);

  const periodComparisonChartData = [
    { metric: "Sourced", Current: dynamicOverview.sourced, Previous: previousOverview.sourced },
    { metric: "Interviewed", Current: dynamicOverview.interviewed, Previous: previousOverview.interviewed },
    { metric: "To Be Joined", Current: dynamicOverview.toBeJoined, Previous: previousOverview.toBeJoined },
    { metric: "Joined", Current: dynamicOverview.joined, Previous: previousOverview.joined },
    { metric: "Billed", Current: dynamicOverview.billed, Previous: previousOverview.billed },
  ];

  const departmentComparisonRows = useMemo(() => {
    return departments.map((dept) => {
      const deptRecs = recruiterPerformance.filter((r) => r.department === dept);
      const sourced = deptRecs.reduce((s, r) => s + r.sourced, 0);
      const interviews = deptRecs.reduce((s, r) => s + r.interviews, 0);
      const joined = deptRecs.reduce((s, r) => s + r.joined, 0);
      const billed = deptRecs.reduce((s, r) => s + r.billed, 0);
      const target = deptRecs.reduce((s, r) => s + r.target, 0);
      return {
        name: dept,
        sourced,
        interviews,
        joined,
        billed,
        target,
        interviewConv: sourced > 0 ? Math.round((interviews / sourced) * 1000) / 10 : 0,
        joinConv: sourced > 0 ? Math.round((joined / sourced) * 1000) / 10 : 0,
        achievementPct: target > 0 ? Math.round((sourced / target) * 1000) / 10 : 0,
      };
    });
  }, [departments, recruiterPerformance]);

  return (
    <div className="space-y-4">
      {/* Executive Header with Single Consolidated Filter Icon & Export Report */}
      <Card className="overflow-visible">
        <div className="bg-[#102840] rounded-2xl px-5 py-4 text-white flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#FFCB05]">
              <span>{meta.badge}</span>
              <span>&middot;</span>
              <span>{userName}</span>
            </div>
            <h2 className="text-xl font-extrabold mt-0.5">{meta.title}</h2>
            <p className="text-xs text-slate-300 mt-0.5">{meta.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Consolidated Single Filter Icon Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDraftPreset(activePreset || "today");
                  setDraftYear(selectedYear);
                  setDraftStart(startDate);
                  setDraftEnd(endDate);
                  setDraftClientFilter(clientFilter);
                  setDraftRecruiterFilter(recruiterFilter);
                  setDraftDepartmentFilter(departmentFilter);
                  setFilterOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 hover:border-[#FFCB05] text-xs font-bold transition cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5 text-[#FFCB05]" />
                <span>Filter</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#FFCB05] text-[#102840] text-[10px] font-extrabold">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {filterOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                    <span className="text-xs font-extrabold uppercase tracking-wider">
                      Analytics Global Filters
                    </span>
                    <button
                      type="button"
                      onClick={() => setFilterOpen(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        Period Preset
                      </label>
                      <select
                        value={draftPreset}
                        onChange={(e) => setDraftPreset(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        <option value="today">Today</option>
                        <option value="this_week">This Week</option>
                        <option value="this_month">This Month</option>
                        <option value="this_quarter">This Quarter</option>
                        <option value="this_year">This Year</option>
                        <option value="q1">Q1 (Jan–Mar)</option>
                        <option value="q2">Q2 (Apr–Jun)</option>
                        <option value="q3">Q3 (Jul–Sep)</option>
                        <option value="q4">Q4 (Oct–Dec)</option>
                        <option value="custom">Custom Date Range</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">Year</label>
                      <select
                        value={draftYear}
                        onChange={(e) => setDraftYear(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        {years.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>

                    {draftPreset === "custom" && (
                      <>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            Start Date
                          </label>
                          <input
                            type="date"
                            value={draftStart}
                            onChange={(e) => setDraftStart(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            End Date
                          </label>
                          <input
                            type="date"
                            value={draftEnd}
                            onChange={(e) => setDraftEnd(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          />
                        </div>
                      </>
                    )}

                    <div className="col-span-2">
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        Client
                      </label>
                      <select
                        value={draftClientFilter}
                        onChange={(e) => setDraftClientFilter(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        <option value="">All Clients</option>
                        {clientPerformance.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        Recruiter
                      </label>
                      <select
                        value={draftRecruiterFilter}
                        onChange={(e) => setDraftRecruiterFilter(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        <option value="">All Recruiters</option>
                        {recruiterPerformance.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        Department
                      </label>
                      <select
                        value={draftDepartmentFilter}
                        onChange={(e) => setDraftDepartmentFilter(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        <option value="">All Departments</option>
                        {departments.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={handleClearAllFilters}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Clear All
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyGlobalFilters}
                      className="px-4 py-1.5 text-xs font-bold rounded-lg bg-[#FFCB05] text-[#102840] hover:bg-amber-400 cursor-pointer"
                    >
                      Apply Filters
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Export Report */}
            <button
              type="button"
              onClick={handleExportReport}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#FFCB05] text-[#102840] hover:bg-amber-400 text-xs font-extrabold transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Report
            </button>
          </div>
        </div>
      </Card>

      {/* Active Filter Chips Strip */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Active Filters:
          </span>
          {clientFilter && (
            <span className="px-2.5 py-1 rounded-full bg-[#102840]/10 dark:bg-[#FFCB05]/15 text-[#102840] dark:text-[#FFCB05] font-semibold">
              Client: {clientPerformance.find((c) => c.id === clientFilter)?.name}
            </span>
          )}
          {recruiterFilter && (
            <span className="px-2.5 py-1 rounded-full bg-[#102840]/10 dark:bg-[#FFCB05]/15 text-[#102840] dark:text-[#FFCB05] font-semibold">
              Recruiter: {recruiterPerformance.find((r) => r.id === recruiterFilter)?.name}
            </span>
          )}
          {departmentFilter && (
            <span className="px-2.5 py-1 rounded-full bg-[#102840]/10 dark:bg-[#FFCB05]/15 text-[#102840] dark:text-[#FFCB05] font-semibold">
              Department: {departmentFilter}
            </span>
          )}
          <button
            type="button"
            onClick={handleClearAllFilters}
            className="text-xs font-bold text-rose-600 hover:underline cursor-pointer ml-1"
          >
            Clear All
          </button>
        </div>
      )}

      {/* ==================== A. OVERALL STAFFING PERFORMANCE ==================== */}
      {section === "overall" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <ExecKpiCard
              label="Total Sourced"
              value={dynamicOverview.sourced}
              delta={deltaPct(dynamicOverview.sourced, previousOverview.sourced)}
              icon={<TrendingUp className="w-4 h-4" />}
              accent="navy"
            />
            <ExecKpiCard
              label="Interviewed"
              value={dynamicOverview.interviewed}
              delta={deltaPct(dynamicOverview.interviewed, previousOverview.interviewed)}
              icon={<Users className="w-4 h-4" />}
              accent="sky"
            />
            <ExecKpiCard
              label="To Be Joined"
              value={dynamicOverview.toBeJoined}
              delta={deltaPct(dynamicOverview.toBeJoined, previousOverview.toBeJoined)}
              icon={<Award className="w-4 h-4" />}
              accent="gold"
            />
            <ExecKpiCard
              label="Joined"
              value={dynamicOverview.joined}
              delta={deltaPct(dynamicOverview.joined, previousOverview.joined)}
              icon={<UserCheck className="w-4 h-4" />}
              accent="emerald"
            />
            <ExecKpiCard
              label="Billed"
              value={dynamicOverview.billed}
              delta={deltaPct(dynamicOverview.billed, previousOverview.billed)}
              icon={<CheckCircle2 className="w-4 h-4" />}
              accent="emerald"
            />
            <ExecKpiCard
              label="Joining Conversion"
              value={`${dynamicOverview.joinConversionPct}%`}
              subtext="Joined / Sourced"
              icon={<Activity className="w-4 h-4" />}
              accent="gold"
            />
            <ExecKpiCard
              label="Active Clients"
              value={dynamicOverview.activeClients}
              subtext="Active accounts"
              icon={<Building2 className="w-4 h-4" />}
              accent="navy"
            />
            <ExecKpiCard
              label="Open Requirements"
              value={dynamicOverview.openReqsCount}
              subtext={`${dynamicOverview.totalOpenings} total openings`}
              icon={<Briefcase className="w-4 h-4" />}
              accent="amber"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Recruitment Lifecycle Funnel */}
            <Card className="lg:col-span-5 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-extrabold text-foreground">Recruitment Lifecycle Funnel</h3>
                <p className="text-xs text-muted-foreground">Stage-by-stage conversion from sourcing to billing</p>
              </div>
              <div className="space-y-2.5 pt-1">
                {funnelStages.map((st, idx) => (
                  <div key={st.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">
                        {idx + 1}. {st.label}
                      </span>
                      <span className="font-extrabold tabular-nums">
                        {st.count}{" "}
                        <span className="text-[11px] font-medium text-muted-foreground">({st.pct}%)</span>
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn("h-full rounded-full transition-all duration-300", st.color)}
                        style={{ width: `${Math.max(st.count > 0 ? 6 : 0, st.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Monthly Sourcing vs Joining AreaChart */}
            <Card className="lg:col-span-7 p-4">
              <div className="mb-2">
                <h3 className="text-sm font-extrabold text-foreground">
                  Monthly Sourcing vs Joining Trend ({selectedYear})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Year-wide staffing velocity across sourcing, joining &amp; billing
                </p>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="navyArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#102840" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#102840" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="goldArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#FFCB05" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#FFCB05" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Area
                      type="monotone"
                      dataKey="sourced"
                      name="Sourced"
                      stroke="#102840"
                      strokeWidth={2}
                      fill="url(#navyArea)"
                    />
                    <Area
                      type="monotone"
                      dataKey="joined"
                      name="Joined"
                      stroke="#E6B600"
                      strokeWidth={2}
                      fill="url(#goldArea)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Client Contribution Donut */}
            <Card className="lg:col-span-5 p-4">
              <h3 className="text-sm font-extrabold text-foreground">Client Contribution Distribution</h3>
              <p className="text-xs text-muted-foreground mb-2">Top active clients by staffing volume</p>
              {clientDonutData.length === 0 ? (
                <EmptyState icon={<Building2 className="w-5 h-5" />} title="No client data" description="Adjust filters to view client contribution." />
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={clientDonutData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={80}
                        paddingAngle={3}
                      >
                        {clientDonutData.map((entry, idx) => (
                          <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            {/* Channel Mix Horizontal Bar Chart */}
            <Card className="lg:col-span-7 p-4">
              <h3 className="text-sm font-extrabold text-foreground">Sourcing Channel Distribution</h3>
              <p className="text-xs text-muted-foreground mb-2">Candidate inflow across active staffing channels</p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={channelBreakdown}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="channel" width={110} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Candidates" fill="#102840" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ==================== B. CLIENT-WISE PERFORMANCE ==================== */}
      {section === "clients" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Ranked Horizontal Bar Chart */}
            <Card className="lg:col-span-7 p-4">
              <h3 className="text-sm font-extrabold text-foreground">
                Ranked Client Sourcing vs Joining
              </h3>
              <p className="text-xs text-muted-foreground mb-2">
                Click any client row below to inspect its detailed breakdown
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[...filteredClients]
                      .sort((a, b) => b.sourced - a.sourced)
                      .slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="sourced" name="Sourced" fill="#102840" radius={[0, 5, 5, 0]} />
                    <Bar dataKey="joined" name="Joined" fill="#10B981" radius={[0, 5, 5, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Client Contribution Donut */}
            <Card className="lg:col-span-5 p-4">
              <h3 className="text-sm font-extrabold text-foreground">Client Contribution Share</h3>
              <p className="text-xs text-muted-foreground mb-2">Share of staffing demand &amp; sourcing</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={clientDonutData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={54}
                      outerRadius={84}
                      paddingAngle={3}
                    >
                      {clientDonutData.map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Client Performance Comparison Table */}
          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-foreground">
                  Client Performance Comparison ({filteredClients.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Click any client row to inspect detailed fulfilment &amp; conversion metrics
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#102840] text-white text-[10.5px] uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3 text-left text-[#FFCB05]">Client</th>
                    <th className="px-3 py-3 text-right">Open Reqs</th>
                    <th className="px-3 py-3 text-right">Sourced</th>
                    <th className="px-3 py-3 text-right">Interviewed</th>
                    <th className="px-3 py-3 text-right">To Be Joined</th>
                    <th className="px-3 py-3 text-right">Joined</th>
                    <th className="px-3 py-3 text-right">Billed</th>
                    <th className="px-3 py-3 text-right">Conversion %</th>
                    <th className="px-4 py-3 text-left w-40">Fulfilment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredClients.length === 0 ? (
                    <tr>
                      <td colSpan={9}>
                        <EmptyState
                          icon={<Building2 className="w-5 h-5" />}
                          title="No clients match filters"
                          description="Try clearing your global filters."
                        />
                      </td>
                    </tr>
                  ) : (
                    filteredClients.slice(0, 10).map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedClient(c)}
                        className="hover:bg-[#FFCB05]/10 cursor-pointer transition"
                      >
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-foreground">{c.name}</div>
                          <div className="text-[11px] text-muted-foreground">{c.location}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                          {c.openReqsCount} <span className="text-muted-foreground">({c.openings})</span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold">{c.sourced}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{c.interviews}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-indigo-600 font-semibold">
                          {c.toBeJoined}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-emerald-600 font-bold">
                          {c.joined}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-amber-600 font-bold">
                          {c.billed}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold">
                          {c.joinConversionPct}%
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <ProgressBar pct={c.fillRatePct} />
                            <span className="text-[11px] font-bold tabular-nums w-10 text-right">
                              {c.fillRatePct}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ==================== C. RECRUITER-WISE PERFORMANCE ==================== */}
      {section === "recruiters" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Sourcing vs Joining Comparison */}
            <Card className="lg:col-span-7 p-4">
              <h3 className="text-sm font-extrabold text-foreground">
                Recruiter Sourcing vs Joining Comparison
              </h3>
              <p className="text-xs text-muted-foreground mb-2">
                Top recruiters ranked by sourcing volume and onboarding output
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={filteredRecruiters.slice(0, 8)}
                    margin={{ top: 8, right: 16, left: -12, bottom: 24 }}
                  >
                    <defs>
                      <linearGradient id="stancoBarNavy" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#102840" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#1d4b75" stopOpacity={0.65} />
                      </linearGradient>
                      <linearGradient id="stancoBarGold" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FFCB05" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.65} />
                      </linearGradient>
                      <linearGradient id="stancoBarEmerald" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10B981" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#059669" stopOpacity={0.65} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                    <XAxis
                      dataKey="name"
                      interval={0}
                      angle={-22}
                      textAnchor="end"
                      height={56}
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                    <Bar dataKey="sourced" name="Sourced" fill="url(#stancoBarNavy)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="joined" name="Joined" fill="url(#stancoBarEmerald)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="billed" name="Billed" fill="url(#stancoBarGold)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Target Achievement Distribution Donut */}
            <Card className="lg:col-span-5 p-4">
              <h3 className="text-sm font-extrabold text-foreground">Target Achievement Distribution</h3>
              <p className="text-xs text-muted-foreground mb-2">
                Breakdown of recruiters by quota attainment tier
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={targetDistData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {targetDistData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={idx === 0 ? "#10B981" : idx === 1 ? "#FFCB05" : "#102840"}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Ranked Recruiter Table with Profile Images */}
          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-foreground">
                  Recruiter Performance Ranking ({filteredRecruiters.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Ranked by sourcing &amp; joining performance across the selected reporting window
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#102840] text-white text-[10.5px] uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3 text-left text-[#FFCB05]">Rank &amp; Recruiter</th>
                    <th className="px-3 py-3 text-left">Department</th>
                    <th className="px-3 py-3 text-right">Target</th>
                    <th className="px-3 py-3 text-right">Sourced</th>
                    <th className="px-3 py-3 text-right">Interviewed</th>
                    <th className="px-3 py-3 text-right">Joined</th>
                    <th className="px-3 py-3 text-right">Billed</th>
                    <th className="px-3 py-3 text-right">Conversion</th>
                    <th className="px-4 py-3 text-left w-40">Target Achievement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredRecruiters.slice(0, 10).map((r, idx) => {
                    const initials = r.name
                      .split(" ")
                      .map((p) => p[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase();
                    return (
                      <tr
                        key={r.id}
                        onClick={() => {
                          setMonitorRecruiterId(r.id);
                          router.push("/business-head/analytics/monitor");
                        }}
                        className="hover:bg-[#FFCB05]/10 cursor-pointer transition"
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="text-[11px] font-extrabold text-muted-foreground w-5">
                              #{idx + 1}
                            </span>
                            <div className="w-8 h-8 rounded-lg bg-[#102840] text-[#FFCB05] font-bold text-[11px] flex items-center justify-center overflow-hidden shrink-0">
                              {!failedAvatars[r.userId] ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={`/api/profile/avatar?userId=${r.userId}`}
                                  alt={r.name}
                                  onError={() =>
                                    setFailedAvatars((prev) => ({ ...prev, [r.userId]: true }))
                                  }
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                initials
                              )}
                            </div>
                            <div>
                              <div className="font-bold text-foreground">{r.name}</div>
                              <div className="text-[10.5px] text-muted-foreground font-mono">
                                {r.employeeCode}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">{r.department}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{r.target}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold">{r.sourced}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{r.interviews}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold text-emerald-600">
                          {r.joined}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold text-amber-600">
                          {r.billed}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                          {r.joinRatePct}%
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <ProgressBar pct={r.achievementPct} />
                            <span className="text-[11px] font-bold tabular-nums w-11 text-right">
                              {r.achievementPct}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ==================== D. RECRUITER PERFORMANCE MONITOR ==================== */}
      {section === "monitor" && (
        <div className="space-y-4">
          {/* Recruiter Selector Bar */}
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {monitoredRecruiter && (
                <div className="w-12 h-12 rounded-2xl bg-[#102840] text-[#FFCB05] font-extrabold text-sm flex items-center justify-center overflow-hidden border-2 border-[#FFCB05] shrink-0">
                  {!failedAvatars[monitoredRecruiter.userId] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/profile/avatar?userId=${monitoredRecruiter.userId}`}
                      alt={monitoredRecruiter.name}
                      onError={() =>
                        setFailedAvatars((prev) => ({ ...prev, [monitoredRecruiter.userId]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    monitoredRecruiter.name.slice(0, 2).toUpperCase()
                  )}
                </div>
              )}
              <div>
                <h3 className="text-base font-extrabold text-foreground">
                  {monitoredRecruiter?.name || "Select a Recruiter"}
                </h3>
                {monitoredRecruiter && (
                  <p className="text-xs text-muted-foreground">
                    {monitoredRecruiter.employeeCode} &middot; {monitoredRecruiter.department} &middot; Manager:{" "}
                    {monitoredRecruiter.managerName}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-muted-foreground">Inspect Recruiter:</label>
              <select
                value={monitoredRecruiter?.id || ""}
                onChange={(e) => setMonitorRecruiterId(e.target.value)}
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-border bg-card text-foreground cursor-pointer"
              >
                {recruiterPerformance.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.employeeCode})
                  </option>
                ))}
              </select>
            </div>
          </Card>

          {monitoredRecruiter && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <ExecKpiCard
                  label="Sourced"
                  value={monitoredRecruiter.sourced}
                  subtext={`Target: ${monitoredRecruiter.target}`}
                  icon={<TrendingUp className="w-4 h-4" />}
                  accent="navy"
                />
                <ExecKpiCard
                  label="Interviewed"
                  value={monitoredRecruiter.interviews}
                  icon={<Users className="w-4 h-4" />}
                  accent="sky"
                />
                <ExecKpiCard
                  label="To Be Joined"
                  value={monitoredRecruiter.toBeJoined}
                  icon={<Award className="w-4 h-4" />}
                  accent="gold"
                />
                <ExecKpiCard
                  label="Joined"
                  value={monitoredRecruiter.joined}
                  icon={<UserCheck className="w-4 h-4" />}
                  accent="emerald"
                />
                <ExecKpiCard
                  label="Target Attainment"
                  value={`${monitoredRecruiter.achievementPct}%`}
                  subtext="Weekly / Period"
                  icon={<Target className="w-4 h-4" />}
                  accent="gold"
                />
                <ExecKpiCard
                  label="Joining Conversion"
                  value={`${monitoredRecruiter.joinRatePct}%`}
                  subtext="Joined / Sourced"
                  icon={<Activity className="w-4 h-4" />}
                  accent="emerald"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Date-Based Performance AreaChart */}
                <Card className="lg:col-span-7 p-4">
                  <h3 className="text-sm font-extrabold text-foreground">
                    Date-Wise Sourcing &amp; Joining Trend
                  </h3>
                  <p className="text-xs text-muted-foreground mb-2">
                    Daily activity progression for {monitoredRecruiter.name}
                  </p>
                  {monitoredRecruiter.dailyRows.length === 0 ? (
                    <EmptyState
                      icon={<Activity className="w-5 h-5" />}
                      title="No activity in selected range"
                      description="Expand the date range in the Filter menu to inspect historical activity."
                    />
                  ) : (
                    <div className="h-60 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={monitoredRecruiter.dailyRows}
                          margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                          <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Area
                            type="monotone"
                            dataKey="sourced"
                            name="Sourced"
                            stroke="#102840"
                            fill="#102840"
                            fillOpacity={0.2}
                          />
                          <Area
                            type="monotone"
                            dataKey="joined"
                            name="Joined"
                            stroke="#10B981"
                            fill="#10B981"
                            fillOpacity={0.25}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </Card>

                {/* Recent Recruitment Activity Timeline */}
                <Card className="lg:col-span-5 p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-foreground">Recent Recruitment Activities</h3>
                    <p className="text-xs text-muted-foreground">Latest candidate touchpoints</p>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {monitoredRecruiter.recentActivities.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-6 text-center">
                        No recent activities in this period.
                      </p>
                    ) : (
                      monitoredRecruiter.recentActivities.map((act) => (
                        <div
                          key={act.id}
                          className="p-2.5 rounded-xl bg-muted/40 border border-border flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-foreground break-words">{act.candidateName}</div>
                            <div className="text-[11px] text-muted-foreground break-words">
                              {act.clientName} &middot; {act.jobTitle}
                            </div>
                          </div>
                          <div className="text-right shrink-0 space-y-0.5">
                            <StatusBadge status={act.status} />
                            <div className="text-[10px] text-muted-foreground tabular-nums">{act.date}</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              </div>

              {/* Daily Activity Breakdown Table */}
              <Card className="overflow-hidden">
                <div className="px-5 py-3 border-b border-border">
                  <h3 className="text-sm font-extrabold text-foreground">Detailed Daily Activity Table</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#102840] text-white text-[10.5px] uppercase">
                      <tr>
                        <th className="px-4 py-2.5 text-left text-[#FFCB05]">Date</th>
                        <th className="px-3 py-2.5 text-right">Sourced</th>
                        <th className="px-3 py-2.5 text-right">Interviewed</th>
                        <th className="px-3 py-2.5 text-right">To Be Joined</th>
                        <th className="px-3 py-2.5 text-right">Joined</th>
                        <th className="px-4 py-2.5 text-right">Billed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {monitoredRecruiter.dailyRows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">
                            No daily activity logged in this period.
                          </td>
                        </tr>
                      ) : (
                        [...monitoredRecruiter.dailyRows].reverse().map((row) => (
                          <tr key={row.date} className="hover:bg-muted/40">
                            <td className="px-4 py-2 font-mono font-semibold">{row.date}</td>
                            <td className="px-3 py-2 text-right font-bold tabular-nums">{row.sourced}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{row.interviewed}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{row.toBeJoined}</td>
                            <td className="px-3 py-2 text-right font-bold text-emerald-600 tabular-nums">
                              {row.joined}
                            </td>
                            <td className="px-4 py-2 text-right font-bold text-amber-600 tabular-nums">
                              {row.billed}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </div>
      )}

      {/* ==================== E. DAILY JOINING REPORTS ==================== */}
      {section === "daily-joining" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <ExecKpiCard
              label="Today's Joinings"
              value={joiningSummary.todayJoined}
              icon={<CalendarDays className="w-4 h-4" />}
              accent="emerald"
            />
            <ExecKpiCard
              label="This Week"
              value={joiningSummary.weekJoined}
              icon={<UserCheck className="w-4 h-4" />}
              accent="navy"
            />
            <ExecKpiCard
              label="This Month"
              value={joiningSummary.monthJoined}
              icon={<TrendingUp className="w-4 h-4" />}
              accent="sky"
            />
            <ExecKpiCard
              label="Pending To Be Joined"
              value={filteredUpcomingJoiners.length}
              icon={<Clock className="w-4 h-4" />}
              accent="gold"
            />
            <ExecKpiCard
              label="Delayed Joinings"
              value={filteredUpcomingJoiners.filter((u) => u.isDelayed).length}
              icon={<AlertTriangle className="w-4 h-4" />}
              accent="rose"
            />
            <ExecKpiCard
              label="Joining Clients"
              value={clientJoiningDonut.length}
              icon={<Building2 className="w-4 h-4" />}
              accent="amber"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Daily Joining Trend AreaChart */}
            <Card className="lg:col-span-7 p-4">
              <h3 className="text-sm font-extrabold text-foreground">Daily Joining Trend</h3>
              <p className="text-xs text-muted-foreground mb-2">
                Day-by-day confirmed joinings and billing across the selected period
              </p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={[...dailyJoining].reverse()}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Area
                      type="monotone"
                      dataKey="joined"
                      name="Joined"
                      stroke="#10B981"
                      fill="#10B981"
                      fillOpacity={0.25}
                    />
                    <Area
                      type="monotone"
                      dataKey="billed"
                      name="Billed"
                      stroke="#FFCB05"
                      fill="#FFCB05"
                      fillOpacity={0.3}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Client-Wise Joining Distribution Donut */}
            <Card className="lg:col-span-5 p-4">
              <h3 className="text-sm font-extrabold text-foreground">Client-Wise Joining Distribution</h3>
              <p className="text-xs text-muted-foreground mb-2">Onboarding share by client</p>
              {clientJoiningDonut.length === 0 ? (
                <EmptyState
                  icon={<Building2 className="w-5 h-5" />}
                  title="No joinings in period"
                  description="Expand the period filter to inspect joining distribution."
                />
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={clientJoiningDonut}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={48}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {clientJoiningDonut.map((entry, idx) => (
                          <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          {/* Activity Heatmap + Upcoming Joining Schedule */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-6 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-extrabold text-foreground">Daily Joining Activity Heatmap</h3>
                <p className="text-xs text-muted-foreground">Color intensity reflects daily joining volume</p>
              </div>
              {dailyTrend.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">No daily activity in period.</p>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {dailyTrend.slice(-21).map((d) => {
                    const intensity =
                      d.joined >= 4
                        ? "bg-[#102840] text-[#FFCB05]"
                        : d.joined >= 2
                          ? "bg-emerald-600 text-white"
                          : d.joined >= 1
                            ? "bg-emerald-500/25 text-emerald-800 dark:text-emerald-200"
                            : "bg-muted text-muted-foreground";
                    return (
                      <div
                        key={d.date}
                        title={`${d.date}: ${d.joined} joined, ${d.sourced} sourced`}
                        className={cn("rounded-xl p-2 text-center transition", intensity)}
                      >
                        <div className="text-[9.5px] font-mono opacity-80">{d.date.slice(5)}</div>
                        <div className="text-sm font-extrabold tabular-nums mt-0.5">{d.joined}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card className="lg:col-span-6 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-extrabold text-foreground">Upcoming Joining Schedule</h3>
                <p className="text-xs text-muted-foreground">Selected &amp; To-Be-Joined pipeline timeline</p>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {filteredUpcomingJoiners.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-6 text-center">
                    No pending upcoming joinings right now.
                  </p>
                ) : (
                  filteredUpcomingJoiners.slice(0, 8).map((u) => (
                    <div
                      key={u.id}
                      className="p-2.5 rounded-xl bg-muted/40 border border-border flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-foreground break-words">{u.fullName}</div>
                        <div className="text-[11px] text-muted-foreground break-words">
                          {u.clientName} &middot; {u.recruiterName}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded-full text-[10px] font-bold",
                            u.isDelayed
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          )}
                        >
                          {u.expectedDoj ? (u.isDelayed ? `Delayed (${u.expectedDoj})` : u.expectedDoj) : "DOJ Pending"}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          {/* Detailed Joining Log Table */}
          <Card className="overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-foreground">
                Detailed Joining Register ({filteredRecentJoiners.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#102840] text-white text-[10.5px] uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left text-[#FFCB05]">Candidate</th>
                    <th className="px-3 py-2.5 text-left">Client</th>
                    <th className="px-3 py-2.5 text-left">Job Requirement</th>
                    <th className="px-3 py-2.5 text-left">Recruiter</th>
                    <th className="px-3 py-2.5 text-left">Expected DOJ</th>
                    <th className="px-3 py-2.5 text-left">Actual DOJ</th>
                    <th className="px-4 py-2.5 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredRecentJoiners.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">
                        No joining records in the selected period.
                      </td>
                    </tr>
                  ) : (
                    filteredRecentJoiners.slice(0, 10).map((j) => (
                      <tr key={j.id} className="hover:bg-muted/40">
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-foreground">{j.fullName}</div>
                          <div className="text-[10.5px] text-muted-foreground font-mono">
                            {j.candidateCode}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-semibold">{j.clientName}</td>
                        <td className="px-3 py-2.5 text-muted-foreground">{j.jobTitle}</td>
                        <td className="px-3 py-2.5">{j.recruiterName}</td>
                        <td className="px-3 py-2.5 tabular-nums text-muted-foreground">
                          {j.expectedDoj || "—"}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums font-bold text-emerald-600">
                          {j.joinedDate || "—"}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={j.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ==================== F. TARGET ACHIEVEMENT ==================== */}
      {section === "targets" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <ExecKpiCard
              label="Assigned Targets"
              value={dynamicOverview.totalTarget}
              icon={<Target className="w-4 h-4" />}
              accent="navy"
            />
            <ExecKpiCard
              label="Total Achieved"
              value={dynamicOverview.sourced}
              subtext="Sourcing target metric"
              icon={<TrendingUp className="w-4 h-4" />}
              accent="emerald"
            />
            <ExecKpiCard
              label="Remaining Target"
              value={Math.max(0, dynamicOverview.totalTarget - dynamicOverview.sourced)}
              icon={<Clock className="w-4 h-4" />}
              accent="amber"
            />
            <ExecKpiCard
              label="Achievement %"
              value={`${dynamicOverview.targetAchievementPct}%`}
              subtext={`Conversion: ${dynamicOverview.joinConversionPct}%`}
              icon={<Award className="w-4 h-4" />}
              accent="gold"
            />
            <ExecKpiCard
              label="Meeting Target"
              value={filteredRecruiters.filter((r) => r.achievementPct >= 100).length}
              icon={<CheckCircle2 className="w-4 h-4" />}
              accent="emerald"
            />
            <ExecKpiCard
              label="Below Target"
              value={filteredRecruiters.filter((r) => r.achievementPct < 100).length}
              icon={<AlertTriangle className="w-4 h-4" />}
              accent="rose"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-7 p-4">
              <h3 className="text-sm font-extrabold text-foreground">Target vs Achieved by Recruiter</h3>
              <p className="text-xs text-muted-foreground mb-2">
                Sourcing quota attainment tracked separately from joining conversion
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={filteredRecruiters.slice(0, 8)}
                    margin={{ top: 8, right: 16, left: -12, bottom: 24 }}
                  >
                    <defs>
                      <linearGradient id="targetBarSlate" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#94A3B8" stopOpacity={0.9} />
                        <stop offset="100%" stopColor="#CBD5E1" stopOpacity={0.55} />
                      </linearGradient>
                      <linearGradient id="targetBarNavy" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#102840" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#1d4b75" stopOpacity={0.65} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                    <XAxis
                      dataKey="name"
                      interval={0}
                      angle={-22}
                      textAnchor="end"
                      height={56}
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                    <Bar dataKey="target" name="Assigned Target" fill="url(#targetBarSlate)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="sourced" name="Achieved (Sourced)" fill="url(#targetBarNavy)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-5 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-extrabold text-foreground">Recruiter-Wise Progress</h3>
                <p className="text-xs text-muted-foreground">Direct quota progress bars</p>
              </div>
              <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                {filteredRecruiters.map((r) => (
                  <div key={r.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-foreground">{r.name}</span>
                      <span className="tabular-nums font-bold">
                        {r.sourced}/{r.target} ({r.achievementPct}%)
                      </span>
                    </div>
                    <ProgressBar pct={r.achievementPct} />
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ==================== G. PERFORMANCE COMPARISON ==================== */}
      {section === "comparison" && (
        <div className="space-y-4">
          {/* Comparison Dimension Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: "periods", label: "Time Periods" },
                { key: "recruiters", label: "Recruiters" },
                { key: "clients", label: "Clients" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCompareMode(tab.key)}
                className={cn(
                  "px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer",
                  compareMode === tab.key
                    ? "bg-[#102840] text-white shadow-card"
                    : "bg-card text-muted-foreground border border-border hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {compareMode === "periods" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { label: "Sourced", curr: dynamicOverview.sourced, prev: previousOverview.sourced },
                  { label: "Interviewed", curr: dynamicOverview.interviewed, prev: previousOverview.interviewed },
                  { label: "To Be Joined", curr: dynamicOverview.toBeJoined, prev: previousOverview.toBeJoined },
                  { label: "Joined", curr: dynamicOverview.joined, prev: previousOverview.joined },
                  { label: "Billed", curr: dynamicOverview.billed, prev: previousOverview.billed },
                ].map((m) => (
                  <ExecKpiCard
                    key={m.label}
                    label={m.label}
                    value={m.curr}
                    subtext={`Prev: ${m.prev}`}
                    delta={deltaPct(m.curr, m.prev)}
                    icon={<GitCompare className="w-4 h-4" />}
                    accent="navy"
                  />
                ))}
              </div>

              <Card className="p-4">
                <h3 className="text-sm font-extrabold text-foreground">
                  Period-over-Period Comparison
                </h3>
                <div className="h-64 w-full mt-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={periodComparisonChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                      <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="Current" fill="#102840" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Previous" fill="#FFCB05" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          )}

          {compareMode !== "periods" && (
            <Card className="overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-foreground capitalize">
                  {compareMode} Benchmark Comparison
                </h3>
                <Layers className="w-4 h-4 text-[#FFCB05]" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#102840] text-white text-[10.5px] uppercase">
                    <tr>
                      <th className="px-4 py-3 text-left text-[#FFCB05]">Entity</th>
                      <th className="px-3 py-3 text-right">Sourcing</th>
                      <th className="px-3 py-3 text-right">Interviewed</th>
                      <th className="px-3 py-3 text-right">Joined</th>
                      <th className="px-3 py-3 text-right">Billed</th>
                      <th className="px-3 py-3 text-right">Joining Conv.</th>
                      <th className="px-4 py-3 text-right">Target / Fill %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(compareMode === "recruiters"
                      ? filteredRecruiters.map((r) => ({
                          id: r.id,
                          name: r.name,
                          sourced: r.sourced,
                          interviews: r.interviews,
                          joined: r.joined,
                          billed: r.billed,
                          joinConv: r.joinRatePct,
                          pct: r.achievementPct,
                        }))
                      : filteredClients.map((c) => ({
                          id: c.id,
                          name: c.name,
                          sourced: c.sourced,
                          interviews: c.interviews,
                          joined: c.joined,
                          billed: c.billed,
                          joinConv: c.joinConversionPct,
                          pct: c.fillRatePct,
                        }))
                    ).map((row) => (
                      <tr key={row.id} className="hover:bg-muted/40">
                        <td className="px-4 py-2.5 font-bold text-foreground">{row.name}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold">{row.sourced}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{row.interviews}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold text-emerald-600">
                          {row.joined}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold text-amber-600">
                          {row.billed}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                          {row.joinConv}%
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-extrabold text-[#102840] dark:text-[#FFCB05]">
                          {row.pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Client Detail Drilldown Modal */}
      {selectedClient && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setSelectedClient(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-card border border-border overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#102840] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">{selectedClient.name}</h3>
                <p className="text-[11px] text-slate-300">
                  {selectedClient.location} &middot; {selectedClient.department}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-3 rounded-xl bg-muted/50">
                  <div className="text-[10px] font-bold uppercase text-muted-foreground">Openings</div>
                  <div className="text-lg font-extrabold mt-0.5">{selectedClient.openings}</div>
                </div>
                <div className="p-3 rounded-xl bg-muted/50">
                  <div className="text-[10px] font-bold uppercase text-muted-foreground">Sourced</div>
                  <div className="text-lg font-extrabold mt-0.5">{selectedClient.sourced}</div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-500/10">
                  <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    Joined
                  </div>
                  <div className="text-lg font-extrabold text-emerald-600 mt-0.5">
                    {selectedClient.joined}
                  </div>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between font-bold">
                  <span>Fulfilment Progress</span>
                  <span>{selectedClient.fillRatePct}%</span>
                </div>
                <ProgressBar pct={selectedClient.fillRatePct} />
              </div>
              <div>
                <div className="text-[10.5px] font-bold uppercase text-muted-foreground mb-1.5">
                  Assigned Recruiters
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedClient.assignedRecruiters.length === 0 ? (
                    <span className="text-muted-foreground">None assigned</span>
                  ) : (
                    selectedClient.assignedRecruiters.map((r) => (
                      <span
                        key={r}
                        className="px-2.5 py-1 rounded-full bg-[#102840]/10 dark:bg-[#FFCB05]/15 text-[#102840] dark:text-[#FFCB05] font-semibold"
                      >
                        {r}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
