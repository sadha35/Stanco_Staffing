"use client";

import React, { useEffect } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AnimatePresence, motion } from "framer-motion";
import { X, AlertTriangle, ChevronDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/* ---------- Button ---------- */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFCB05] focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
  {
    variants: {
      variant: {
        primary:
          "bg-[#102840] text-white hover:bg-[#173654] shadow-soft dark:bg-[#FFCB05] dark:text-[#102840] dark:hover:bg-[#E6B600]",
        gold: "bg-[#FFCB05] text-[#102840] hover:bg-[#E6B600] shadow-soft",
        secondary:
          "bg-card text-foreground border border-border hover:border-[#FFCB05] hover:bg-muted/60",
        ghost: "text-muted-foreground hover:text-foreground hover:bg-muted/70",
        destructive:
          "bg-rose-600 text-white hover:bg-rose-700 shadow-soft dark:bg-rose-600 dark:hover:bg-rose-500",
        success:
          "bg-emerald-600 text-white hover:bg-emerald-700 shadow-soft",
      },
      size: {
        sm: "h-8 px-3 text-xs rounded-lg",
        md: "h-10 px-4 text-sm",
        lg: "h-11 px-6 text-sm",
        icon: "h-9 w-9 p-0 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  loading,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
}

/* ---------- Card ---------- */
export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl bg-card text-card-foreground border border-border shadow-card",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/* ---------- KPI Card (TripTally-inspired clean circular icon badge + bold figure) ---------- */
export function KpiCard({
  label,
  value,
  subtext,
  icon,
  tone = "navy",
  className,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  tone?: "navy" | "gold" | "emerald" | "sky" | "amber" | "rose";
  className?: string;
}) {
  const toneStyles: Record<string, string> = {
    navy: "bg-[#102840]/10 text-[#102840] dark:bg-[#FFCB05]/15 dark:text-[#FFCB05]",
    gold: "bg-[#FFCB05]/20 text-[#9A7800] dark:bg-[#FFCB05]/20 dark:text-[#FFCB05]",
    emerald: "bg-emerald-500/12 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400",
    sky: "bg-sky-500/12 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400",
    amber: "bg-amber-500/15 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400",
    rose: "bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400",
  };

  return (
    <div
      className={cn(
        "rounded-2xl bg-card p-3.5 shadow-card hover:shadow-float transition-shadow duration-200 flex items-center gap-3",
        className
      )}
    >
      <div
        className={cn(
          "w-11 h-11 rounded-full flex items-center justify-center shrink-0",
          toneStyles[tone]
        )}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground leading-snug break-words">
          {label}
        </div>
        <div className="text-2xl font-extrabold font-heading tabular-nums text-foreground leading-tight mt-0.5">
          {value}
        </div>
        {subtext && (
          <div className="text-xs text-muted-foreground leading-snug break-words mt-0.5">{subtext}</div>
        )}
      </div>
    </div>
  );
}

/* ---------- Status Badge ---------- */
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const map: Record<string, string> = {
    ACTIVE: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
    OPEN: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
    APPROVED: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
    JOINED: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300",
    ATTENDED: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
    SELECTED: "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:text-sky-300",
    INTERVIEW_SCHEDULED: "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:text-sky-300",
    SCHEDULED: "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:text-sky-300",
    SHORTLISTED: "bg-indigo-500/12 text-indigo-700 border-indigo-500/25 dark:text-indigo-300",
    SOURCED: "bg-slate-500/12 text-slate-700 border-slate-500/25 dark:text-slate-300",
    URGENT_HIRING: "bg-[#FFCB05] text-[#102840] border-[#E6B600]",
    PENDING: "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300",
    ON_HOLD: "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300",
    RESCHEDULED: "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300",
    DRAFT: "bg-slate-500/12 text-slate-600 border-slate-500/25 dark:text-slate-300",
    RETURNED: "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:text-rose-300",
    CLOSED: "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:text-rose-300",
    INACTIVE: "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:text-rose-300",
    REJECTED: "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:text-rose-300",
    NO_SHOW: "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:text-rose-300",
    CANCELLED: "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:text-rose-300",
  };

  const formatted =
    label ||
    status
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap",
        map[status] || "bg-muted text-muted-foreground border-border"
      )}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      {formatted}
    </span>
  );
}

/* ---------- Inputs ---------- */
export const inputBaseClass =
  "w-full h-10 rounded-xl border border-input bg-card dark:bg-[#1E293B] px-3.5 text-sm leading-none text-foreground placeholder:text-muted-foreground transition focus:outline-none focus:border-[#FFCB05] focus:ring-2 focus:ring-[#FFCB05]/25 disabled:opacity-50";

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputBaseClass, "pt-[2px]", className)} {...props} />;
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative w-full">
      <select
        className={cn(
          "stanco-select appearance-none w-full h-10 rounded-xl border border-input bg-card dark:bg-[#1E293B] pl-3.5 pr-9 pt-[11px] pb-[9px] text-sm leading-none whitespace-nowrap text-foreground transition focus:outline-none focus:border-[#FFCB05] focus:ring-2 focus:ring-[#FFCB05]/25 disabled:opacity-50 disabled:cursor-not-allowed",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="w-4 h-4 text-muted-foreground pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
    </div>
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-xl border border-input bg-card dark:bg-[#1E293B] px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground transition focus:outline-none focus:border-[#FFCB05] focus:ring-2 focus:ring-[#FFCB05]/25 disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

export function FormField({
  label,
  required,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label className="block text-xs font-semibold text-foreground/85">
        {label}
        {required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/* ---------- Slide-Over Drawer ---------- */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  widthClass = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  widthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0A1929]/60 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
            className={cn(
              "relative z-10 w-full h-full bg-card border-l border-border shadow-2xl flex flex-col",
              widthClass
            )}
          >
            <div className="px-6 py-4 bg-[#102840] text-white flex items-center justify-between gap-4 border-b border-white/10">
              <div className="min-w-0">
                <h3 className="text-base font-bold leading-snug break-words">{title}</h3>
                {subtitle && <p className="text-xs text-slate-300 mt-0.5 leading-snug break-words">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition"
                aria-label="Close drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ---------- Modal ---------- */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0A1929]/65 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
            className={cn(
              "relative z-10 w-full max-h-[90vh] bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col",
              maxWidthClass
            )}
          >
            <div className="px-6 py-4 bg-[#102840] text-white flex items-center justify-between gap-4 border-b border-white/10 shrink-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold leading-snug break-words">{title}</h3>
                {subtitle && <p className="text-xs text-slate-300 mt-0.5 leading-snug break-words">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ---------- Confirm Delete Dialog ---------- */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Delete",
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
}) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0A1929]/65 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="relative z-10 w-full max-w-md bg-card border border-border rounded-2xl shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-foreground">{title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={loading}>
                Cancel
              </Button>
              <Button type="button" variant="destructive" size="sm" onClick={onConfirm} loading={loading}>
                {confirmLabel}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ---------- Empty State ---------- */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground mb-3">
        {icon}
      </div>
      <h4 className="text-sm font-bold text-foreground">{title}</h4>
      <p className="text-xs text-muted-foreground max-w-sm mt-1">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
