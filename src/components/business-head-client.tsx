"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  Filter,
  GitCompare,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { BusinessHeadAnalyticsData } from "@/lib/business-head-analytics";
import { Card, KpiCard } from "./ui/primitives";

const ANALYTICS_SHORTCUTS = [
  {
    href: "/business-head/analytics",
    title: "Overall Staffing Performance",
    desc: "Org-wide funnel conversion, channels & manager rollup",
    icon: BarChart3,
  },
  {
    href: "/business-head/analytics/clients",
    title: "Client-Wise Performance",
    desc: "Fill rates, openings, joinings & balance per client",
    icon: Building2,
  },
  {
    href: "/business-head/analytics/recruiters",
    title: "Recruiter-Wise Performance",
    desc: "Individual sourcing, interviews, joining & conversion",
    icon: Users,
  },
  {
    href: "/business-head/analytics/daily-joining",
    title: "Daily Joining Reports",
    desc: "Day-by-day onboarding & billing trends",
    icon: CalendarDays,
  },
  {
    href: "/business-head/analytics/targets",
    title: "Target Achievement",
    desc: "Team & recruiter target attainment progress",
    icon: Target,
  },
  {
    href: "/business-head/analytics/comparison",
    title: "Performance Comparison",
    desc: "Period-over-period & team comparison analytics",
    icon: GitCompare,
  },
];

