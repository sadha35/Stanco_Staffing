"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CalendarCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Moon,
  Receipt,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { StancoLogo } from "./stanco-logo";
import { useTheme } from "./providers";
import { StaffingIllustration } from "./auth/staffing-illustration";
import { cn } from "@/lib/utils";

const LIFECYCLE_STAGES = [
  { label: "Sourced", icon: UserPlus },
  { label: "To Be Interviewed", icon: CalendarCheck },
  { label: "Interviewed", icon: Users },
  { label: "To Be Joined", icon: FileCheck2 },
  { label: "Joined", icon: UserCheck },
  { label: "Billed", icon: Receipt },
];

export function LoginClient() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const prefersReduced = useReducedMotion();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [showForgotNote, setShowForgotNote] = useState(false);
  const [activeStage, setActiveStage] = useState(0);

  // Subtle animated progression through the 6 lifecycle stages (respects reduced motion & tab visibility)
  useEffect(() => {
    if (prefersReduced) return;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      setActiveStage((prev) => (prev + 1) % LIFECYCLE_STAGES.length);
    }, 2200);
    return () => clearInterval(timer);
  }, [prefersReduced]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setErrorMsg("");

    if (!email.trim() || !password) {
      setErrorMsg("Please enter both your email address and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Invalid email address or password.");
        setLoading(false);
        return;
      }

      toast.success(`Welcome back, ${data.user.fullName}.`);
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setErrorMsg("Network error while signing in. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] w-full flex flex-col lg:flex-row bg-[#F4F7FA] dark:bg-[#081D35] overflow-x-hidden lg:overflow-hidden">
      {/* ==================== LEFT PANEL (Desktop ~58%): STANCO GSMS Showcase ==================== */}
      <motion.section
        initial={prefersReduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4 }}
        className="hidden lg:flex lg:w-[58%] xl:w-[59%] relative flex-col justify-between bg-gradient-to-br from-[#081D35] via-[#102C4A] to-[#0B2340] text-white px-8 xl:px-12 py-6 overflow-hidden shrink-0"
      >
        {/* Subtle ambient background motion & decorative gold wave */}
        <motion.div
          aria-hidden="true"
          animate={
            prefersReduced
              ? undefined
              : { scale: [1, 1.07, 1], opacity: [0.14, 0.24, 0.14] }
          }
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -top-28 -right-16 w-96 h-96 rounded-full bg-[#F5C400]/25 blur-3xl"
        />
        <motion.div
          aria-hidden="true"
          animate={
            prefersReduced
              ? undefined
              : { scale: [1, 1.1, 1], opacity: [0.12, 0.2, 0.12] }
          }
          transition={{ duration: 12, repeat: Infinity, ease: "easeInOut", delay: 1.5 }}
          className="pointer-events-none absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-sky-400/20 blur-3xl"
        />
        {/* Subtle dot grid texture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-14 right-20 w-28 h-28 opacity-20"
          style={{
            backgroundImage: "radial-gradient(rgba(255,255,255,0.65) 1px, transparent 1px)",
            backgroundSize: "10px 10px",
          }}
        />
        {/* Subtle gold bottom wave accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 w-[55%] h-36 bg-gradient-to-tl from-[#F5C400]/25 via-[#F5C400]/8 to-transparent rounded-tl-[100%]"
        />

        {/* Sweeping curved right divider matching reference aesthetic */}
        <svg
          aria-hidden="true"
          viewBox="0 0 80 900"
          preserveAspectRatio="none"
          className="pointer-events-none absolute top-0 right-0 h-full w-16 xl:w-20 z-20"
        >
          <path
            d="M 80 0 L 80 900 L 18 900 C -14 640, 24 270, 58 0 Z"
            className="fill-[#FFFFFF] dark:fill-[#0C2138]"
          />
        </svg>

        {/* A. Brand Header */}
        <div className="relative z-10 flex items-center justify-between gap-4 pr-20">
          <StancoLogo forceLight />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold text-slate-100 backdrop-blur-sm whitespace-nowrap shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[#FFD52A]" />
            A STANCO Solutions Application
          </span>
        </div>

        {/* B. Main Headline + C. Animated Recruitment Lifecycle + D. Central Illustration */}
        <div className="relative z-10 my-auto pt-8 pb-4 pr-16 space-y-6 max-w-[640px]">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="space-y-2.5"
          >
            <h1 className="text-2xl xl:text-[34px] font-extrabold tracking-tight leading-[1.18]">
              <span className="text-white">STANCO </span>
              <span className="text-[#FFD52A]">General Staffing Management System</span>
              <span className="text-slate-300 text-lg xl:text-xl font-bold ml-1.5">(GSMS)</span>
            </h1>
            <div className="w-12 h-1 rounded-full bg-gradient-to-r from-[#F5C400] to-[#FFD52A]" />
            <p className="text-xs xl:text-[13px] text-slate-300 leading-relaxed max-w-xl pt-1">
              An integrated staffing operations platform connecting recruiters, managers, business
              heads, clients and vendors through a unified recruitment workflow.
            </p>
          </motion.div>

          {/* C. Animated 6-Stage Recruitment Lifecycle Pipeline */}
          <div className="rounded-2xl bg-white/[0.06] border border-white/12 px-3 py-2.5 backdrop-blur-sm">
            <div className="flex items-center justify-between gap-1">
              {LIFECYCLE_STAGES.map((stage, idx) => {
                const Icon = stage.icon;
                const isActive = idx === activeStage;
                const isPassed = idx < activeStage;
                return (
                  <React.Fragment key={stage.label}>
                    <button
                      type="button"
                      onClick={() => setActiveStage(idx)}
                      className={cn(
                        "flex flex-col items-center gap-1 px-1.5 py-1 rounded-xl transition-all duration-300 cursor-pointer min-w-0",
                        isActive
                          ? "bg-[#F5C400]/20 text-[#FFD52A]"
                          : "text-slate-300 hover:text-white"
                      )}
                    >
                      <span
                        className={cn(
                          "w-6 h-6 rounded-full flex items-center justify-center border transition-all duration-300",
                          isActive
                            ? "bg-[#F5C400] text-[#081D35] border-[#FFD52A] scale-110 shadow-[0_0_12px_rgba(245,196,0,0.55)]"
                            : isPassed
                              ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                              : "bg-white/10 text-slate-300 border-white/15"
                        )}
                      >
                        <Icon className="w-3 h-3" />
                      </span>
                      <span className="text-[9.5px] font-bold whitespace-nowrap leading-none">
                        {stage.label}
                      </span>
                    </button>
                    {idx < LIFECYCLE_STAGES.length - 1 && (
                      <div className="flex-1 h-[2px] rounded-full bg-white/15 overflow-hidden min-w-[8px]">
                        <div
                          className={cn(
                            "h-full transition-all duration-500",
                            idx < activeStage
                              ? "w-full bg-[#F5C400]"
                              : idx === activeStage
                                ? "w-1/2 bg-[#FFD52A]"
                                : "w-0"
                          )}
                        />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* D. Central 2.5D Staffing Operations Illustration */}
          <StaffingIllustration />
        </div>

        {/* Subtle bottom spacer */}
        <div className="relative z-10 h-2" />
      </motion.section>

      {/* ==================== RIGHT PANEL (Desktop ~42% / Mobile Primary): Auth Panel ==================== */}
      <section className="flex-1 relative flex flex-col justify-between bg-[#FFFFFF] dark:bg-[#0C2138] px-5 sm:px-8 lg:px-10 xl:px-14 py-5 overflow-y-auto lg:overflow-hidden">
        {/* Top Row: Mobile Brand Header + Theme Toggle */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <StancoLogo />
          </div>
          <div className="hidden lg:flex items-center gap-2 text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
            <span className="w-2 h-2 rounded-full bg-[#10B981]" />
            <span>GSMS Enterprise Portal</span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-slate-200 dark:border-white/15 bg-[#F4F7FA] dark:bg-white/5 hover:border-[#F5C400] text-xs font-semibold text-[#102C4A] dark:text-slate-100 transition cursor-pointer"
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? (
              <>
                <Sun className="w-3.5 h-3.5 text-[#FFD52A]" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#102C4A]" />
                <span>Dark</span>
              </>
            )}
          </button>
        </div>

        {/* Mobile-Only Compact Product Context Banner */}
        <div className="lg:hidden mt-4 mb-2 rounded-2xl bg-gradient-to-r from-[#081D35] to-[#102C4A] text-white p-4 space-y-2.5 shadow-card">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-[10px] font-bold text-[#FFD52A]">
            <Sparkles className="w-3 h-3" />
            A STANCO Solutions Application
          </div>
          <h1 className="text-base font-extrabold leading-snug">
            STANCO <span className="text-[#FFD52A]">General Staffing Management System</span>
          </h1>
          <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-200">
            {LIFECYCLE_STAGES.map((st, idx) => (
              <React.Fragment key={st.label}>
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-full font-semibold",
                    idx === activeStage
                      ? "bg-[#F5C400] text-[#081D35]"
                      : "bg-white/10 text-slate-200"
                  )}
                >
                  {st.label}
                </span>
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Centered Login Card */}
        <div className="relative z-10 my-auto py-4 flex items-center justify-center">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="w-full max-w-[400px] space-y-5"
          >
            {/* A. Login Header with Actual STANCO Logo */}
            <div className="text-center space-y-2">
              <div className="flex justify-center mb-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/stanco-logo-light.png"
                  alt="STANCO Solutions"
                  className="h-9 w-auto object-contain block dark:hidden"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/stanco-logo-dark.png"
                  alt="STANCO Solutions"
                  className="h-9 w-auto object-contain hidden dark:block"
                />
              </div>
              <h2 className="text-2xl sm:text-[26px] font-extrabold text-[#102C4A] dark:text-white tracking-tight">
                Welcome to GSMS
              </h2>
              <p className="text-xs sm:text-[13px] text-[#64748B] dark:text-slate-300 leading-relaxed max-w-xs mx-auto">
                Sign in to manage staffing operations, track performance and drive your hiring goals.
              </p>
            </div>

            {/* Error Alert */}
            <AnimatePresence>
              {errorMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  role="alert"
                  className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
                >
                  {errorMsg}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* B. Email Address */}
              <div className="space-y-1.5">
                <label
                  htmlFor="login-email"
                  className="block text-xs font-bold text-[#102C4A] dark:text-slate-200"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#64748B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoFocus
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@stancosolutions.com"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#E8F0FA]/70 dark:bg-[#102C4A] border border-slate-200 dark:border-white/15 text-sm text-[#102C4A] dark:text-white placeholder:text-[#64748B]/75 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F5C400] focus:border-[#F5C400] focus:bg-white dark:focus:bg-[#123254] transition"
                  />
                </div>
              </div>

              {/* C. Password */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-bold text-[#102C4A] dark:text-slate-200"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotNote((v) => !v)}
                    className="text-[11.5px] font-semibold text-[#102C4A] dark:text-[#FFD52A] hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#64748B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPwd ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#E8F0FA]/70 dark:bg-[#102C4A] border border-slate-200 dark:border-white/15 text-sm text-[#102C4A] dark:text-white placeholder:text-[#64748B]/75 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F5C400] focus:border-[#F5C400] focus:bg-white dark:focus:bg-[#123254] transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748B] hover:text-[#102C4A] dark:text-slate-400 dark:hover:text-white transition cursor-pointer"
                    aria-label={showPwd ? "Hide password" : "Show password"}
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Honest Administrator Password Recovery Notice */}
              <AnimatePresence>
                {showForgotNote && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="rounded-xl bg-[#E8F0FA]/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3.5 py-2.5 text-[11.5px] text-[#102C4A] dark:text-slate-200 leading-relaxed">
                      Password resets are managed securely by your organization&apos;s Super Admin.
                      Contact{" "}
                      <a
                        href="mailto:admin@stancosolutions.com?subject=STANCO%20GSMS%20Password%20Reset%20Request"
                        className="font-bold underline text-[#102C4A] dark:text-[#FFD52A]"
                      >
                        admin@stancosolutions.com
                      </a>{" "}
                      to reset your credentials.
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* E. Prominent Golden-Yellow Sign In Button */}
              <motion.button
                type="submit"
                disabled={loading}
                whileHover={prefersReduced ? undefined : { y: -1 }}
                whileTap={prefersReduced ? undefined : { scale: 0.99 }}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#F5C400] via-[#FFD52A] to-[#F5C400] hover:brightness-105 text-[#102C4A] font-extrabold text-sm shadow-[0_8px_20px_-6px_rgba(245,196,0,0.65)] transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Sign In</span>
                  </>
                )}
              </motion.button>
            </form>

            {/* G. Security Footer */}
            <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#64748B] dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                Secure Role-Based Access
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-[#102C4A]/80 dark:text-slate-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                GSMS Portal
              </span>
            </div>
          </motion.div>
        </div>

        {/* Bottom Copyright */}
        <div className="relative z-10 text-center text-[11px] text-[#64748B] dark:text-slate-400">
          &copy; {new Date().getFullYear()} STANCO Solutions &middot; General Staffing Operations
        </div>
      </section>
    </div>
  );
}
