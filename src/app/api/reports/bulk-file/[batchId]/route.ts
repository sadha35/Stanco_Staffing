import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { readProtectedMediaFile } from "@/lib/storage";
import { readWorksheetRows } from "@/lib/excel";

export async function GET(
  request: Request,
  context: { params: Promise<{ batchId: string }> }
) {
  const auth = await requireApiUser(["MANAGER", "SUPER_ADMIN", "BUSINESS_HEAD", "RECRUITER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { batchId } = await context.params;

  const batch = await prisma.importBatch.findFirst({
    where: {
      id: batchId,
      organizationId: user.organizationId,
    },
  });

  if (!batch || !batch.storedFileName) {
    return NextResponse.json(
      { error: "Bulk Excel file copy not found for this batch." },
      { status: 404 }
    );
  }

  const buffer = await readProtectedMediaFile(
    user.organizationId,
    "bulk_excels",
    batch.storedFileName
  );
  if (!buffer) {
    return NextResponse.json(
      { error: "Stored Excel file is no longer available on disk." },
      { status: 404 }
    );
  }

  const url = new URL(request.url);
  if (url.searchParams.get("preview") === "1") {
    const rawRows = await readWorksheetRows(buffer);
    const headers =
      rawRows.length > 0 ? Object.keys(rawRows[0].values).slice(0, 12) : [];
    const rows = rawRows.slice(0, 100).map((r) => ({
      rowNumber: r.rowNumber,
      values: r.values,
    }));
    return NextResponse.json({
      fileName: batch.fileName,
      totalRows: rawRows.length,
      headers,
      rows,
    });
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${batch.fileName}"`,
      "Cache-Control": "private, max-age=300",
    },
  });
}
