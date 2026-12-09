import { redirect } from "next/navigation";

export default function DirectoryLegacyRedirectPage() {
  redirect("/vendors-colleges?tab=colleges");
}
