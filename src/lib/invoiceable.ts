/**
 * Centralized Vendor Invoiceable Days Calculation Service
 *
 * Convention (configurable pending explicit client confirmation):
 * - Calendar days counted from Date of Joining (exclusive of DOJ: eligibleDate = DOJ + invoiceableDays).
 * - Never automatically marks a candidate as Billed or generates an invoice.
 * - Uses the snapshotted vendorInvoiceableDaysSnapshot when present so later vendor edits
 *   do not rewrite historical agreement calculations.
 */

export interface InvoiceableEvaluation {
  configured: boolean;
  invoiceableDays: number | null;
  joinedDate: string | null;
  eligibleDate: string | null;
  daysElapsed: number | null;
  daysRemaining: number | null;
  status: "NOT_CONFIGURED" | "PENDING_JOINING" | "IN_WINDOW" | "ELIGIBLE" | "BILLED";
  summary: string;
}

export function evaluateVendorInvoiceability(params: {
  sourceType: string;
  vendorInvoiceableDaysSnapshot?: number | null;
  vendorCurrentInvoiceableDays?: number | null;
  joinedDate?: string | null;
  status?: string;
  billedAt?: Date | string | null;
  invoiceRef?: string | null;
}): InvoiceableEvaluation | null {
  if (params.sourceType !== "VENDOR") return null;

  const effectiveDays =
    params.vendorInvoiceableDaysSnapshot ?? params.vendorCurrentInvoiceableDays ?? null;

  if (effectiveDays === null || effectiveDays <= 0) {
    return {
      configured: false,
      invoiceableDays: null,
      joinedDate: params.joinedDate || null,
      eligibleDate: null,
      daysElapsed: null,
      daysRemaining: null,
      status: "NOT_CONFIGURED",
      summary: "Vendor Invoiceable Days not configured — update Vendor Master before billing validation.",
    };
  }

  const isBilled =
    params.status === "BILLED" ||
    Boolean(params.billedAt) ||
    Boolean(params.invoiceRef?.trim());

  if (!params.joinedDate || !/^\d{4}-\d{2}-\d{2}$/.test(params.joinedDate)) {
    return {
      configured: true,
      invoiceableDays: effectiveDays,
      joinedDate: null,
      eligibleDate: null,
      daysElapsed: null,
      daysRemaining: null,
      status: isBilled ? "BILLED" : "PENDING_JOINING",
      summary: `${effectiveDays} invoiceable days configured; awaiting Date of Joining.`,
    };
  }

  const doj = new Date(`${params.joinedDate}T00:00:00Z`);
  const eligible = new Date(doj.getTime() + effectiveDays * 24 * 60 * 60 * 1000);
  const eligibleIso = eligible.toISOString().slice(0, 10);

  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const daysElapsed = Math.floor((todayUtc.getTime() - doj.getTime()) / (24 * 60 * 60 * 1000));
  const daysRemaining = Math.max(effectiveDays - daysElapsed, 0);

  if (isBilled) {
    return {
      configured: true,
      invoiceableDays: effectiveDays,
      joinedDate: params.joinedDate,
      eligibleDate: eligibleIso,
      daysElapsed,
      daysRemaining: 0,
      status: "BILLED",
      summary: `Billed (agreement: ${effectiveDays} days from ${params.joinedDate}).`,
    };
  }

  if (daysElapsed >= effectiveDays) {
    return {
      configured: true,
      invoiceableDays: effectiveDays,
      joinedDate: params.joinedDate,
      eligibleDate: eligibleIso,
      daysElapsed,
      daysRemaining: 0,
      status: "ELIGIBLE",
      summary: `Eligible for billing since ${eligibleIso} (${daysElapsed}/${effectiveDays} days completed).`,
    };
  }

  return {
    configured: true,
    invoiceableDays: effectiveDays,
    joinedDate: params.joinedDate,
    eligibleDate: eligibleIso,
    daysElapsed,
    daysRemaining,
    status: "IN_WINDOW",
    summary: `${daysRemaining} day(s) remaining until ${eligibleIso} (${effectiveDays}-day window).`,
  };
}
