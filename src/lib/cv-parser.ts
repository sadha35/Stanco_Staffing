import path from "path";
import JSZip from "jszip";

export interface ParsedCvFields {
  fullName: string;
  mobile: string;
  alternateMobile: string;
  email: string;
  gender: "" | "Male" | "Female" | "Other";
  age: string;
  experienceYears: string;
  address: string;
  qualification: string;
}

function fallbackExtractPdfText(buffer: Buffer): string {
  const latin = buffer.toString("latin1");
  const chunks: string[] = [];
  const tjRegex = /\(([^()]*)\)\s*Tj/g;
  let m: RegExpExecArray | null;
  while ((m = tjRegex.exec(latin)) !== null) {
    const cleaned = m[1]
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "\n")
      .replace(/\\([()\\])/g, "$1")
      .trim();
    if (cleaned) chunks.push(cleaned);
  }
  return chunks.join("\n").trim();
}

export async function extractTextFromCv(
  buffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<string> {
  const ext = path.extname(fileName || "").toLowerCase();
  const lowerMime = (mimeType || "").toLowerCase();

  if (ext === ".pdf" || lowerMime.includes("pdf")) {
    try {
      // Load internal lib directly to avoid pdf-parse's index.js test-file side effect
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const pdfParse = require("pdf-parse/lib/pdf-parse.js") as (
        dataBuffer: Buffer
      ) => Promise<{ text: string }>;
      const result = await pdfParse(buffer);
      const extracted = (result?.text || "").trim();
      if (extracted) return extracted;
    } catch {
      // Fallback for PDFs with malformed XRef tables
    }
    return fallbackExtractPdfText(buffer);
  }

  if (
    ext === ".docx" ||
    lowerMime.includes("wordprocessingml") ||
    lowerMime.includes("officedocument")
  ) {
    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file("word/document.xml")?.async("string");
    if (!docXml) return "";
    return docXml
      .replace(/<w:br[^>]*\/>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<w:tab[^>]*\/>/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{2,}/g, "\n")
      .trim();
  }

  if (ext === ".txt" || lowerMime.startsWith("text/")) {
    return buffer.toString("utf-8").trim();
  }

  return "";
}

const HEADING_BLACKLIST =
  /^(resume|curriculum\s*vitae|cv|bio[\s-]*data|profile|personal\s*(details|information)|contact(\s*details)?|career\s*objective|objective|summary|experience|education|skills|declaration|page\s*\d+)$/i;

function titleCaseName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((part) => {
      if (part.length <= 2 && /^[a-zA-Z.]+$/.test(part)) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join(" ");
}

function extractName(lines: string[]): string {
  // 1. Explicit "Name: ..." label
  for (const line of lines.slice(0, 25)) {
    const m = line.match(/^(?:full\s*name|candidate\s*name|name)\s*[:\-]\s*(.+)$/i);
    if (m && m[1]) {
      const candidate = m[1].replace(/[|•,].*$/, "").trim();
      if (candidate.length >= 2 && candidate.length <= 60 && !/\d/.test(candidate)) {
        return titleCaseName(candidate);
      }
    }
  }

  // 2. First clean alphabetic header line near top of resume
  for (const line of lines.slice(0, 10)) {
    const cleaned = line.replace(/[|•].*$/, "").trim();
    if (!cleaned || cleaned.length < 3 || cleaned.length > 50) continue;
    if (HEADING_BLACKLIST.test(cleaned)) continue;
    if (/@|http|www\.|\d{3,}/i.test(cleaned)) continue;
    if (/^[a-zA-Z][a-zA-Z.\s'-]{1,48}$/.test(cleaned)) {
      const words = cleaned.split(/\s+/).filter(Boolean);
      if (words.length >= 1 && words.length <= 4) {
        return titleCaseName(cleaned);
      }
    }
  }

  return "";
}

function extractMobiles(text: string): { mobile: string; alternateMobile: string } {
  const found: string[] = [];
  const seen = new Set<string>();

  // Match Indian 10-digit numbers with optional +91 / 0 prefix and separators
  const regex = /(?:\+91[\s.-]?|0)?([6-9]\d{4}[\s.-]?\d{5}|[6-9]\d{2}[\s.-]?\d{3}[\s.-]?\d{4})/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const digits = match[1].replace(/\D/g, "");
    if (digits.length === 10 && !seen.has(digits)) {
      seen.add(digits);
      found.push(digits);
    }
  }

  return {
    mobile: found[0] || "",
    alternateMobile: found[1] || "",
  };
}

function extractEmail(text: string): string {
  const m = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return m ? m[0].toLowerCase() : "";
}

function extractGender(text: string): "" | "Male" | "Female" | "Other" {
  const m = text.match(/\b(?:gender|sex)\s*[:\-]?\s*(male|female|other|transgender)\b/i);
  if (!m) return "";
  const val = m[1].toLowerCase();
  if (val === "male") return "Male";
  if (val === "female") return "Female";
  return "Other";
}

function computeAgeFromYear(year: number, month = 1, day = 1): string {
  const now = new Date();
  let age = now.getFullYear() - year;
  if (
    now.getMonth() + 1 < month ||
    (now.getMonth() + 1 === month && now.getDate() < day)
  ) {
    age -= 1;
  }
  if (age >= 16 && age <= 75) return String(age);
  return "";
}

function extractAge(text: string): string {
  const explicit = text.match(/\bage\s*[:\-]\s*(\d{2})\b/i);
  if (explicit) {
    const n = Number(explicit[1]);
    if (n >= 16 && n <= 75) return String(n);
  }

  // Date of Birth patterns: DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD
  const dobNum = text.match(
    /(?:date\s*of\s*birth|d\.?o\.?b\.?)\s*[:\-]?\s*(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/i
  );
  if (dobNum) {
    return computeAgeFromYear(Number(dobNum[3]), Number(dobNum[2]), Number(dobNum[1]));
  }

  const dobIso = text.match(
    /(?:date\s*of\s*birth|d\.?o\.?b\.?)\s*[:\-]?\s*(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})/i
  );
  if (dobIso) {
    return computeAgeFromYear(Number(dobIso[1]), Number(dobIso[2]), Number(dobIso[3]));
  }

  const dobText = text.match(
    /(?:date\s*of\s*birth|d\.?o\.?b\.?)\s*[:\-]?\s*(\d{1,2})(?:st|nd|rd|th)?\s+([a-zA-Z]{3,9})[\s,]+(\d{4})/i
  );
  if (dobText) {
    const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const mIdx = months.indexOf(dobText[2].slice(0, 3).toLowerCase());
    if (mIdx >= 0) {
      return computeAgeFromYear(Number(dobText[3]), mIdx + 1, Number(dobText[1]));
    }
  }

  return "";
}

function extractExperienceYears(text: string): string {
  // Explicit "X years Y months" or "X.5 years"
  const ym = text.match(
    /(?:total\s*)?(?:work\s*)?experience\s*[:\-]?\s*(\d{1,2})(?:\.(\d))?\s*(?:\+)?\s*(?:years?|yrs?)(?:\s*(?:and\s*)?(\d{1,2})\s*(?:months?|mos?))?/i
  );
  if (ym) {
    const yrs = Number(ym[1]);
    const dec = ym[2] ? Number(`0.${ym[2]}`) : 0;
    const mos = ym[3] ? Number(ym[3]) / 12 : 0;
    const total = Math.min(50, Math.round((yrs + dec + mos) * 2) / 2);
    return String(total);
  }

  const inlineYrs = text.match(/\b(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:work\s+)?experience\b/i);
  if (inlineYrs) {
    const n = Number(inlineYrs[1]);
    if (n >= 0 && n <= 50) return String(Math.round(n * 2) / 2);
  }

  if (/\bfresher\b/i.test(text)) {
    return "0";
  }

  return "";
}

function extractQualification(text: string): string {
  const patterns: Array<[RegExp, string]> = [
    [/\bM\.?\s*Tech\b/i, "M.Tech"],
    [/\bM\.?\s*E\.?\b/i, "M.E"],
    [/\bM\.?\s*B\.?\s*A\.?\b/i, "MBA"],
    [/\bM\.?\s*C\.?\s*A\.?\b/i, "MCA"],
    [/\bM\.?\s*Sc\.?\b/i, "M.Sc"],
    [/\bB\.?\s*Tech\b/i, "B.Tech"],
    [/\bB\.?\s*E\.?\b/i, "B.E"],
    [/\bB\.?\s*Sc\.?\b/i, "B.Sc"],
    [/\bB\.?\s*Com\.?\b/i, "B.Com"],
    [/\bB\.?\s*B\.?\s*A\.?\b/i, "BBA"],
    [/\bB\.?\s*C\.?\s*A\.?\b/i, "BCA"],
    [/\bB\.?\s*A\.?\b/i, "B.A"],
    [/\b(?:Diploma|Polytechnic)\b/i, "Diploma"],
    [/\bI\.?\s*T\.?\s*I\.?\b/i, "ITI"],
    [/\b(?:HSC|12th|Higher\s*Secondary)\b/i, "HSC / 12th"],
    [/\b(?:SSLC|10th)\b/i, "SSLC / 10th"],
  ];

  for (const [regex, label] of patterns) {
    if (regex.test(text)) return label;
  }
  return "";
}

function extractAddress(lines: string[]): string {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.match(
      /^(?:permanent\s*address|present\s*address|current\s*address|address|location|city)\s*[:\-]\s*(.*)$/i
    );
    if (m) {
      let addr = m[1].trim();
      if (!addr && lines[i + 1]) {
        addr = lines[i + 1].trim();
      } else if (addr.length < 25 && lines[i + 1] && !/^(email|phone|mobile|dob|gender)/i.test(lines[i + 1])) {
        addr = `${addr}, ${lines[i + 1].trim()}`;
      }
      if (addr.length >= 3) {
        return addr.slice(0, 200);
      }
    }
  }

  // Fallback: line containing a 6-digit Indian PIN code (e.g. Chennai - 600032)
  for (const line of lines) {
    if (/\b[1-8]\d{5}\b/.test(line) && !/@/.test(line) && line.length <= 160) {
      return line.trim();
    }
  }

  return "";
}

export function parseCvText(rawText: string): ParsedCvFields {
  const normalized = (rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
  const lines = normalized
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const { mobile, alternateMobile } = extractMobiles(normalized);

  return {
    fullName: extractName(lines),
    mobile,
    alternateMobile,
    email: extractEmail(normalized),
    gender: extractGender(normalized),
    age: extractAge(normalized),
    experienceYears: extractExperienceYears(normalized),
    address: extractAddress(lines),
    qualification: extractQualification(normalized),
  };
}
