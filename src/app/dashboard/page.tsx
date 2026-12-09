import { redirect } from "next/navigation";
import { getDefaultRouteForRole, requirePageUser } from "@/lib/auth";

export default async function DashboardRedirectPage() {
  const user = await requirePageUser();
  redirect(getDefaultRouteForRole(user.role));
}
