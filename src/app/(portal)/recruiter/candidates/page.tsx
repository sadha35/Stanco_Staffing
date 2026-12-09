import { requirePageUser } from "@/lib/auth";
import { MySourcedCandidatesClient } from "@/components/my-sourced-candidates-client";

export default async function MySourcedCandidatesPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string }>;
}) {
  const user = await requirePageUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  const sp = await searchParams;
  return (
    <MySourcedCandidatesClient
      userRole={user.role}
      initialStage={sp.stage || "ALL"}
    />
  );
}
