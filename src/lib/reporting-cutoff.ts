import { prisma } from "./prisma";

export type LateSubmissionPolicy = "ALLOW_WITH_REMARK" | "FLAG_LATE" | "BLOCK";

export interface ReportingConfigState {
  id?: string;
  organizationId: string;
  cutoffTime: string; // HH:mm
  timeZone: string;
  effectiveFrom: string; // YYYY-MM-DD
  gracePeriodMinutes: number;
  lateSubmissionPolicy: LateSubmissionPolicy;
  reminderLeadMinutes: number;
  isActive: boolean;
}

export interface CutoffEvaluation {
  cutoffStatus: "ON_TIME" | "LATE";
  isLate: boolean;
  isBlocked: boolean;
  requiresLateRemark: boolean;
  cutoffTime: string;
  timeZone: string;
  gracePeriodMinutes: number;
  policy: LateSubmissionPolicy;
  currentLocalDate: string;
  currentLocalTime: string;
  minutesPastCutoff: number;
}

export async function getOrgReportingConfig(organizationId: string): Promise<ReportingConfigState> {
  const existing = await prisma.reportingConfig.findUnique({
    where: { organizationId },
  });

  if (existing) {
    return {
      id: existing.id,
      organizationId: existing.organizationId,
      cutoffTime: existing.cutoffTime || "19:00",
      timeZone: existing.timeZone || "Asia/Kolkata",
      effectiveFrom: existing.effectiveFrom || "2026-01-01",
      gracePeriodMinutes: existing.gracePeriodMinutes ?? 15,
      lateSubmissionPolicy:
        (existing.lateSubmissionPolicy as LateSubmissionPolicy) || "ALLOW_WITH_REMARK",
      reminderLeadMinutes: existing.reminderLeadMinutes ?? 30,
      isActive: existing.isActive,
    };
  }

  return {
    organizationId,
    cutoffTime: "19:00",
    timeZone: "Asia/Kolkata",
    effectiveFrom: "2026-01-01",
    gracePeriodMinutes: 15,
    lateSubmissionPolicy: "ALLOW_WITH_REMARK",
    reminderLeadMinutes: 30,
    isActive: true,
  };
}

function getLocalDateAndMinutes(now: Date, timeZone: string): {
  dateStr: string;
  timeStr: string;
  totalMinutes: number;
} {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const map: Record<string, string> = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    const year = map.year || String(now.getFullYear());
    const month = map.month || String(now.getMonth() + 1).padStart(2, "0");
    const day = map.day || String(now.getDate()).padStart(2, "0");
    const hour = Number(map.hour ?? now.getHours()) % 24;
    const minute = Number(map.minute ?? now.getMinutes());

    return {
      dateStr: `${year}-${month}-${day}`,
      timeStr: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
      totalMinutes: hour * 60 + minute,
    };
  } catch {
    const dateStr = now.toISOString().slice(0, 10);
    const hour = now.getHours();
    const minute = now.getMinutes();
    return {
      dateStr,
      timeStr: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
      totalMinutes: hour * 60 + minute,
    };
  }
}

export function evaluateCutoffStatus(
  config: ReportingConfigState,
  reportDate: string,
  now: Date = new Date()
): CutoffEvaluation {
  const local = getLocalDateAndMinutes(now, config.timeZone);
  const [cutH, cutM] = (config.cutoffTime || "19:00").split(":").map((n) => Number(n) || 0);
  const cutoffMinutesWithGrace = cutH * 60 + cutM + Math.max(0, config.gracePeriodMinutes || 0);

  let isLate = false;
  let minutesPastCutoff = 0;

  if (config.isActive && reportDate >= config.effectiveFrom) {
    if (local.dateStr > reportDate) {
      // Submitted on a later calendar day than the reportDate
      isLate = true;
      minutesPastCutoff = Math.max(1, 24 * 60 - cutoffMinutesWithGrace + local.totalMinutes);
    } else if (local.dateStr === reportDate && local.totalMinutes > cutoffMinutesWithGrace) {
      isLate = true;
      minutesPastCutoff = local.totalMinutes - cutoffMinutesWithGrace;
    }
  }

  return {
    cutoffStatus: isLate ? "LATE" : "ON_TIME",
    isLate,
    isBlocked: isLate && config.lateSubmissionPolicy === "BLOCK",
    requiresLateRemark: isLate && config.lateSubmissionPolicy === "ALLOW_WITH_REMARK",
    cutoffTime: config.cutoffTime,
    timeZone: config.timeZone,
    gracePeriodMinutes: config.gracePeriodMinutes,
    policy: config.lateSubmissionPolicy,
    currentLocalDate: local.dateStr,
    currentLocalTime: local.timeStr,
    minutesPastCutoff,
  };
}
