"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  Filter,
  Handshake,
  RotateCcw,
  Settings2,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button, Card, FormField, Input, KpiCard, Modal, Select } from "./ui/primitives";
import { cn } from "@/lib/utils";
import type { LifecycleStageMetric } from "@/lib/lifecycle";
import { RecruitmentLifecycle } from "./recruitment-lifecycle";

interface MemberRow {
  id: string;
  name: string;
  employeeCode: string;
  isActive: boolean;
  joined: number;
  selected: number;
  cvsSourced: number;
  interviews: number;
  target: number;
  achievementPct: number;
  isSelectedFilter: boolean;
}

export function ManagerDashboardClient({
  managerName,
  department,
  startDate,
  endDate,
  activePreset,
  selectedYear,
  selectedMemberId,
  lifecycleStages,
  clients,
  referralConfig,
  incentiveConfig,
  recruitingOverview,
  sourcingChannelsOverview,
  summary,
  memberRows,
}: {
  managerName: string;
  department: string;
  startDate: string;
  endDate: string;
  activePreset: string;
  selectedYear: number;
  selectedMemberId: string | null;
  lifecycleStages: LifecycleStageMetric[];
  clients: Array<{ id: string; name: string }>;
  referralConfig: {
    eligibilityDaysAfterDoj: number;
    paymentAmount: number;
    currency: string;
    reminderLeadDays: number;
    isActive: boolean;
    notes: string;
  };
  incentiveConfig: {
    isActive: boolean;
    presetName: string;
    incentiveAmount: number;
    perExtraCandidate: number;
    currency: string;
    description: string;
  };
  recruitingOverview: {
    activeJobs: number;
    totalOpenings: number;
    toBeInterviewed: number;
    interviewsScheduled: number;
    interviewsAttended: number;
    selected: number;
    joined: number;
    billed: number;
  };
  sourcingChannelsOverview: {
    totalSourced: number;
    withAttachments: number;
    channels: Array<{ label: string; count: number }>;
  };
  summary: {
    totalRecruiters: number;
    activeRecruiters: number;
    vendorSourcing: number;
    pendingApprovals: number;
    approvedReports: number;
    returnedReports: number;
  };
  memberRows: MemberRow[];
}) {
  const router = useRouter();
  const [rangeStart, setRangeStart] = useState(startDate);
  const [rangeEnd, setRangeEnd] = useState(endDate);
  const [year, setYear] = useState(selectedYear);
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftPreset, setDraftPreset] = useState(activePreset || "today");
  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [refModalOpen, setRefModalOpen] = useState(false);
  const [incModalOpen, setIncModalOpen] = useState(false);
  const [savingTarget, setSavingTarget] = useState(false);
  const [savingRefConfig, setSavingRefConfig] = useState(false);
  const [savingInc, setSavingInc] = useState(false);

  const todayLocalIso = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();

  function computeAutoPeriodEndDate(startIso: string, periodType: string): string {
    const [y, m, d] = startIso.split("-").map(Number);
    if (!y || !m || !d) return startIso;
    const dt = new Date(y, m - 1, d);
    if (periodType === "WEEKLY") {
      dt.setDate(dt.getDate() + 6);
    } else if (periodType === "MONTHLY") {
      dt.setMonth(dt.getMonth() + 1);
      dt.setDate(dt.getDate() - 1);
    }
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  }

  const PERIOD_TARGET_PRESETS: Record<
    string,
    { sourcingTarget: number; interviewTarget: number; selectionTarget: number }
  > = {
    DAILY: { sourcingTarget: 10, interviewTarget: 4, selectionTarget: 1 },
    WEEKLY: { sourcingTarget: 60, interviewTarget: 24, selectionTarget: 6 },
    MONTHLY: { sourcingTarget: 260, interviewTarget: 104, selectionTarget: 26 },
  };

  const [refForm, setRefForm] = useState(referralConfig);
  const [incForm, setIncForm] = useState(incentiveConfig);
  const [targetForm, setTargetForm] = useState({
    teamMemberId: memberRows[0]?.id || "",
    periodType: "WEEKLY",
    targetDate: todayLocalIso,
    targetEndDate: computeAutoPeriodEndDate(todayLocalIso, "WEEKLY"),
    sourcingTarget: 60,
    interviewTarget: 24,
    selectionTarget: 6,
  });

  const totals = memberRows.reduce(
    (acc, m) => ({
      joined: acc.joined + m.joined,
      selected: acc.selected + m.selected,
      cvsSourced: acc.cvsSourced + m.cvsSourced,
      interviews: acc.interviews + m.interviews,
      target: acc.target + m.target,
    }),
    { joined: 0, selected: 0, cvsSourced: 0, interviews: 0, target: 0 }
  );

  function applyCustomDates(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    params.set("week_start", rangeStart);
    params.set("week_end", rangeEnd);
    params.set("year", String(year));
    if (selectedMemberId) params.set("member_id", selectedMemberId);
    router.push(`/manager?${params.toString()}`);
  }

  function buildPresetUrl(presetId: string, yr = year) {
    const params = new URLSearchParams();
    params.set("preset", presetId);
    params.set("year", String(yr));
    if (selectedMemberId) params.set("member_id", selectedMemberId);
    return `/manager?${params.toString()}`;
  }

  async function handleAssignTarget(e: React.FormEvent) {
    e.preventDefault();
    setSavingTarget(true);
    try {
      const res = await fetch("/api/targets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(targetForm),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not assign target.");
      } else {
        toast.success("Recruitment target updated.");
        setTargetModalOpen(false);
        router.refresh();
      }
    } catch {
      toast.error("Network error while saving target.");
    } finally {
      setSavingTarget(false);
    }
  }

  async function handleSaveIncentiveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingInc(true);
    try {
      const res = await fetch("/api/incentives/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(incForm),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save incentive policy.");
      } else {
        toast.success("Recruiter incentive preset and amount saved.");
        setIncModalOpen(false);
        router.refresh();
      }
    } catch {
      toast.error("Network error saving incentive policy.");
    } finally {
      setSavingInc(false);
    }
  }

  async function handleSaveReferralConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingRefConfig(true);
    try {
      const res = await fetch("/api/referrals/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(refForm),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save referral policy.");
      } else {
        toast.success("Internal Referral payment policy updated.");
        setRefModalOpen(false);
        router.refresh();
      }
    } catch {
      toast.error("Network error saving referral policy.");
    } finally {
      setSavingRefConfig(false);
    }
  }

  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];

  return (
    <div className="space-y-4">
      {/* Overview Header Banner + Consolidated Single Filter Dropdown */}
      <Card className="overflow-visible">
        <div className="bg-[#102840] rounded-2xl px-5 py-4 text-white flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFCB05]">
              STANCO SOLUTIONS &middot; MANAGER COMMAND
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold mt-0.5">Overview</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {managerName} &middot; {department}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Single Consolidated Filter Icon Dropdown inside Overview */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDraftPreset(activePreset || "today");
                  setFilterOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/10 text-white border border-white/20 hover:bg-white/20 hover:border-[#FFCB05] text-xs font-semibold cursor-pointer transition"
              >
                <Filter className="w-3.5 h-3.5 text-[#FFCB05]" />
                <span>Filter</span>
              </button>

              {filterOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-border bg-card text-foreground shadow-2xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-border">
                    <span className="text-xs font-extrabold uppercase tracking-wider">
                      Filter Overview Period
                    </span>
                    <button
                      type="button"
                      onClick={() => setFilterOpen(false)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <FormField label="Year">
                        <Select
                          value={String(year)}
                          onChange={(e) => setYear(Number(e.target.value))}
                          className="h-9 text-xs"
                        >
                          {yearOptions.map((y) => (
                            <option key={y} value={y}>
                              {y}
                            </option>
                          ))}
                        </Select>
                      </FormField>
                      <FormField label="Timeline Preset">
                        <Select
                          value={draftPreset}
                          onChange={(e) => setDraftPreset(e.target.value)}
                          className="h-9 text-xs"
                        >
                          <option value="today">Today</option>
                          <option value="this_week">This Week</option>
                          <option value="this_month">This Month</option>
                          <option value="q1">Q1 (Jan – Mar)</option>
                          <option value="q2">Q2 (Apr – Jun)</option>
                          <option value="q3">Q3 (Jul – Sep)</option>
                          <option value="q4">Q4 (Oct – Dec)</option>
                          <option value="custom">Custom Date Range</option>
                        </Select>
                      </FormField>
                    </div>

                    {draftPreset === "custom" && (
                      <div className="grid grid-cols-2 gap-2">
                        <FormField label="Start Date">
                          <Input
                            type="date"
                            value={rangeStart}
                            onChange={(e) => setRangeStart(e.target.value)}
                            className="h-9 text-xs"
                          />
                        </FormField>
                        <FormField label="End Date">
                          <Input
                            type="date"
                            value={rangeEnd}
                            onChange={(e) => setRangeEnd(e.target.value)}
                            className="h-9 text-xs"
                          />
                        </FormField>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setFilterOpen(false);
                        router.push("/manager");
                      }}
                    >
                      Remove Filter
                    </Button>
                    <Button
                      type="button"
                      variant="gold"
                      size="sm"
                      onClick={() => {
                        setFilterOpen(false);
                        if (draftPreset === "custom") {
                          const params = new URLSearchParams();
                          params.set("week_start", rangeStart);
                          params.set("week_end", rangeEnd);
                          params.set("year", String(year));
                          if (selectedMemberId) params.set("member_id", selectedMemberId);
                          router.push(`/manager?${params.toString()}`);
                        } else {
                          router.push(buildPresetUrl(draftPreset, year));
                        }
                      }}
                    >
                      Apply
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {selectedMemberId && (
              <Link
                href={`/manager?week_start=${startDate}&week_end=${endDate}&year=${year}`}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-rose-500/20 text-rose-200 text-xs font-semibold hover:bg-rose-500/30"
              >
                Clear Recruiter
                <X className="w-3.5 h-3.5" />
              </Link>
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="bg-white/10 text-white border-white/20 hover:bg-white/20 hover:border-[#FFCB05]"
              onClick={() => setIncModalOpen(true)}
            >
              <Award className="w-4 h-4 text-[#FFCB05]" />
              Incentive Policy
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="bg-white/10 text-white border-white/20 hover:bg-white/20 hover:border-[#FFCB05]"
              onClick={() => setRefModalOpen(true)}
            >
              <Settings2 className="w-4 h-4 text-[#FFCB05]" />
              Referral Policy
            </Button>
            <Link href="/reports?status=PENDING">
              <Button
                variant="secondary"
                size="sm"
                className="bg-white/10 text-white border-white/20 hover:bg-white/20 hover:border-[#FFCB05]"
              >
                <ClipboardCheck className="w-4 h-4 text-[#FFCB05]" />
                Pending ({summary.pendingApprovals})
              </Button>
            </Link>
            <Button variant="gold" size="sm" onClick={() => setTargetModalOpen(true)}>
              <Target className="w-4 h-4" />
              Assign Target
            </Button>
          </div>
        </div>
      </Card>

      {/* Executive-Style Compact KPI Strip (matching Business Head layout) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <KpiCard
          label="Openings"
          value={recruitingOverview.totalOpenings}
          subtext={`${recruitingOverview.activeJobs} active jobs`}
          icon={<Briefcase className="w-5 h-5" />}
          tone="navy"
        />
        <KpiCard
          label="Sourced"
          value={sourcingChannelsOverview.totalSourced}
          subtext={`Target: ${totals.target}`}
          icon={<TrendingUp className="w-5 h-5" />}
          tone="gold"
        />
        <KpiCard
          label="To Be Joined"
          value={recruitingOverview.selected}
          subtext="Cleared interviews"
          icon={<CheckCircle2 className="w-5 h-5" />}
          tone="sky"
        />
        <KpiCard
          label="Joined"
          value={recruitingOverview.joined}
          subtext="Onboarded"
          icon={<UserCheck className="w-5 h-5" />}
          tone="emerald"
        />
        <KpiCard
          label="Billed"
          value={recruitingOverview.billed}
          subtext="Verified billing"
          icon={<Handshake className="w-5 h-5" />}
          tone="amber"
        />
        <KpiCard
          label="Target Achieved"
          value={`${totals.target > 0 ? Math.round((sourcingChannelsOverview.totalSourced / totals.target) * 1000) / 10 : 0}%`}
          subtext={`${sourcingChannelsOverview.totalSourced}/${totals.target} achieved`}
          icon={<Target className="w-5 h-5" />}
          tone="emerald"
        />
      </div>

      {/* Compact Operational Status Pills — Equal Spacing in One Line */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
        <span className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-card border border-border font-semibold whitespace-nowrap">
          <Users className="w-3.5 h-3.5 text-[#102840] dark:text-[#FFCB05] shrink-0" />
          {summary.activeRecruiters}/{summary.totalRecruiters} Active Recruiters
        </span>
        <span className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-card border border-border font-semibold whitespace-nowrap">
          <Handshake className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
          Vendor Sourced: <strong className="tabular-nums">{summary.vendorSourcing}</strong>
        </span>
        <Link
          href="/reports?status=PENDING"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-semibold hover:bg-amber-500/20 transition whitespace-nowrap"
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          Pending Reports: <strong className="tabular-nums">{summary.pendingApprovals}</strong>
        </Link>
        <Link
          href="/reports?status=APPROVED"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-500/20 transition whitespace-nowrap"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Approved: <strong className="tabular-nums">{summary.approvedReports}</strong>
        </Link>
        <Link
          href="/reports?status=RETURNED"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-500/20 transition whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          Returned: <strong className="tabular-nums">{summary.returnedReports}</strong>
        </Link>
      </div>

      {/* 6-Stage Recruitment Lifecycle Funnel */}
      <RecruitmentLifecycle
        stages={lifecycleStages}
        title="Team Recruitment Lifecycle"
        onStageClick={(stageKey) => router.push(`/candidates?stage=${stageKey}`)}
        compact
      />

      {/* Recruiting & Sourcing Channels Components */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recruiting Component */}
        <Card className="overflow-hidden">
          <div className="px-5 py-3 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[#102840] dark:text-[#FFCB05]" />
              <div>
                <h3 className="text-sm font-bold text-foreground">Recruiting</h3>
                <p className="text-xs text-muted-foreground">
                  Active jobs, interviews, selections, joinings &amp; billing
                </p>
              </div>
            </div>
            <Link
              href="/jobs"
              className="text-xs font-bold text-[#102840] dark:text-[#FFCB05] hover:underline"
            >
              View Jobs →
            </Link>
          </div>
          <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-muted/40 border border-border p-3">
              <div className="text-[10.5px] font-semibold text-muted-foreground uppercase">
                Active Jobs
              </div>
              <div className="text-xl font-extrabold text-foreground tabular-nums mt-0.5">
                {recruitingOverview.activeJobs}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {recruitingOverview.totalOpenings} openings
              </div>
            </div>
            <div className="rounded-xl bg-muted/40 border border-border p-3">
              <div className="text-[10.5px] font-semibold text-muted-foreground uppercase">
                Interviewed
              </div>
              <div className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums mt-0.5">
                {recruitingOverview.interviewsAttended}
              </div>
              <div className="text-[11px] text-muted-foreground">Interviews attended</div>
            </div>
            <div className="rounded-xl bg-muted/40 border border-border p-3">
              <div className="text-[10.5px] font-semibold text-muted-foreground uppercase">
                Selected
              </div>
              <div className="text-xl font-extrabold text-violet-600 dark:text-violet-400 tabular-nums mt-0.5">
                {recruitingOverview.selected}
              </div>
              <div className="text-[11px] text-muted-foreground">Candidates selected</div>
            </div>
            <div className="rounded-xl bg-muted/40 border border-border p-3">
              <div className="text-[10.5px] font-semibold text-muted-foreground uppercase">
                Joined / Billed
              </div>
              <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {recruitingOverview.joined} / {recruitingOverview.billed}
              </div>
              <div className="text-[11px] text-muted-foreground">Onboarded / Billed</div>
            </div>
          </div>
        </Card>

        {/* Sourcing Channels Component (Renamed from Total Sourced in Period; Job Portal removed) */}
        <Card className="overflow-hidden">
          <div className="px-5 py-3 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#102840] dark:text-[#FFCB05]" />
              <div>
                <h3 className="text-sm font-bold text-foreground">Sourcing Channels</h3>
                <p className="text-xs text-muted-foreground">
                  Distribution across Field Sourcing, Employee Referral &amp; Social Media
                </p>
              </div>
            </div>
            <Link
              href="/candidates"
              className="text-xs font-bold text-[#102840] dark:text-[#FFCB05] hover:underline"
            >
              View Candidates →
            </Link>
          </div>
          <div className="p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-muted-foreground">Sourcing Channels</span>
              <span className="font-extrabold text-foreground tabular-nums">
                {sourcingChannelsOverview.totalSourced} candidates ({sourcingChannelsOverview.withAttachments} CVs)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {sourcingChannelsOverview.channels.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl bg-muted/40 border border-border px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-semibold text-muted-foreground leading-snug">
                    {item.label}
                  </span>
                  <span className="text-sm font-extrabold text-foreground tabular-nums">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Full-Width Recruiter Performance Table (Weekly KPI component removed) */}
      <Card className="overflow-hidden">
        <div className="px-5 py-3 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground">Recruiter Performance</h3>
            <p className="text-xs text-muted-foreground">
              Click any recruiter to filter lifecycle and sourcing metrics
            </p>
          </div>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">
            {memberRows.length} Recruiters
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#102840] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3 text-left font-bold text-[#FFCB05]">Recruiter</th>
                <th className="px-3 py-3 text-right font-bold">Joined</th>
                <th className="px-3 py-3 text-right font-bold">To Be Joined</th>
                <th className="px-3 py-3 text-right font-bold">Sourced</th>
                <th className="px-3 py-3 text-right font-bold">Interviews</th>
                <th className="px-5 py-3 text-right font-bold">Target vs Ach.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {memberRows.map((m) => (
                <tr
                  key={m.id}
                  className={cn(
                    "hover:bg-[#FFCB05]/10 transition",
                    m.isSelectedFilter && "bg-[#FFCB05]/15"
                  )}
                >
                  <td className="px-5 py-2.5 font-semibold text-foreground">
                    <Link
                      href={`/manager?week_start=${startDate}&week_end=${endDate}&year=${year}&member_id=${m.id}`}
                      className="flex items-center gap-2.5 hover:text-[#102840] dark:hover:text-[#FFCB05]"
                    >
                      <span className="w-7 h-7 rounded-full bg-[#102840] text-[#FFCB05] text-xs font-bold flex items-center justify-center shrink-0">
                        {m.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span>{m.name}</span>
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                    {m.joined}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-bold text-sky-600 dark:text-sky-400">
                    {m.selected}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                    {m.cvsSourced}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                    {m.interviews}
                  </td>
                  <td className="px-5 py-2.5 text-right whitespace-nowrap">
                    <span className="text-xs tabular-nums text-muted-foreground mr-2">
                      {m.cvsSourced}/{m.target}
                    </span>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-full text-[11px] font-bold",
                        m.achievementPct >= 100
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : m.achievementPct >= 70
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : "bg-rose-500/12 text-rose-600 dark:text-rose-300"
                      )}
                    >
                      {m.achievementPct}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-muted/60 border-t border-border font-bold">
              <tr>
                <td className="px-5 py-2.5">Total</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{totals.joined}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{totals.selected}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{totals.cvsSourced}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{totals.interviews}</td>
                <td className="px-5 py-2.5 text-right text-xs text-muted-foreground tabular-nums">
                  Target: {totals.target}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {/* Configure Internal Referral Payment Policy Modal */}
      <Modal
        open={refModalOpen}
        onClose={() => setRefModalOpen(false)}
        title="Internal Referral Payment Policy"
        subtitle="Configure DOJ eligibility period, payout amount, and recruiter reminder timing"
      >
        <form onSubmit={handleSaveReferralConfig} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField
              label="Eligibility Period (Days after DOJ)"
              required
            >
              <Input
                type="number"
                min={1}
                max={365}
                value={refForm.eligibilityDaysAfterDoj}
                onChange={(e) =>
                  setRefForm({ ...refForm, eligibilityDaysAfterDoj: Number(e.target.value) })
                }
                required
              />
            </FormField>
            <FormField label="Reminder Lead Time (Days before)">
              <Input
                type="number"
                min={0}
                max={60}
                value={refForm.reminderLeadDays}
                onChange={(e) =>
                  setRefForm({ ...refForm, reminderLeadDays: Number(e.target.value) })
                }
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Referral Payout Amount">
              <Input
                type="number"
                min={0}
                step="100"
                value={refForm.paymentAmount}
                onChange={(e) =>
                  setRefForm({ ...refForm, paymentAmount: Number(e.target.value) })
                }
              />
            </FormField>
            <FormField label="Currency">
              <Input
                value={refForm.currency}
                onChange={(e) => setRefForm({ ...refForm, currency: e.target.value })}
                placeholder="INR"
              />
            </FormField>
          </div>
          <FormField label="Policy Notes">
            <Input
              value={refForm.notes}
              onChange={(e) => setRefForm({ ...refForm, notes: e.target.value })}
              placeholder="Optional terms & payout schedule notes"
            />
          </FormField>
          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRefModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gold" loading={savingRefConfig}>
              Save Policy
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Recruitment Target Modal */}
      <Modal
        open={targetModalOpen}
        onClose={() => setTargetModalOpen(false)}
        title="Assign Recruitment Target"
        subtitle="Set sourcing, interview, and selection goals for a recruiter"
      >
        <form onSubmit={handleAssignTarget} className="space-y-4">
          <FormField label="Recruiter" required>
            <Select
              value={targetForm.teamMemberId}
              onChange={(e) => setTargetForm({ ...targetForm, teamMemberId: e.target.value })}
              required
            >
              {memberRows.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.employeeCode})
                </option>
              ))}
            </Select>
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Period" required>
              <Select
                value={targetForm.periodType}
                onChange={(e) => {
                  const nextPeriod = e.target.value;
                  const preset = PERIOD_TARGET_PRESETS[nextPeriod] || PERIOD_TARGET_PRESETS.WEEKLY;
                  setTargetForm((prev) => ({
                    ...prev,
                    periodType: nextPeriod,
                    targetEndDate: computeAutoPeriodEndDate(prev.targetDate, nextPeriod),
                    ...preset,
                  }));
                }}
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
              </Select>
            </FormField>
            <FormField label="Target Start Date" required>
              <Input
                type="date"
                value={targetForm.targetDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setTargetForm((prev) => ({
                    ...prev,
                    targetDate: nextStart,
                    targetEndDate: computeAutoPeriodEndDate(nextStart, prev.periodType),
                  }));
                }}
                required
              />
            </FormField>
            <FormField label="Target End Date" required>
              <Input
                type="date"
                value={targetForm.targetEndDate}
                min={targetForm.targetDate}
                onChange={(e) =>
                  setTargetForm((prev) => ({ ...prev, targetEndDate: e.target.value }))
                }
                required
              />
            </FormField>
          </div>
          <p className="text-[11px] text-muted-foreground -mt-2">
            Auto-calculated from <strong>{targetForm.targetDate}</strong> to{" "}
            <strong>{targetForm.targetEndDate}</strong> ({targetForm.periodType.toLowerCase()}). Both dates and target numbers remain editable.
          </p>

          <div className="grid grid-cols-3 gap-3">
            <FormField label="Sourced Target" required>
              <Input
                type="number"
                min={0}
                value={targetForm.sourcingTarget}
                onChange={(e) =>
                  setTargetForm({ ...targetForm, sourcingTarget: Number(e.target.value) })
                }
                required
              />
            </FormField>
            <FormField label="Interviews">
              <Input
                type="number"
                min={0}
                value={targetForm.interviewTarget}
                onChange={(e) =>
                  setTargetForm({ ...targetForm, interviewTarget: Number(e.target.value) })
                }
              />
            </FormField>
            <FormField label="Selections">
              <Input
                type="number"
                min={0}
                value={targetForm.selectionTarget}
                onChange={(e) =>
                  setTargetForm({ ...targetForm, selectionTarget: Number(e.target.value) })
                }
              />
            </FormField>
          </div>

          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setTargetModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gold" loading={savingTarget}>
              Save Target
            </Button>
          </div>
        </form>
      </Modal>

      {/* Recruiter Client-Requirement Fulfillment Incentive Preset & Amount Modal */}
      <Modal
        open={incModalOpen}
        onClose={() => setIncModalOpen(false)}
        title="Recruiter Incentive Policy & Preset"
        subtitle="Automatically unlocked for recruiters when their cumulative joined candidates fulfill the overall client requirement"
      >
        <form onSubmit={handleSaveIncentiveConfig} className="space-y-4">
          <FormField label="Quick Preset">
            <Select
              value={
                [
                  "Client Requirement Fulfilled Bonus",
                  "Full Closure Milestone Bonus",
                  "High-Volume Joining Incentive",
                ].includes(incForm.presetName)
                  ? incForm.presetName
                  : "CUSTOM"
              }
              onChange={(e) => {
                const v = e.target.value;
                if (v === "Client Requirement Fulfilled Bonus") {
                  setIncForm({
                    ...incForm,
                    presetName: v,
                    incentiveAmount: 1500,
                    perExtraCandidate: 150,
                  });
                } else if (v === "Full Closure Milestone Bonus") {
                  setIncForm({
                    ...incForm,
                    presetName: v,
                    incentiveAmount: 2500,
                    perExtraCandidate: 200,
                  });
                } else if (v === "High-Volume Joining Incentive") {
                  setIncForm({
                    ...incForm,
                    presetName: v,
                    incentiveAmount: 3000,
                    perExtraCandidate: 100,
                  });
                }
              }}
            >
              <option value="Client Requirement Fulfilled Bonus">
                Client Requirement Fulfilled Bonus (₹1,500 + ₹150/extra joining)
              </option>
              <option value="Full Closure Milestone Bonus">
                Full Closure Milestone Bonus (₹2,500 + ₹200/extra joining)
              </option>
              <option value="High-Volume Joining Incentive">
                High-Volume Joining Incentive (₹3,000 + ₹100/extra joining)
              </option>
              <option value="CUSTOM">Custom Preset</option>
            </Select>
          </FormField>

          <FormField label="Incentive Preset Title" required>
            <Input
              value={incForm.presetName}
              onChange={(e) => setIncForm({ ...incForm, presetName: e.target.value })}
              placeholder="e.g. Client Requirement Fulfilled Bonus"
              required
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Base Incentive Amount (₹)" required>
              <Input
                type="number"
                min={0}
                step="50"
                value={incForm.incentiveAmount}
                onChange={(e) =>
                  setIncForm({ ...incForm, incentiveAmount: Number(e.target.value) })
                }
                required
              />
            </FormField>
            <FormField
              label="Per Extra Joining (₹)"
              hint="Optional bonus per joined candidate above client requirement"
            >
              <Input
                type="number"
                min={0}
                step="10"
                value={incForm.perExtraCandidate}
                onChange={(e) =>
                  setIncForm({ ...incForm, perExtraCandidate: Number(e.target.value) })
                }
              />
            </FormField>
          </div>

          <FormField label="Incentive Details / Payout Notes">
            <Input
              value={incForm.description}
              onChange={(e) => setIncForm({ ...incForm, description: e.target.value })}
              placeholder="e.g. Credited with monthly payroll when cumulative joined candidates fulfill overall client requirement."
            />
          </FormField>

          <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={incForm.isActive}
              onChange={(e) => setIncForm({ ...incForm, isActive: e.target.checked })}
              className="rounded border-border"
            />
            Enable incentive badge &amp; payout display when recruiters exceed target
          </label>

          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setIncModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gold" loading={savingInc}>
              Save Incentive Policy
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
