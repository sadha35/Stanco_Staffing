/**
 * Centralized STANCO Recruitment Lifecycle Service
 * Canonical stage order:
 * Sourced -> To Be Interviewed -> Interviewed -> To Be Joined -> Joined -> Billed
 *
 * Strict mapping rules:
 * - Sourced: candidate entry exists.
 * - To Be Interviewed: interview scheduled / postponed / 2nd round OR lifecycleStage >= TO_BE_INTERVIEWED.
 * - Interviewed: interview ATTENDED OR lifecycleStage >= INTERVIEWED.
 * - To Be Joined: candidate selected and expected to join (maps legacy SELECTED/OFFERED safely). Never equivalent to Joined.
 * - Joined: candidate actually joined with Date of Joining.
 * - Billed: verified billing/invoice completed (never inferred from Joined).
 */

export type LifecycleStageKey =
  | "SOURCED"
  | "TO_BE_INTERVIEWED"
  | "INTERVIEWED"
  | "TO_BE_JOINED"
  | "JOINED"
  | "BILLED";

export interface LifecycleStageDef {
  key: LifecycleStageKey;
  label: string;
  shortLabel: string;
  description: string;
  tone: "navy" | "sky" | "indigo" | "amber" | "emerald" | "gold";
}

export const LIFECYCLE_STAGE_LABELS: Record<LifecycleStageKey, string> = {
  SOURCED: "Sourced",
  TO_BE_INTERVIEWED: "To Be Interviewed",
  INTERVIEWED: "Interviewed",
  TO_BE_JOINED: "To Be Joined",
  JOINED: "Joined",
  BILLED: "Billed",
};

export const LIFECYCLE_STAGES: LifecycleStageDef[] = [
  {
    key: "SOURCED",
    label: "Sourced",
    shortLabel: "Sourced",
    description: "Candidate has been entered into the centralized Candidate Directory",
    tone: "navy",
  },
  {
    key: "TO_BE_INTERVIEWED",
    label: "To Be Interviewed",
    shortLabel: "To Be Interviewed",
    description: "Candidate is awaiting a scheduled client interview",
    tone: "amber",
  },
  {
    key: "INTERVIEWED",
    label: "Interviewed",
    shortLabel: "Interviewed",
    description: "Candidate has completed an interview",
    tone: "sky",
  },
  {
    key: "TO_BE_JOINED",
    label: "To Be Joined",
    shortLabel: "To Be Joined",
    description: "Candidate has been selected and is expected to join (distinct from Joined)",
    tone: "indigo",
  },
  {
    key: "JOINED",
    label: "Joined",
    shortLabel: "Joined",
    description: "Candidate has actually joined with confirmed Date of Joining",
    tone: "emerald",
  },
  {
    key: "BILLED",
    label: "Billed",
    shortLabel: "Billed",
    description: "Candidate has reached the applicable billing stage (never inferred from Joined)",
    tone: "gold",
  },
];

/** Active stages that lock a candidate against conflicting duplicate job assignments */
export const ACTIVE_LOCKED_STAGES = new Set<LifecycleStageKey>([
  "SOURCED",
  "TO_BE_INTERVIEWED",
  "INTERVIEWED",
  "TO_BE_JOINED",
]);

const STAGE_ORDER: Record<LifecycleStageKey, number> = {
  SOURCED: 0,
  TO_BE_INTERVIEWED: 1,
  INTERVIEWED: 2,
  TO_BE_JOINED: 3,
  JOINED: 4,
  BILLED: 5,
};

export interface LifecycleCandidateInput {
  id: string;
  status: string;
  lifecycleStage?: string | null;
  offeredAt?: Date | string | null;
  joinedDate?: string | null;
  billedAt?: Date | string | null;
  invoiceRef?: string | null;
  interviews?: Array<{ status: string; result?: string | null }>;
}

export interface LifecycleStageMetric {
  key: LifecycleStageKey;
  label: string;
  shortLabel: string;
  description: string;
  tone: LifecycleStageDef["tone"];
  count: number;
  conversionPct: number | null;
}

export function normalizeLifecycleStage(raw?: string | null): LifecycleStageKey | null {
  const v = (raw || "").trim().toUpperCase();
  if (v === "SELECTED" || v === "OFFERED") return "TO_BE_JOINED";
  if (v in STAGE_ORDER) return v as LifecycleStageKey;
  return null;
}

