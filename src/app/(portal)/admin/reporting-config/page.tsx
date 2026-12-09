import { requirePageUser } from "@/lib/auth";
import { AdminReportingConfigClient } from "@/components/admin-reporting-config-client";

export default async function AdminReportingConfigPage() {
  await requirePageUser(["SUPER_ADMIN"]);
  return <AdminReportingConfigClient />;
}
