/**
 * Deterministic Internal Referral Eligibility & Reminder Calculation Service
 *
 * Uses organization-configured ReferralConfig (eligibilityDaysAfterDoj, paymentAmount, reminderLeadDays).
 * Never hardcodes an assumed payout amount or eligibility period.
 */

export interface ReferralRuleConfig {
  eligibilityDaysAfterDoj: number;
  paymentAmount: number;
  currency: string;
  reminderLeadDays: number;
  isActive: boolean;
}

export interface ReferralEvaluation {
  eligibleDate: string | null;
  reminderDate: string | null;
  daysElapsed: number | null;
  daysRemaining: number | null;
  computedStatus: "PENDING" | "ELIGIBLE" | "PAID" | "INELIGIBLE";
  reminderDue: boolean;
  summary: string;
}

export function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00Z`);
  const target = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
  return target.toISOString().slice(0, 10);
}

export function evaluateInternalReferral(params: {
  doj?: string | null;
  eligibilityDays: number;
  reminderLeadDays?: number;
  currentPaymentStatus?: string;
}): ReferralEvaluation {
  const current = (params.currentPaymentStatus || "PENDING").toUpperCase();
  const leadDays = Math.max(0, params.reminderLeadDays ?? 3);

  if (current === "PAID") {
    const eligibleDate =
      params.doj && /^\d{4}-\d{2}-\d{2}$/.test(params.doj)
        ? addDaysIso(params.doj, params.eligibilityDays)
        : null;
    return {
      eligibleDate,
      reminderDate:
        eligibleDate ? addDaysIso(eligibleDate, -leadDays) : null,
      daysElapsed: null,
      daysRemaining: 0,
      computedStatus: "PAID",
      reminderDue: false,
      summary: "Referral payout completed.",
    };
  }

  if (current === "INELIGIBLE") {
    return {
      eligibleDate: null,
      reminderDate: null,
      daysElapsed: null,
      daysRemaining: null,
      computedStatus: "INELIGIBLE",
      reminderDue: false,
      summary: "Marked ineligible for referral payout.",
    };
  }

  if (!params.doj || !/^\d{4}-\d{2}-\d{2}$/.test(params.doj)) {
    return {
      eligibleDate: null,
      reminderDate: null,
      daysElapsed: null,
      daysRemaining: null,
      computedStatus: "PENDING",
      reminderDue: false,
      summary: `Awaiting confirmed Date of Joining (${params.eligibilityDays}-day eligibility rule).`,
    };
  }

  const eligibleDate = addDaysIso(params.doj, params.eligibilityDays);
  const reminderDate = addDaysIso(eligibleDate, -leadDays);

  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dojUtc = new Date(`${params.doj}T00:00:00Z`);
  const reminderUtc = new Date(`${reminderDate}T00:00:00Z`);

  const daysElapsed = Math.floor((todayUtc.getTime() - dojUtc.getTime()) / (24 * 60 * 60 * 1000));
  const daysRemaining = Math.max(params.eligibilityDays - daysElapsed, 0);
  const isEligible = daysElapsed >= params.eligibilityDays;
  const reminderDue = todayUtc.getTime() >= reminderUtc.getTime();

  return {
    eligibleDate,
    reminderDate,
    daysElapsed,
    daysRemaining,
    computedStatus: isEligible ? "ELIGIBLE" : "PENDING",
    reminderDue,
    summary: isEligible
      ? `Eligible for referral payout since ${eligibleDate} (${daysElapsed}/${params.eligibilityDays} days).`
      : `${daysRemaining} day(s) remaining until eligibility on ${eligibleDate}.`,
  };
}
