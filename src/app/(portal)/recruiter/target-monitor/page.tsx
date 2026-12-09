import { requirePageUser } from "@/lib/auth";
import { RecruiterTargetMonitorClient } from "@/components/recruiter-target-monitor-client";

export default async function RecruiterTargetMonitorPage() {
  const user = await requirePageUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  return (
    <RecruiterTargetMonitorClient
      userRole={user.role}
      userFullName={user.fullName}
      userEmail={user.email}
    />
  );
}
