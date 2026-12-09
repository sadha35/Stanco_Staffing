import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";

const ALLOWED_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const MAX_BYTES = 3 * 1024 * 1024;

function getAvatarDir(orgId: string) {
  return path.join(process.cwd(), "protected_media", orgId, "avatars");
}

async function findUserAvatarFile(orgId: string, userId: string): Promise<{ filePath: string; ext: string } | null> {
  const dir = getAvatarDir(orgId);
  for (const ext of ALLOWED_EXTS) {
    const candidate = path.join(dir, `${userId}${ext}`);
    try {
      await fs.access(candidate);
      return { filePath: candidate, ext };
    } catch {
      // continue
    }
  }
  return null;
}

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const url = new URL(request.url);
  const requestedUserId = url.searchParams.get("userId")?.trim();
  const targetUserId =
    requestedUserId &&
    (requestedUserId === user.id ||
      ["MANAGER", "BUSINESS_HEAD", "SUPER_ADMIN"].includes(user.role))
      ? requestedUserId
      : user.id;

  const found = await findUserAvatarFile(user.organizationId, targetUserId);
  if (!found) {
    return new NextResponse(null, { status: 404 });
  }

  const bytes = await fs.readFile(found.filePath);
  const mime =
    found.ext === ".png"
      ? "image/png"
      : found.ext === ".webp"
        ? "image/webp"
        : "image/jpeg";

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const fd = await request.formData();
  const file = fd.get("avatar");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Please select an image file." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Profile image must be 3 MB or smaller." }, { status: 400 });
  }

  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXTS.has(ext)) {
    return NextResponse.json(
      { error: "Only PNG, JPG, JPEG, or WEBP images are supported." },
      { status: 400 }
    );
  }

  const dir = getAvatarDir(user.organizationId);
  await fs.mkdir(dir, { recursive: true });

  // Clean up any previous avatar extension for this user
  for (const oldExt of ALLOWED_EXTS) {
    await fs.unlink(path.join(dir, `${user.id}${oldExt}`)).catch(() => {});
  }

  const buf = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(dir, `${user.id}${ext}`), buf);

  return NextResponse.json({ success: true, url: `/api/profile/avatar?t=${Date.now()}` });
}