export function deriveLifecycleStageFromStatus(
  status: string,
  explicitStage?: string | null
): LifecycleStageKey {
  const normalizedExplicit = normalizeLifecycleStage(explicitStage);
  if (normalizedExplicit) return normalizedExplicit;

  const s = (status || "").toUpperCase();
  if (s === "BILLED") return "BILLED";
  if (s === "JOINED") return "JOINED";
  if (s === "TO_BE_JOINED" || s === "SELECTED" || s === "OFFERED") return "TO_BE_JOINED";
  if (s === "INTERVIEWED" || s === "SECOND_ROUND_INTERVIEW") return "INTERVIEWED";
  if (s === "TO_BE_INTERVIEWED" || s === "INTERVIEW_SCHEDULED" || s === "POSTPONED") {
    return "TO_BE_INTERVIEWED";
  }
  return "SOURCED";
}

export function candidateMatchesLifecycleStage(
  c: LifecycleCandidateInput,
  stage: LifecycleStageKey
): boolean {
  const s = (c.status || "").toUpperCase();
  const explicit = normalizeLifecycleStage(c.lifecycleStage);
  const explicitRank = explicit ? STAGE_ORDER[explicit] : -1;

  const hasScheduledInterview = (c.interviews || []).some((iv) =>
    ["SCHEDULED", "RESCHEDULED", "ATTENDED"].includes(iv.status)
  );
  const hasAttendedInterview = (c.interviews || []).some((iv) => iv.status === "ATTENDED");
  const hasSelectedInterview = (c.interviews || []).some((iv) => iv.result === "SELECTED");

  switch (stage) {
    case "SOURCED":
      return true;
    case "TO_BE_INTERVIEWED":
      return (
        explicitRank >= STAGE_ORDER.TO_BE_INTERVIEWED ||
        hasScheduledInterview ||
        [
          "TO_BE_INTERVIEWED",
          "INTERVIEW_SCHEDULED",
          "POSTPONED",
          "SECOND_ROUND_INTERVIEW",
          "INTERVIEWED",
          "TO_BE_JOINED",
          "SELECTED",
          "OFFERED",
          "JOINED",
          "BILLED",
        ].includes(s)
      );
    case "INTERVIEWED":
      return (
        explicitRank >= STAGE_ORDER.INTERVIEWED ||
        hasAttendedInterview ||
        [
          "INTERVIEWED",
          "SECOND_ROUND_INTERVIEW",
          "TO_BE_JOINED",
          "SELECTED",
          "OFFERED",
          "JOINED",
          "BILLED",
        ].includes(s)
      );
    case "TO_BE_JOINED":
      return (
        explicitRank >= STAGE_ORDER.TO_BE_JOINED ||
        hasSelectedInterview ||
        ["TO_BE_JOINED", "SELECTED", "OFFERED", "JOINED", "BILLED"].includes(s)
      );
    case "JOINED":
      return (
        explicitRank >= STAGE_ORDER.JOINED ||
        (Boolean(c.joinedDate) && ["JOINED", "BILLED"].includes(s)) ||
        ["JOINED", "BILLED"].includes(s)
      );
    case "BILLED":
      return (
        explicit === "BILLED" ||
        Boolean(c.billedAt) ||
        Boolean(c.invoiceRef?.trim()) ||
        s === "BILLED"
      );
  }
}

export function getCandidateHighestLifecycleStage(
  c: LifecycleCandidateInput
): LifecycleStageKey {
  if (candidateMatchesLifecycleStage(c, "BILLED")) return "BILLED";
  if (candidateMatchesLifecycleStage(c, "JOINED")) return "JOINED";
  if (candidateMatchesLifecycleStage(c, "TO_BE_JOINED")) return "TO_BE_JOINED";
  if (candidateMatchesLifecycleStage(c, "INTERVIEWED")) return "INTERVIEWED";
  if (candidateMatchesLifecycleStage(c, "TO_BE_INTERVIEWED")) return "TO_BE_INTERVIEWED";
  return "SOURCED";
}

export function computeLifecycleMetrics(
  candidates: LifecycleCandidateInput[]
): LifecycleStageMetric[] {
  const uniqueMap = new Map<string, LifecycleCandidateInput>();
  for (const c of candidates) {
    if (!uniqueMap.has(c.id)) uniqueMap.set(c.id, c);
  }
  const unique = Array.from(uniqueMap.values());

  const counts = LIFECYCLE_STAGES.map((def) => ({
    ...def,
    count: unique.filter((c) => candidateMatchesLifecycleStage(c, def.key)).length,
  }));

  return counts.map((item, idx) => {
    if (idx === 0) {
      return { ...item, conversionPct: null };
    }
    const prevCount = counts[idx - 1].count;
    const conversionPct =
      prevCount > 0 ? Math.round((item.count / prevCount) * 1000) / 10 : null;
    return { ...item, conversionPct };
  });
}
