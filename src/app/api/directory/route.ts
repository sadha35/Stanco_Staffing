import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireApiUser } from "@/lib/auth";
import { directoryEntrySchema } from "@/lib/validators";

export async function GET(request: Request) {
  const auth = await requireApiUser(["BUSINESS_HEAD", "MANAGER", "RECRUITER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const recordType = (url.searchParams.get("recordType") || "").toUpperCase();
  const state = (url.searchParams.get("state") || "").trim();
  const activeOnly = url.searchParams.get("activeOnly") === "1";

  const entries = await prisma.directoryEntry.findMany({
    where: {
      organizationId: user.organizationId,
      ...(recordType === "VENDOR" || recordType === "COLLEGE" ? { recordType } : {}),
      ...(state ? { state } : {}),
      ...(activeOnly || user.role !== "MANAGER" ? { isActive: true } : {}),
    },
    orderBy: [{ city: "asc" }, { name: "asc" }],
  });

  const filtered = q
    ? entries.filter(
        (e) =>
          e.city.toLowerCase().includes(q) ||
          e.serviceLocations.toLowerCase().includes(q) ||
          e.name.toLowerCase().includes(q) ||
          e.contactPerson.toLowerCase().includes(q) ||
          e.primaryPhone.toLowerCase().includes(q) ||
          e.email.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          e.courses.toLowerCase().includes(q)
      )
    : entries;

  return NextResponse.json({ entries: filtered });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(["MANAGER", "RECRUITER"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await request.json();
    const parsed = directoryEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid directory entry." },
        { status: 400 }
      );
    }

    if (user.role === "RECRUITER" && parsed.data.recordType === "VENDOR") {
      return NextResponse.json(
        {
          error:
            "Recruiters must submit new vendors through Vendor Onboarding so a Manager can review and approve Commercial Terms.",
        },
        { status: 403 }
      );
    }

    // Prevent duplicate directory entries (Record Type + Name + City, case-insensitive)
    const existingList = await prisma.directoryEntry.findMany({
      where: {
        organizationId: user.organizationId,
        recordType: parsed.data.recordType,
      },
      select: { id: true, name: true, city: true },
    });
    const dup = existingList.find(
      (e) =>
        e.name.trim().toLowerCase() === parsed.data.name.trim().toLowerCase() &&
        e.city.trim().toLowerCase() === parsed.data.city.trim().toLowerCase()
    );
    if (dup) {
      return NextResponse.json(
        {
          error: `A ${parsed.data.recordType.toLowerCase()} named '${parsed.data.name}' in '${parsed.data.city}' already exists in the directory.`,
        },
        { status: 409 }
      );
    }

    const entry = await prisma.directoryEntry.create({
      data: {
        organizationId: user.organizationId,
        ...parsed.data,
        createdById: user.id,
        updatedById: user.id,
      },
    });

    await logAudit({
      organizationId: user.organizationId,
      actorId: user.id,
      action: "CREATE_DIRECTORY_ENTRY",
      entityType: "DirectoryEntry",
      entityId: entry.id,
      changes: { recordType: entry.recordType, name: entry.name, city: entry.city },
      ipAddress: request.headers.get("x-forwarded-for"),
    });

    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    console.error("Create directory entry error:", err);
    return NextResponse.json({ error: "Failed to create directory entry." }, { status: 500 });
  }
}
