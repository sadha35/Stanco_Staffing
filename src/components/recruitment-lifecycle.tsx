"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { LifecycleStageKey, LifecycleStageMetric } from "@/lib/lifecycle";
import { cn } from "@/lib/utils";
import { Card } from "./ui/primitives";

const TONE_BADGES: Record<LifecycleStageMetric["tone"], string> = {
  navy: "bg-[#102840]/10 text-[#102840] border-[#102840]/20 dark:bg-white/10 dark:text-white dark:border-white/20",
  sky: "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:text-sky-300",
  indigo: "bg-indigo-500/12 text-indigo-700 border-indigo-500/25 dark:text-indigo-300",
  amber: "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300",
  emerald: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
  gold: "bg-[#FFCB05]/25 text-[#8A6B00] border-[#FFCB05]/50 dark:text-[#FFCB05]",
};

export function RecruitmentLifecycle({
  title = "Recruitment Lifecycle Pipeline",
  subtitle = "",
  stages,
  selectedStage,
  onStageClick,
  linkBase = "/candidates",
  compact = false,
}: {
  title?: string;
  subtitle?: string;
  stages: LifecycleStageMetric[];
  selectedStage?: LifecycleStageKey | "";
  onStageClick?: (stage: LifecycleStageKey) => void;
  linkBase?: string;
  compact?: boolean;
}) {
  return (
    <Card className={cn("overflow-hidden", compact ? "p-3.5" : "p-4")}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-foreground">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <span className="text-[11px] font-semibold text-muted-foreground">
          Click any stage to filter records
        </span>
      </div>

      <div
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5"
        role="region"
        aria-label={title}
      >
        {stages.map((st, idx) => {
          const isSelected = selectedStage === st.key;
          const inner = (
            <div
              title={st.description}
              className={cn(
                "relative h-full rounded-xl border p-3 transition-all duration-150 flex flex-col justify-between",
                isSelected
                  ? "border-[#FFCB05] ring-2 ring-[#FFCB05]/30 bg-[#FFCB05]/10"
                  : "border-border bg-background/60 hover:border-[#FFCB05] hover:shadow-soft"
              )}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                    TONE_BADGES[st.tone]
                  )}
                >
                  {idx + 1}. {st.shortLabel}
                </span>
                {idx < stages.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/50 hidden lg:block shrink-0" />
                )}
              </div>

              <div className="mt-2">
                <div className="text-xl font-extrabold font-heading tabular-nums text-foreground">
                  {st.count}
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                  {idx === 0
                    ? "Total pipeline"
                    : st.conversionPct !== null
                      ? `${st.conversionPct}% from ${stages[idx - 1].shortLabel}`
                      : "—"}
                </div>
              </div>
            </div>
          );

          if (onStageClick) {
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => onStageClick(st.key)}
                className="text-left focus:outline-none"
                aria-label={`${st.label}: ${st.count}`}
              >
                {inner}
              </button>
            );
          }

          return (
            <Link
              key={st.key}
              href={`${linkBase}?stage=${st.key}`}
              className="block focus:outline-none"
              aria-label={`${st.label}: ${st.count}`}
            >
              {inner}
            </Link>
          );
        })}
      </div>
    </Card>
  );
}
