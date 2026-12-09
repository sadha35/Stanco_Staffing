import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayIso(): string {
  return formatIsoDate(new Date());
}

/**
 * Returns the Sunday–Saturday weekly target window (YYYY-MM-DD).
 * Automatically refreshes every Saturday night (23:59 -> Sunday 00:00).
 */
export function getRecruiterWeekRange(referenceDateIso?: string): {
  weekStart: string;
  weekEnd: string;
} {
  const base = referenceDateIso ? new Date(`${referenceDateIso}T12:00:00`) : new Date();
  const dayOfWeek = base.getDay(); // 0 = Sunday, 6 = Saturday
  const start = new Date(base);
  start.setDate(base.getDate() - dayOfWeek);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return {
    weekStart: formatIsoDate(start),
    weekEnd: formatIsoDate(end),
  };
}

export function parsePeriodRange(
  startStr?: string | null,
  endStr?: string | null,
  preset?: string | null,
  yearParam?: string | number | null
): { startDate: string; endDate: string; activePreset: string; selectedYear: number } {
  const today = new Date();
  const parsedYear = Number(yearParam);
  const selectedYear =
    Number.isInteger(parsedYear) && parsedYear >= 2020 && parsedYear <= 2035
      ? parsedYear
      : today.getFullYear();

  const dayOfWeek = (today.getDay() + 6) % 7; // Monday = 0
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - dayOfWeek);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);

  if (preset === "daily" || preset === "today") {
    const t = formatIsoDate(today);
    return { startDate: t, endDate: t, activePreset: "today", selectedYear };
  }
  if (preset === "this_week" || preset === "weekly") {
    return {
      startDate: formatIsoDate(weekStart),
      endDate: formatIsoDate(weekEnd),
      activePreset: "this_week",
      selectedYear,
    };
  }
  if (preset === "this_month" || preset === "monthly") {
    const mStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const mEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return {
      startDate: formatIsoDate(mStart),
      endDate: formatIsoDate(mEnd),
      activePreset: "this_month",
      selectedYear,
    };
  }
  if (preset === "this_quarter") {
    const qIdx = Math.floor(today.getMonth() / 3);
    const qStart = new Date(selectedYear, qIdx * 3, 1);
    const qEnd = new Date(selectedYear, qIdx * 3 + 3, 0);
    return {
      startDate: formatIsoDate(qStart),
      endDate: formatIsoDate(qEnd),
      activePreset: "this_quarter",
      selectedYear,
    };
  }
  if (preset === "this_year") {
    return {
      startDate: `${selectedYear}-01-01`,
      endDate: `${selectedYear}-12-31`,
      activePreset: "this_year",
      selectedYear,
    };
  }
  if (preset === "q1" || preset === "q2" || preset === "q3" || preset === "q4") {
    const quarterIndex = Number(preset.slice(1)) - 1; // 0..3
    const qStart = new Date(selectedYear, quarterIndex * 3, 1);
    const qEnd = new Date(selectedYear, quarterIndex * 3 + 3, 0);
    return {
      startDate: formatIsoDate(qStart),
      endDate: formatIsoDate(qEnd),
      activePreset: preset,
      selectedYear,
    };
  }

  const validIso = (s?: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
  const todayIso = formatIsoDate(today);
  let s = validIso(startStr) ?? todayIso;
  let e = validIso(endStr) ?? todayIso;
  if (e < s) {
    [s, e] = [e, s];
  }

  const isDefaultToday = s === todayIso && e === todayIso;
  return {
    startDate: s,
    endDate: e,
    activePreset: isDefaultToday ? "today" : "custom",
    selectedYear,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Parent recruitment source options (shown in dropdowns) */
export const ACTIVE_SOURCE_TYPE_OPTIONS: Record<string, string> = {
  FIELD_SOURCING: "Field Sourcing",
  SOCIAL_MEDIA: "Social Media",
  REFERRAL: "Referral",
  INTERNAL_REFERRAL: "Internal Referral",
  VENDOR: "Vendor",
  DRIVE: "Drive",
  CAMPUS: "Campus",
  WALK_IN: "Walk-in",
  DIRECT: "Direct Sourcing",
  OTHER: "Other",
};

/** Full map including legacy JOB_PORTAL for displaying historical records */
export const SOURCE_TYPE_LABELS: Record<string, string> = {
  ...ACTIVE_SOURCE_TYPE_OPTIONS,
  JOB_PORTAL: "Job Portal",
};

export const SOCIAL_MEDIA_SUB_OPTIONS = ["NGO", "WhatsApp", "Instagram", "YouTube"] as const;
export const REFERRAL_SUB_OPTIONS = ["Internal Referral", "External Referral"] as const;

export const SOURCING_CHANNEL_KEYS = [
  "Field Sourcing",
  "Employee Referral",
  "Social Media",
  "Vendor",
  "Drive",
  "Campus",
  "Direct / Other",
] as const;

export type SourcingChannelName = (typeof SOURCING_CHANNEL_KEYS)[number];

/** Canonical mapping from recruitment source + sub-source to Sourcing Channel */
export function mapToSourcingChannel(
  sourceType: string,
  sourceDetail?: string | null
): SourcingChannelName | null {
  const st = (sourceType || "").trim().toUpperCase();
  const sd = (sourceDetail || "").trim().toLowerCase();

  if (st === "JOB_PORTAL") return null; // Excluded from Sourcing Channels per spec
  if (st === "FIELD_SOURCING" || sd === "field sourcing") return "Field Sourcing";
  if (
    st === "INTERNAL_REFERRAL" ||
    st === "REFERRAL" ||
    sd === "internal referral" ||
    sd === "external referral"
  ) {
    return "Employee Referral";
  }
  if (
    st === "SOCIAL_MEDIA" ||
    ["ngo", "whatsapp", "instagram", "youtube"].includes(sd)
  ) {
    return "Social Media";
  }
  if (st === "VENDOR") return "Vendor";
  if (st === "DRIVE") return "Drive";
  if (st === "CAMPUS") return "Campus";
  return "Direct / Other";
}

/** Active operational Current Status options (Selected replaced with To Be Joined) */
export const ACTIVE_CANDIDATE_STATUS_OPTIONS: Record<string, string> = {
  SOURCED: "Sourced",
  TO_BE_INTERVIEWED: "To Be Interviewed",
  INTERVIEW_SCHEDULED: "Interview Scheduled",
  SECOND_ROUND_INTERVIEW: "2nd Round Interview",
  POSTPONED: "Postponed",
  NOT_INTERESTED: "Not Interested",
  TO_BE_JOINED: "To Be Joined",
  JOINED: "Joined",
  REJECTED: "Rejected",
  ON_HOLD: "On Hold",
};

/** Full label map including historical statuses so existing DB records render cleanly */
export const CANDIDATE_STATUS_LABELS: Record<string, string> = {
  ...ACTIVE_CANDIDATE_STATUS_OPTIONS,
  SELECTED: "To Be Joined",
  SHORTLISTED: "Shortlisted",
  INTERVIEWED: "Interviewed",
  OFFERED: "To Be Joined (Legacy)",
  BILLED: "Billed",
};

export const VENDOR_APPROVAL_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted for Approval",
  UNDER_REVIEW: "Under Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export const FINAL_STATUS_OPTIONS = [
  "",
  "Pending",
  "To Be Joined",
  "Joined",
  "Rejected",
  "Not Interested",
  "Backed Out",
  "On Hold",
] as const;

export const GENDER_OPTIONS = ["", "Male", "Female", "Other"] as const;

export const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  BUSINESS_HEAD: "Business Head",
  MANAGER: "Manager",
  RECRUITER: "Recruiter",
};
