import fs from "fs/promises";
import path from "path";
import { v4 as uuidv4 } from "uuid";

const MAX_CV_SIZE_BYTES = Number(process.env.MAX_UPLOAD_SIZE_BYTES || 5 * 1024 * 1024);

const ALLOWED_CV_EXTENSIONS = new Set([".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg"]);

const ALLOWED_CV_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
  "image/jpg",
]);

const EXT_TO_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export function getProtectedMediaDir(
  organizationId: string,
  folder: "cvs" | "jds" | "vendors" | "bulk_excels"
): string {
  const safeOrg = organizationId.replace(/[^a-zA-Z0-9_-]/g, "");
  return path.join(process.cwd(), "protected_media", folder, safeOrg);
}

export async function saveProtectedMediaFile(
  organizationId: string,
  folder: "jds" | "vendors" | "bulk_excels",
  file: File,
  allowedExtensions: Set<string>,
  maxBytes = 8 * 1024 * 1024
): Promise<{
  storedFileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  if (!file || file.size === 0) {
    throw new Error("Selected file is empty.");
  }
  if (file.size > maxBytes) {
    throw new Error(
      `File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`
    );
  }
  const ext = path.extname(file.name || "").toLowerCase();
  if (!allowedExtensions.has(ext)) {
    throw new Error(
      `Unsupported file format (${ext || "unknown"}). Allowed: ${Array.from(allowedExtensions).join(", ")}.`
    );
  }
  const dir = getProtectedMediaDir(organizationId, folder);
  await fs.mkdir(dir, { recursive: true });
  const storedFileName = `${uuidv4()}${ext}`;
  const fullPath = path.join(dir, storedFileName);
  await fs.writeFile(fullPath, Buffer.from(await file.arrayBuffer()));

  const cleanOriginal = path
    .basename(file.name || `file${ext}`)
    .replace(/[^\w.\-\s()]/g, "_")
    .slice(0, 180);

  return {
    storedFileName,
    originalName: cleanOriginal,
    mimeType: file.type || EXT_TO_MIME[ext] || "application/octet-stream",
    sizeBytes: file.size,
  };
}

export async function saveProtectedMediaBuffer(
  organizationId: string,
  folder: "jds" | "vendors" | "bulk_excels",
  originalName: string,
  buffer: Buffer
): Promise<{ storedFileName: string; originalName: string; mimeType: string; sizeBytes: number }> {
  const ext = path.extname(originalName || "").toLowerCase() || ".xlsx";
  const dir = getProtectedMediaDir(organizationId, folder);
  await fs.mkdir(dir, { recursive: true });
  const storedFileName = `${uuidv4()}${ext}`;
  await fs.writeFile(path.join(dir, storedFileName), buffer);
  return {
    storedFileName,
    originalName: path.basename(originalName).replace(/[^\w.\-\s()]/g, "_").slice(0, 180),
    mimeType: EXT_TO_MIME[ext] || "application/octet-stream",
    sizeBytes: buffer.length,
  };
}

export async function readProtectedMediaFile(
  organizationId: string,
  folder: "cvs" | "jds" | "vendors" | "bulk_excels",
  storedFileName: string
): Promise<Buffer | null> {
  const safeName = path.basename(storedFileName);
  if (safeName !== storedFileName) return null;
  const fullPath = path.join(getProtectedMediaDir(organizationId, folder), safeName);
  try {
    return await fs.readFile(fullPath);
  } catch {
    return null;
  }
}

export function getProtectedCvDir(organizationId: string): string {
  const safeOrg = organizationId.replace(/[^a-zA-Z0-9_-]/g, "");
  return path.join(process.cwd(), "protected_media", "cvs", safeOrg);
}

