import React from "react";
import { requirePageUser } from "@/lib/auth";
import { loadBusinessHeadAnalytics } from "@/lib/business-head-analytics";
import {
  BusinessHeadAnalyticsClient,
  type AnalyticsSection,
} from "@/components/business-head-analytics-client";

const VALID_SECTIONS = new Set<AnalyticsSection>([
  "overall",
  "clients",
  "recruiters",
  "monitor",
  "daily-joining",
  "targets",
  "comparison",
]);

export default async function BusinessHeadAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<{
    start_date?: string;
    end_date?: string;
    preset?: string;
    year?: string;
  }>;
}) {
  const user = await requirePageUser(["BUSINESS_HEAD", "SUPER_ADMIN"]);
  const p = await params;
  const sp = await searchParams;

  const rawSection = p.section?.[0] || "overall";
  const activeSection: AnalyticsSection = VALID_SECTIONS.has(rawSection as AnalyticsSection)
    ? (rawSection as AnalyticsSection)
    : "overall";

  const data = await loadBusinessHeadAnalytics(user.organizationId, sp);

  return (
    <BusinessHeadAnalyticsClient
      userName={user.fullName}
      section={activeSection}
      data={data}
    />
  );
}
