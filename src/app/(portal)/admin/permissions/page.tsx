import { requirePageUser } from "@/lib/auth";
import { AdminPermissionsClient } from "@/components/admin-permissions-client";

export default async function AdminPermissionsPage() {
  await requirePageUser(["SUPER_ADMIN"]);
  return <AdminPermissionsClient />;
}
