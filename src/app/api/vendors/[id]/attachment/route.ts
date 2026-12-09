import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { readProtectedMediaFile } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  const vendor = await prisma.vendor.findFirst({
    where: { id, organizationId: user.organizationId },
    select: {
      attachmentFileName: true,
      attachmentOriginalName: true,
      attachmentMimeType: true,
    },
  });

  if (!vendor?.attachmentFileName) {
    return NextResponse.json({ error: "Vendor attachment not found." }, { status: 404 });
  }

  const buffer = await readProtectedMediaFile(
    user.organizationId,
    "vendors",
    vendor.attachmentFileName
  );
  if (!buffer) {
    return NextResponse.json({ error: "Stored vendor document is unavailable." }, { status: 404 });
  }

  const url = new URL(request.url);
  const download = url.searchParams.get("download") === "1";
  const filename = vendor.attachmentOriginalName || vendor.attachmentFileName;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": vendor.attachmentMimeType || "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, max-age=300",
    },
  });
}
