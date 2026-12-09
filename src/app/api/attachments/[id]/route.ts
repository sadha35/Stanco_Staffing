import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { readCvFile } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await context.params;

  // Tenant-isolated lookup: any authorized member of the same STANCO organization can view/preview sourced CVs
  const attachment = await prisma.candidateAttachment.findFirst({
    where: {
      id,
      organizationId: user.organizationId,
    },
    include: {
      candidate: { select: { id: true, fullName: true } },
    },
  });

  if (!attachment) {
    return NextResponse.json({ error: "CV attachment not found." }, { status: 404 });
  }

  const fileBuffer = await readCvFile(user.organizationId, attachment.storedFileName);
  if (!fileBuffer) {
    return NextResponse.json({ error: "CV file could not be read from secure storage." }, { status: 404 });
  }

  const url = new URL(request.url);
  const isDownload = url.searchParams.get("download") === "1";
  const safeDispositionName = attachment.originalName.replace(/"/g, "");

  return new NextResponse(new Uint8Array(fileBuffer), {
    status: 200,
    headers: {
      "Content-Type": attachment.mimeType || "application/octet-stream",
      "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${safeDispositionName}"`,
      "Content-Length": String(fileBuffer.length),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
