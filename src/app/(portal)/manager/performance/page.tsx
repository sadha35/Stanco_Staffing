import { requirePageUser } from "@/lib/auth";
import { ManagerPerformanceClient } from "@/components/manager-performance-client";

export default async function ManagerPerformancePage() {
  const user = await requirePageUser(["MANAGER", "BUSINESS_HEAD", "SUPER_ADMIN"]);
  return <ManagerPerformanceClient userRole={user.role} />;
}
