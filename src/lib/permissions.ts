import { prisma } from "./prisma";
import type { SessionUser, UserRole } from "./auth";

export type DataScope = "OWN" | "ASSIGNED" | "TEAM" | "ORG";

export type FeatureKey =
  | "CANDIDATE_DIRECTORY"
  | "MY_SOURCED_CANDIDATES"
  | "TARGET_MONITOR"
  | "RECRUITER_PERFORMANCE"
  | "DAILY_REPORT"
  | "VENDOR_COLLEGE_MANAGEMENT"
  | "CLIENT_REQUIREMENT_MANAGEMENT"
  | "INSTANT_REPORTS"
  | "BUSINESS_HEAD_ANALYTICS"
  | "ADMIN_CONFIGURATION";

export interface FeatureDefinition {
  key: FeatureKey;
  label: string;
  description: string;
}

export const FEATURE_DEFINITIONS: FeatureDefinition[] = [
  {
    key: "CANDIDATE_DIRECTORY",
    label: "Candidate Directory",
    description: "Central organization candidate database, conflict visibility, and reassignment",
  },
  {
    key: "MY_SOURCED_CANDIDATES",
    label: "My Sourced Candidates",
    description: "Recruiter's personal sourced candidate pipeline, filtering, and export",
  },
  {
    key: "TARGET_MONITOR",
    label: "Recruiter Target Monitor",
    description: "Date-wise sourcing, joining, billing, and weekly target achievement tracking",
  },
  {
    key: "RECRUITER_PERFORMANCE",
    label: "Recruiter Performance Monitor",
    description: "Manager-level recruiter analytics, detail drawer, and side-by-side comparison",
  },
  {
    key: "DAILY_REPORT",
    label: "Daily Report",
    description: "Daily report submission, cut-off compliance, and Manager verification",
  },
  {
    key: "VENDOR_COLLEGE_MANAGEMENT",
    label: "Vendor & College Management",
    description: "Unified vendor directory, college directory, onboarding, approval, and bulk import",
  },
  {
    key: "CLIENT_REQUIREMENT_MANAGEMENT",
    label: "Client & Requirement Management",
    description: "Client onboarding, job requirements, deadlines, recruiter & vendor allocations",
  },
  {
    key: "INSTANT_REPORTS",
    label: "Instant Report Generation",
    description: "Custom report builder with field selection, filters, preview, and Excel/CSV export",
  },
  {
    key: "BUSINESS_HEAD_ANALYTICS",
    label: "Business Head Analytics",
    description: "Executive KPI dashboard, lifecycle funnel, client fill rates, and leaderboard",
  },
  {
    key: "ADMIN_CONFIGURATION",
    label: "Admin Configuration",
    description: "User visibility & access control, reporting cut-off configuration, and governance",
  },
];

export interface EffectivePermission {
  featureKey: FeatureKey;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canExport: boolean;
  dataScope: DataScope;
}

