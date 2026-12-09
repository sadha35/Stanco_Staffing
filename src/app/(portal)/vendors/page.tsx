import { redirect } from "next/navigation";

export default function VendorsLegacyRedirectPage() {
  redirect("/vendors-colleges?tab=onboarding");
}
