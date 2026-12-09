import React from "react";
import { requirePageUser } from "@/lib/auth";
import { autoFinalizeExpiredDraftReports } from "@/lib/auto-finalize-reports";
import { loadBusinessHeadAnalytics } from "@/lib/business-head-analytics";
import { BusinessHeadClient } from "@/components/business-head-client";

export default async function BusinessHeadPage({
  searchParams,
}: {
  searchParams: Promise<{
    start_date?: string;
    end_date?: string;
    preset?: string;
    year?: string;
  }>;
}) {
  const user = await requirePageUser(["BUSINESS_HEAD", "SUPER_ADMIN"]);
  await autoFinalizeExpiredDraftReports(user.organizationId);
  const sp = await searchParams;
  const data = await loadBusinessHeadAnalytics(user.organizationId, sp);

  return <BusinessHeadClient userName={user.fullName} data={data} />;
}