const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, Record<FeatureKey, Omit<EffectivePermission, "featureKey">>> = {
  SUPER_ADMIN: {
    CANDIDATE_DIRECTORY: { canView: true, canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true, dataScope: "ORG" },
    MY_SOURCED_CANDIDATES: { canView: true, canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true, dataScope: "ORG" },
    TARGET_MONITOR: { canView: true, canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true, dataScope: "ORG" },
    RECRUITER_PERFORMANCE: { canView: true, canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true, dataScope: "ORG" },
    DAILY_REPORT: { canView: true, canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true, dataScope: "ORG" },
    VENDOR_COLLEGE_MANAGEMENT: { canView: true, canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true, dataScope: "ORG" },
    CLIENT_REQUIREMENT_MANAGEMENT: { canView: true, canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true, dataScope: "ORG" },
    INSTANT_REPORTS: { canView: true, canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true, dataScope: "ORG" },
    BUSINESS_HEAD_ANALYTICS: { canView: true, canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true, dataScope: "ORG" },
    ADMIN_CONFIGURATION: { canView: true, canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true, dataScope: "ORG" },
  },
  BUSINESS_HEAD: {
    CANDIDATE_DIRECTORY: { canView: true, canCreate: false, canEdit: false, canDelete: false, canApprove: true, canExport: true, dataScope: "ORG" },
    MY_SOURCED_CANDIDATES: { canView: false, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: false, dataScope: "ORG" },
    TARGET_MONITOR: { canView: true, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: true, dataScope: "ORG" },
    RECRUITER_PERFORMANCE: { canView: true, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: true, dataScope: "ORG" },
    DAILY_REPORT: { canView: true, canCreate: false, canEdit: false, canDelete: false, canApprove: true, canExport: true, dataScope: "ORG" },
    VENDOR_COLLEGE_MANAGEMENT: { canView: true, canCreate: true, canEdit: true, canDelete: false, canApprove: true, canExport: true, dataScope: "ORG" },
    CLIENT_REQUIREMENT_MANAGEMENT: { canView: true, canCreate: true, canEdit: true, canDelete: false, canApprove: true, canExport: true, dataScope: "ORG" },
    INSTANT_REPORTS: { canView: true, canCreate: true, canEdit: false, canDelete: false, canApprove: false, canExport: true, dataScope: "ORG" },
    BUSINESS_HEAD_ANALYTICS: { canView: true, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: true, dataScope: "ORG" },
    ADMIN_CONFIGURATION: { canView: false, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: false, dataScope: "ORG" },
  },
  MANAGER: {
    CANDIDATE_DIRECTORY: { canView: true, canCreate: true, canEdit: true, canDelete: false, canApprove: true, canExport: true, dataScope: "TEAM" },
    MY_SOURCED_CANDIDATES: { canView: false, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: false, dataScope: "TEAM" },
    TARGET_MONITOR: { canView: true, canCreate: true, canEdit: true, canDelete: false, canApprove: false, canExport: true, dataScope: "TEAM" },
    RECRUITER_PERFORMANCE: { canView: true, canCreate: true, canEdit: true, canDelete: false, canApprove: false, canExport: true, dataScope: "TEAM" },
    DAILY_REPORT: { canView: true, canCreate: false, canEdit: true, canDelete: false, canApprove: true, canExport: true, dataScope: "TEAM" },
    VENDOR_COLLEGE_MANAGEMENT: { canView: true, canCreate: true, canEdit: true, canDelete: false, canApprove: true, canExport: true, dataScope: "ORG" },
    CLIENT_REQUIREMENT_MANAGEMENT: { canView: true, canCreate: true, canEdit: true, canDelete: false, canApprove: true, canExport: true, dataScope: "TEAM" },
    INSTANT_REPORTS: { canView: true, canCreate: true, canEdit: false, canDelete: false, canApprove: false, canExport: true, dataScope: "TEAM" },
    BUSINESS_HEAD_ANALYTICS: { canView: false, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: false, dataScope: "TEAM" },
    ADMIN_CONFIGURATION: { canView: false, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: false, dataScope: "TEAM" },
  },
  RECRUITER: {
    CANDIDATE_DIRECTORY: { canView: true, canCreate: true, canEdit: false, canDelete: false, canApprove: false, canExport: false, dataScope: "ORG" },
    MY_SOURCED_CANDIDATES: { canView: true, canCreate: true, canEdit: true, canDelete: false, canApprove: false, canExport: true, dataScope: "OWN" },
    TARGET_MONITOR: { canView: true, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: true, dataScope: "OWN" },
    RECRUITER_PERFORMANCE: { canView: false, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: false, dataScope: "OWN" },
    DAILY_REPORT: { canView: true, canCreate: true, canEdit: true, canDelete: false, canApprove: false, canExport: true, dataScope: "OWN" },
    VENDOR_COLLEGE_MANAGEMENT: { canView: true, canCreate: true, canEdit: false, canDelete: false, canApprove: false, canExport: true, dataScope: "ORG" },
    CLIENT_REQUIREMENT_MANAGEMENT: { canView: false, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: false, dataScope: "ASSIGNED" },
    INSTANT_REPORTS: { canView: true, canCreate: true, canEdit: false, canDelete: false, canApprove: false, canExport: true, dataScope: "OWN" },
    BUSINESS_HEAD_ANALYTICS: { canView: false, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: false, dataScope: "OWN" },
    ADMIN_CONFIGURATION: { canView: false, canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: false, dataScope: "OWN" },
  },
};

export function getDefaultPermission(role: UserRole, featureKey: FeatureKey): EffectivePermission {
  return {
    featureKey,
    ...DEFAULT_ROLE_PERMISSIONS[role][featureKey],
  };
}

export async function getEffectivePermission(
  user: SessionUser,
  featureKey: FeatureKey
): Promise<EffectivePermission> {
  // Super Admin always retains full access to Admin Configuration
  if (user.role === "SUPER_ADMIN" && featureKey === "ADMIN_CONFIGURATION") {
    return getDefaultPermission("SUPER_ADMIN", featureKey);
  }

  const rows = await prisma.featurePermission.findMany({
    where: {
      organizationId: user.organizationId,
      featureKey,
      OR: [{ userId: user.id }, { role: user.role, userId: null }],
    },
  });

  const userOverride = rows.find((r) => r.userId === user.id);
  const roleOverride = rows.find((r) => !r.userId && r.role === user.role);
  const chosen = userOverride ?? roleOverride;

  if (!chosen) {
    return getDefaultPermission(user.role, featureKey);
  }

  return {
    featureKey,
    canView: chosen.canView,
    canCreate: chosen.canCreate,
    canEdit: chosen.canEdit,
    canDelete: chosen.canDelete,
    canApprove: chosen.canApprove,
    canExport: chosen.canExport,
    dataScope: (chosen.dataScope as DataScope) || "OWN",
  };
}

export async function getAllEffectivePermissions(
  user: SessionUser
): Promise<Record<FeatureKey, EffectivePermission>> {
  const rows = await prisma.featurePermission.findMany({
    where: {
      organizationId: user.organizationId,
      OR: [{ userId: user.id }, { role: user.role, userId: null }],
    },
  });

  const result = {} as Record<FeatureKey, EffectivePermission>;
  for (const def of FEATURE_DEFINITIONS) {
    const userOverride = rows.find((r) => r.featureKey === def.key && r.userId === user.id);
    const roleOverride = rows.find(
      (r) => r.featureKey === def.key && !r.userId && r.role === user.role
    );
    const chosen = userOverride ?? roleOverride;
    if (user.role === "SUPER_ADMIN" && def.key === "ADMIN_CONFIGURATION") {
      result[def.key] = getDefaultPermission("SUPER_ADMIN", def.key);
    } else if (chosen) {
      result[def.key] = {
        featureKey: def.key,
        canView: chosen.canView,
        canCreate: chosen.canCreate,
        canEdit: chosen.canEdit,
        canDelete: chosen.canDelete,
        canApprove: chosen.canApprove,
        canExport: chosen.canExport,
        dataScope: (chosen.dataScope as DataScope) || "OWN",
      };
    } else {
      result[def.key] = getDefaultPermission(user.role, def.key);
    }
  }
  return result;
}
