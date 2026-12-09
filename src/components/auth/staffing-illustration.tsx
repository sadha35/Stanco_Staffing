"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { BarChart3, Calendar, CheckCircle2, Target, Users } from "lucide-react";

export function StaffingIllustration() {
  const prefersReduced = useReducedMotion();

  const floatA = prefersReduced
    ? undefined
    : { y: [0, -6, 0], transition: { duration: 5.5, repeat: Infinity, ease: "easeInOut" as const } };
  const floatB = prefersReduced
    ? undefined
    : { y: [0, 6, 0], transition: { duration: 6.2, repeat: Infinity, ease: "easeInOut" as const, delay: 0.6 } };
  const pulse = prefersReduced
    ? undefined
    : { scale: [1, 1.06, 1], transition: { duration: 4.5, repeat: Infinity, ease: "easeInOut" as const } };

  return (
    <div
      className="relative w-full max-w-[500px] mx-auto h-[190px] xl:h-[215px] select-none"
      aria-hidden="true"
    >
      {/* Subtle dotted pattern + soft radial glow behind illustration */}
      <div className="pointer-events-none absolute inset-0 rounded-3xl bg-[radial-gradient(circle_at_50%_55%,rgba(245,196,0,0.16),transparent_62%)]" />

      {/* Dashed connector SVG arc linking cards */}
      <svg
        viewBox="0 0 500 210"
        className="pointer-events-none absolute inset-0 w-full h-full"
        fill="none"
      >
        <path
          d="M 85 115 C 145 30, 355 30, 415 105"
          stroke="rgba(255, 213, 42, 0.35)"
          strokeWidth="1.5"
          strokeDasharray="4 5"
        />
        <path
          d="M 110 155 C 195 190, 310 190, 395 150"
          stroke="rgba(148, 197, 255, 0.28)"
          strokeWidth="1.5"
          strokeDasharray="4 5"
        />
      </svg>

      {/* Top Center Badge Node: Team Collaboration */}
      <motion.div
        animate={pulse}
        className="absolute left-1/2 -translate-x-1/2 top-1 z-20 w-10 h-10 rounded-xl bg-[#16385C] border border-white/20 shadow-lg flex items-center justify-center text-[#FFD52A]"
      >
        <Users className="w-4 h-4" />
      </motion.div>

      {/* Top Right Target Node */}
      <motion.div
        animate={floatB}
        className="absolute right-6 top-2 z-20 w-10 h-10 rounded-full bg-[#102C4A] border-2 border-[#F5C400] shadow-lg flex items-center justify-center text-[#FFD52A]"
      >
        <Target className="w-4 h-4" />
      </motion.div>

      {/* Left Floating Card: Candidate Pipeline */}
      <motion.div
        animate={floatA}
        className="absolute left-2 sm:left-3 top-7 z-20 w-[168px] rounded-2xl bg-white/95 text-[#102C4A] p-2.5 shadow-xl border border-white/60"
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#102C4A]/70">
            Candidates
          </span>
          <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-700 text-[8.5px] font-bold">
            Live
          </span>
        </div>
        <div className="space-y-1.5">
          {[
            { name: "Verified Profile", bar: "w-4/5", color: "bg-[#102C4A]" },
            { name: "Interview Ready", bar: "w-3/4", color: "bg-sky-500" },
            { name: "Offer & Joined", bar: "w-full", color: "bg-emerald-500" },
          ].map((row) => (
            <div key={row.name} className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-[#E8F0FA] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="h-1.5 w-16 rounded-full bg-[#102C4A]/20" />
                <div className="h-1 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div className={`h-full rounded-full ${row.bar} ${row.color}`} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Center Workstation Console + Animated Mini Bar Chart */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-2 z-30 w-[196px] rounded-2xl bg-[#0D243E] border border-white/15 p-3 shadow-2xl">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-[#FFD52A]" />
            <span className="text-[10px] font-bold text-white">Hiring Velocity</span>
          </div>
          <span className="text-[9.5px] font-extrabold text-[#FFD52A]">+24%</span>
        </div>
        <div className="flex items-end justify-between gap-1.5 h-16 px-1 pt-2 bg-[#081D35]/70 rounded-xl border border-white/10">
          {[38, 56, 46, 74, 62, 88, 96].map((h, i) => (
            <motion.div
              key={i}
              initial={prefersReduced ? { height: `${h}%` } : { height: "15%" }}
              animate={{ height: `${h}%` }}
              transition={{ duration: 0.7, delay: 0.15 + i * 0.06, ease: "easeOut" }}
              className={`flex-1 rounded-t-md ${
                i >= 5
                  ? "bg-gradient-to-t from-[#F5C400] to-[#FFD52A]"
                  : "bg-gradient-to-t from-[#1D4E89] to-[#38BDF8]"
              }`}
            />
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between text-[9px] text-slate-300 font-medium">
          <span>Sourcing</span>
          <span className="text-[#FFD52A] font-bold">Billing Active</span>
        </div>
      </div>

      {/* Right Floating Card: Interview Schedule */}
      <motion.div
        animate={floatB}
        className="absolute right-2 sm:right-3 top-14 z-20 w-[142px] rounded-2xl bg-[#16385C]/95 text-white p-2.5 shadow-xl border border-white/20 backdrop-blur-sm"
      >
        <div className="flex items-center gap-1.5 mb-2">
          <Calendar className="w-3.5 h-3.5 text-[#FFD52A]" />
          <span className="text-[9.5px] font-bold">Interviews</span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((slot) => (
            <div
              key={slot}
              className={`h-4 rounded-md ${
                slot === 3 || slot === 6
                  ? "bg-[#F5C400]"
                  : slot === 2 || slot === 7
                    ? "bg-emerald-400/80"
                    : "bg-white/15"
              }`}
            />
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between text-[8.5px] text-slate-300">
          <span>Scheduled</span>
          <span className="text-emerald-400 font-bold">On Track</span>
        </div>
      </motion.div>
    </div>
  );
}
