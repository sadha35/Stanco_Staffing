import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { generateDirectoryTemplateWorkbook } from "@/lib/excel";

export async function GET() {
  const auth = await requireApiUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"]);
  if ("error" in auth) return auth.error;

  const buffer = await generateDirectoryTemplateWorkbook();
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="stanco-vendor-college-directory-template.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
