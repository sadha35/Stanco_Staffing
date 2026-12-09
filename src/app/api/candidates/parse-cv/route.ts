import { NextResponse } from "next/server";
import path from "path";
import { requireApiUser } from "@/lib/auth";
import { extractTextFromCv, parseCvText } from "@/lib/cv-parser";

const MAX_CV_BYTES = Number(process.env.MAX_UPLOAD_SIZE_BYTES || 5 * 1024 * 1024);
const PARSEABLE_EXTS = new Set([".pdf", ".docx", ".txt"]);

export async function POST(request: Request) {
  const auth = await requireApiUser(["RECRUITER", "MANAGER", "SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;

  try {
    const formData = await request.formData();
    const cvFile = formData.get("cv");

    if (!(cvFile instanceof File) || cvFile.size === 0) {
      return NextResponse.json({ error: "Please attach a CV file to parse." }, { status: 400 });
    }
    if (cvFile.size > MAX_CV_BYTES) {
      return NextResponse.json(
        { error: "CV file exceeds the maximum 5 MB limit." },
        { status: 400 }
      );
    }

    const ext = path.extname(cvFile.name || "").toLowerCase();
    if (!PARSEABLE_EXTS.has(ext)) {
      return NextResponse.json({
        parsed: null,
        fieldsFound: [],
        warning: `Uploaded "${cvFile.name}". Auto-fill supports PDF, DOCX, and TXT resumes.`,
      });
    }

    const buffer = Buffer.from(await cvFile.arrayBuffer());
    const text = await extractTextFromCv(buffer, cvFile.name, cvFile.type);

    if (!text || text.length < 10) {
      return NextResponse.json({
        parsed: null,
        fieldsFound: [],
        warning:
          "CV attached, but no selectable text was found (it may be a scanned image PDF). Please fill fields manually.",
      });
    }

    const parsed = parseCvText(text);
    const fieldsFound = Object.entries(parsed)
      .filter(([, value]) => Boolean(value))
      .map(([key]) => key);

    return NextResponse.json({
      parsed,
      fieldsFound,
    });
  } catch (err) {
    console.error("CV parse error:", err);
    return NextResponse.json(
      { error: "Unable to parse CV file. You can still submit the CV and fill fields manually." },
      { status: 422 }
    );
  }
}