export function BusinessHeadClient({
  userName,
  data,
}: {
  userName: string;
  data: BusinessHeadAnalyticsData;
}) {
  const router = useRouter();
  const { overview, managerPerformance, channelBreakdown, startDate, endDate, activePreset, selectedYear } =
    data;

  // Consolidated Filter Dropdown state inside Business Head Overview
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftYear, setDraftYear] = useState<number>(selectedYear);
  const [draftPreset, setDraftPreset] = useState<string>(activePreset || "today");
  const [draftStart, setDraftStart] = useState<string>(startDate);
  const [draftEnd, setDraftEnd] = useState<string>(endDate);

  const currentYear = new Date().getFullYear();
  const years = [currentYear - 1, currentYear, currentYear + 1];

  const applyFilter = () => {
    const params = new URLSearchParams();
    params.set("year", String(draftYear));
    if (draftPreset === "custom" && draftStart && draftEnd) {
      params.set("start_date", draftStart);
      params.set("end_date", draftEnd);
    } else if (draftPreset && draftPreset !== "custom") {
      params.set("preset", draftPreset);
    }
    setFilterOpen(false);
    router.push(`/business-head?${params.toString()}`);
  };

  const resetFilter = () => {
    setDraftYear(currentYear);
    setDraftPreset("today");
    setFilterOpen(false);
    router.push("/business-head");
  };

  const qs = `start_date=${startDate}&end_date=${endDate}&year=${selectedYear}`;

  const topRecruiters = [...data.recruiterPerformance]
    .sort((a, b) => b.joined - a.joined || b.sourced - a.sourced)
    .slice(0, 6);

  return (
    <div className="space-y-4">
      {/* Executive Header + Consolidated Single Filter Icon Dropdown */}
      <Card className="overflow-visible">
        <div className="bg-[#102840] rounded-2xl px-5 py-3.5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFCB05]">
              STANCO SOLUTIONS &middot; EXECUTIVE DASHBOARD
            </div>
            <h2 className="text-xl font-extrabold mt-0.5">Business Head Overview</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {userName}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-full bg-white/10 border border-white/15 font-semibold">
              {overview.activeManagers} Managers &middot; {overview.activeRecruiters}/
              {overview.totalRecruiters} Active Recruiters
            </span>

            {/* Single Consolidated Filter Icon Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDraftYear(selectedYear);
                  setDraftPreset(activePreset || "today");
                  setDraftStart(startDate);
                  setDraftEnd(endDate);
                  setFilterOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/10 text-white border border-white/20 hover:bg-white/20 hover:border-[#FFCB05] text-xs font-semibold cursor-pointer transition"
              >
                <Filter className="w-3.5 h-3.5 text-[#FFCB05]" />
                <span>Filter</span>
                {activePreset && activePreset !== "today" && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#FFCB05] text-[#102840] text-[10px] font-extrabold uppercase">
                    {activePreset.replace("_", " ")}
                  </span>
                )}
              </button>

              {filterOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                    <span className="text-xs font-extrabold uppercase tracking-wider">
                      Filter Period (Q1–Q4 / Date Range)
                    </span>
                    <button
                      type="button"
                      onClick={() => setFilterOpen(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">
                          Year
                        </label>
                        <select
                          value={draftYear}
                          onChange={(e) => setDraftYear(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        >
                          {years.map((y) => (
                            <option key={y} value={y}>
                              {y}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">
                          Preset
                        </label>
                        <select
                          value={draftPreset}
                          onChange={(e) => setDraftPreset(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        >
                          <option value="today">Today</option>
                          <option value="this_week">This Week</option>
                          <option value="this_month">This Month</option>
                          <option value="q1">Q1 (Jan–Mar)</option>
                          <option value="q2">Q2 (Apr–Jun)</option>
                          <option value="q3">Q3 (Jul–Sep)</option>
                          <option value="q4">Q4 (Oct–Dec)</option>
                          <option value="custom">Custom Range</option>
                        </select>
                      </div>
                    </div>

                    {draftPreset === "custom" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            Start Date
                          </label>
                          <input
                            type="date"
                            value={draftStart}
                            onChange={(e) => setDraftStart(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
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
                            className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={resetFilter}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Remove Filter
                    </button>
                    <button
                      type="button"
                      onClick={applyFilter}
                      className="px-4 py-1.5 text-xs font-bold rounded-lg bg-[#FFCB05] text-[#102840] hover:bg-amber-400 cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Minimal Executive KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <KpiCard
          label="Openings"
          value={overview.totalOpenings}
          subtext={`${overview.activeClients} active clients`}
          icon={<Briefcase className="w-5 h-5" />}
          tone="navy"
        />
        <KpiCard
          label="Sourced"
          value={overview.sourced}
          subtext={`Target: ${overview.totalTarget}`}
          icon={<TrendingUp className="w-5 h-5" />}
          tone="gold"
        />
        <KpiCard
          label="To Be Joined"
          value={overview.toBeJoined}
          subtext="Cleared interviews"
          icon={<Award className="w-5 h-5" />}
          tone="sky"
        />
        <KpiCard
          label="Joined"
          value={overview.joined}
          subtext={`${overview.joinConversionPct}% join rate`}
          icon={<UserCheck className="w-5 h-5" />}
          tone="emerald"
        />
        <KpiCard
          label="Billed"
          value={overview.billed}
          subtext={`${overview.fillRatePct}% fill rate`}
          icon={<BarChart3 className="w-5 h-5" />}
          tone="amber"
        />
        <KpiCard
          label="Target Achieved"
          value={`${overview.targetAchievementPct}%`}
          subtext={`${overview.sourced}/${overview.totalTarget} achieved`}
          icon={<Target className="w-5 h-5" />}
          tone="emerald"
        />
      </div>

      {/* Top Recruiters & Channels */}
      <Card className="p-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-foreground">Top Recruiters &amp; Channels</h3>
              <p className="text-xs text-muted-foreground">Period leaderboard snapshot</p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href={`/business-head/analytics?${qs}`}
                className="text-xs font-bold text-[#102840] dark:text-[#FFCB05] hover:underline inline-flex items-center gap-1"
              >
                Full Analytics <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href={`/business-head/analytics/recruiters?${qs}`}
                className="text-xs font-bold text-[#102840] dark:text-[#FFCB05] hover:underline"
              >
                View all
              </Link>
            </div>
          </div>
          <div className="divide-y divide-border">
            {topRecruiters.map((r) => (
              <div key={r.id} className="py-2 flex items-center justify-between text-xs gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-foreground leading-snug break-words">{r.name}</div>
                  <div className="text-[11px] text-muted-foreground leading-snug break-words">
                    {r.managerName}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 tabular-nums">
                  <span className="text-muted-foreground">
                    <strong className="text-foreground">{r.sourced}</strong> sourced
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    {r.joined} joined
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-muted font-bold text-[11px]">
                    {r.achievementPct}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-3 mt-3 border-t border-border flex flex-wrap gap-1.5">
          {channelBreakdown.map((ch) => (
            <span
              key={ch.channel}
              className="px-2.5 py-1 rounded-full bg-muted/70 border border-border text-[11px] font-semibold"
            >
              {ch.channel}: <strong className="tabular-nums">{ch.count}</strong>
            </span>
          ))}
        </div>
      </Card>

      {/* Analytics Quick-Navigation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {ANALYTICS_SHORTCUTS.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={`${item.href}?${qs}`} className="group block">
              <Card className="p-4 h-full hover:border-[#FFCB05] transition flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#102840] text-[#FFCB05] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-foreground group-hover:text-[#102840] dark:group-hover:text-[#FFCB05] transition">
                      {item.title}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{item.desc}</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-[#FFCB05] group-hover:translate-x-0.5 transition shrink-0 mt-1" />
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
