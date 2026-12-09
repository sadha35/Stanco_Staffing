import React from "react";
import { redirect } from "next/navigation";
import { getDefaultRouteForRole, getSessionUser } from "@/lib/auth";
import { LoginClient } from "@/components/login-client";

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) {
    redirect(getDefaultRouteForRole(user.role));
  }
  return <LoginClient />;
}
