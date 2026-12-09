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

  const job = await prisma.jobRequirement.findFirst({
    where: { id, organizationId: user.organizationId },
    select: {
      jdAttachmentFileName: true,
      jdAttachmentOriginalName: true,
      jdAttachmentMimeType: true,
    },
  });

  if (!job?.jdAttachmentFileName) {
    return NextResponse.json({ error: "JD image/attachment not found." }, { status: 404 });
  }

  const buffer = await readProtectedMediaFile(
    user.organizationId,
    "jds",
    job.jdAttachmentFileName
  );
  if (!buffer) {
    return NextResponse.json({ error: "Stored JD file is unavailable." }, { status: 404 });
  }

  const url = new URL(request.url);
  const download = url.searchParams.get("download") === "1";
  const filename = job.jdAttachmentOriginalName || job.jdAttachmentFileName;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": job.jdAttachmentMimeType || "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, max-age=300",
    },
  });
}
