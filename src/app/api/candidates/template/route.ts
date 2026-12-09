import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { generateSourcedCandidatesTemplateWorkbook } from "@/lib/excel";

export async function GET() {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;

  const buffer = await generateSourcedCandidatesTemplateWorkbook();
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="stanco-sourced-candidates-template.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