export function validateCvFile(file: File): {
  valid: boolean;
  error?: string;
  extension?: string;
  mimeType?: string;
} {
  if (!file || file.size === 0) {
    return { valid: false, error: "Selected CV file is empty." };
  }
  if (file.size > MAX_CV_SIZE_BYTES) {
    return {
      valid: false,
      error: `CV file exceeds maximum allowed size of ${Math.round(MAX_CV_SIZE_BYTES / (1024 * 1024))} MB.`,
    };
  }

  const ext = path.extname(file.name || "").toLowerCase();
  if (!ALLOWED_CV_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: "Unsupported CV format. Allowed formats: PDF, DOC, DOCX, PNG, JPG.",
    };
  }

  const normalizedMime = (file.type || EXT_TO_MIME[ext] || "").toLowerCase();
  if (normalizedMime && !ALLOWED_CV_MIMES.has(normalizedMime)) {
    return {
      valid: false,
      error: "Invalid file MIME type for CV upload.",
    };
  }

  return {
    valid: true,
    extension: ext,
    mimeType: normalizedMime || EXT_TO_MIME[ext],
  };
}

export async function saveCvFile(
  organizationId: string,
  file: File
): Promise<{
  storedFileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  const check = validateCvFile(file);
  if (!check.valid || !check.extension || !check.mimeType) {
    throw new Error(check.error || "Invalid CV file.");
  }

  const dir = getProtectedCvDir(organizationId);
  await fs.mkdir(dir, { recursive: true });

  const storedFileName = `${uuidv4()}${check.extension}`;
  const fullPath = path.join(dir, storedFileName);

  const arrayBuffer = await file.arrayBuffer();
  await fs.writeFile(fullPath, Buffer.from(arrayBuffer));

  const cleanOriginal = path
    .basename(file.name || `resume${check.extension}`)
    .replace(/[^\w.\-\s()]/g, "_")
    .slice(0, 180);

  return {
    storedFileName,
    originalName: cleanOriginal,
    mimeType: check.mimeType,
    sizeBytes: file.size,
  };
}

export async function saveCvBuffer(
  organizationId: string,
  originalFileName: string,
  buffer: Buffer
): Promise<{
  storedFileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  if (!buffer || buffer.length === 0) {
    throw new Error(`Attachment "${originalFileName}" is empty.`);
  }
  if (buffer.length > MAX_CV_SIZE_BYTES) {
    throw new Error(
      `Attachment "${originalFileName}" exceeds maximum size of ${Math.round(
        MAX_CV_SIZE_BYTES / (1024 * 1024)
      )} MB.`
    );
  }
  const ext = path.extname(originalFileName || "").toLowerCase();
  if (!ALLOWED_CV_EXTENSIONS.has(ext)) {
    throw new Error(
      `Attachment "${originalFileName}" has unsupported format. Allowed: PDF, DOC, DOCX, PNG, JPG.`
    );
  }
  const mimeType = EXT_TO_MIME[ext] || "application/octet-stream";

  const dir = getProtectedCvDir(organizationId);
  await fs.mkdir(dir, { recursive: true });

  const storedFileName = `${uuidv4()}${ext}`;
  const fullPath = path.join(dir, storedFileName);
  await fs.writeFile(fullPath, buffer);

  const cleanOriginal = path
    .basename(originalFileName)
    .replace(/[^\w.\-\s()]/g, "_")
    .slice(0, 180);

  return {
    storedFileName,
    originalName: cleanOriginal,
    mimeType,
    sizeBytes: buffer.length,
  };
}

export async function readCvFile(
  organizationId: string,
  storedFileName: string
): Promise<Buffer | null> {
  const safeName = path.basename(storedFileName);
  if (safeName !== storedFileName) return null;
  const fullPath = path.join(getProtectedCvDir(organizationId), safeName);
  try {
    return await fs.readFile(fullPath);
  } catch {
    return null;
  }
}

export async function deleteCvFile(
  organizationId: string,
  storedFileName: string
): Promise<void> {
  const safeName = path.basename(storedFileName);
  if (safeName !== storedFileName) return;
  const fullPath = path.join(getProtectedCvDir(organizationId), safeName);
  try {
    await fs.unlink(fullPath);
  } catch {
    // Ignore missing file on cleanup
  }
}
