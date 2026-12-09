import ExcelJS from "exceljs";
import JSZip from "jszip";
import path from "path";

/**
 * Authoritative Vendor & College Directory Excel Template columns
 * Matches the uploaded STANCO Directory template + supports Record Type for Vendors/Colleges.
 */
export const DIRECTORY_COLUMNS = [
  { header: "SN. No", key: "snNo", width: 10 },
  { header: "Record Type", key: "recordType", width: 14 },
  { header: "District", key: "district", width: 18 },
  { header: "College Name", key: "name", width: 36 },
  { header: "College Type", key: "category", width: 24 },
  { header: "Distance (KM)", key: "distanceKm", width: 14 },
  { header: "Address / Location", key: "address", width: 34 },
  { header: "Contact Person", key: "contactPerson", width: 24 },
  { header: "Contact Number", key: "primaryPhone", width: 22 },
  { header: "Placement Cell Mail ID", key: "placementEmail", width: 28 },
  { header: "Email ID", key: "email", width: 28 },
  { header: "Website", key: "website", width: 28 },
] as const;

/**
 * Authoritative Bulk Candidate Entries Excel Template columns
 * Matches the uploaded STANCO Bulk Entries template exactly, with optional extended fields.
 */
export const SOURCED_COLUMNS = [
  { header: "S No", key: "sNo", width: 8 },
  { header: "Name", key: "fullName", width: 26 },
  { header: "Mobile Number", key: "mobile", width: 16 },
  { header: "Gender", key: "gender", width: 12 },
  { header: "Age", key: "age", width: 8 },
  { header: "Alternate Mobile", key: "alternateMobile", width: 16 },
  { header: "Qualification", key: "qualification", width: 16 },
  { header: "Department", key: "department", width: 24 },
  { header: "Address", key: "address", width: 34 },
  { header: "Client Name", key: "clientName", width: 24 },
  { header: "Date of Joining", key: "joinedDate", width: 18 },
  { header: "Final Status", key: "finalStatus", width: 18 },
  { header: "Email", key: "email", width: 24 },
  { header: "Experience Years", key: "experienceYears", width: 16 },
  { header: "Source Type", key: "sourceType", width: 18 },
  { header: "Source Details", key: "sourceDetail", width: 20 },
] as const;

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFCB05" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF102840" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF2C3E50" } },
    };
  });
}

export async function generateDirectoryTemplateWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "STANCO General Staffing Management";
  wb.created = new Date();

  const dataSheet = wb.addWorksheet("Directory Data", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  dataSheet.columns = DIRECTORY_COLUMNS.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
  }));
  styleHeaderRow(dataSheet.getRow(1));

  dataSheet.getColumn("primaryPhone").numFmt = "@";

  dataSheet.addRow({
    snNo: 1,
    recordType: "College",
    district: "Ranipet",
    name: "[EXAMPLE] Sample Polytechnic College",
    category: "Polytechnic / Diploma",
    distanceKm: "12",
    address: "Walajahpet, Ranipet - 632513",
    contactPerson: "Example Placement Officer",
    primaryPhone: "04172-230813",
    placementEmail: "placement@example.invalid",
    email: "office@example.invalid",
    website: "https://example.invalid",
  });

  dataSheet.addRow({
    snNo: 2,
    recordType: "Vendor",
    district: "Chennai",
    name: "[EXAMPLE] Apex Staffing Partners",
    category: "Manufacturing & Operations",
    distanceKm: "",
    address: "Guindy Industrial Estate, Chennai",
    contactPerson: "Example Coordinator",
    primaryPhone: "+919840000001",
    placementEmail: "",
    email: "vendor@example.invalid",
    website: "https://example.invalid",
  });

  for (let r = 2; r <= 500; r++) {
    dataSheet.getCell(`B${r}`).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: ['"College,Vendor"'],
    };
  }

  const instrSheet = wb.addWorksheet("Instructions");
  instrSheet.columns = [
    { header: "Column", key: "field", width: 26 },
    { header: "Required?", key: "required", width: 14 },
    { header: "Accepted Values & Notes", key: "details", width: 72 },
  ];
  styleHeaderRow(instrSheet.getRow(1));

  const instructions = [
    ["SN. No", "Optional", "Serial number (ignored during import)."],
    ["Record Type", "Optional", "'College' or 'Vendor'. Defaults to 'College' if omitted on a College sheet."],
    ["District", "Required", "District or primary city (e.g., Ranipet, Namakkal, Tiruchirappalli, Madurai, Chennai)."],
    ["College Name", "Required", "College, institution, or vendor name (also accepts 'Name' or 'Vendor Name')."],
    ["College Type", "Optional", "Category / specialization (e.g., Arts & Science, Engineering, ITI, Polytechnic / Diploma)."],
    ["Distance (KM)", "Optional", "Approximate distance in km (stored in notes if provided)."],
    ["Address / Location", "Optional", "Street/campus address or locality."],
    ["Contact Person", "Optional", "Placement officer or vendor SPOC name."],
    ["Contact Number", "Optional", "Stored as text to preserve leading zeroes, STD codes, or semicolon-separated numbers."],
    ["Placement Cell Mail ID", "Optional", "Primary placement cell email address."],
    ["Email ID", "Optional", "General contact email (semicolon-separated values supported)."],
    ["Website", "Optional", "Institution or vendor website URL."],
  ];
  for (const row of instructions) {
    instrSheet.addRow({ field: row[0], required: row[1], details: row[2] });
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

export async function generateSourcedCandidatesTemplateWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "STANCO General Staffing Management";
  wb.created = new Date();

  const dataSheet = wb.addWorksheet("Bulk Entries", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  dataSheet.columns = SOURCED_COLUMNS.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
  }));
  styleHeaderRow(dataSheet.getRow(1));

  dataSheet.getColumn("mobile").numFmt = "@";
  dataSheet.getColumn("alternateMobile").numFmt = "@";
  dataSheet.getColumn("joinedDate").numFmt = "@";

  dataSheet.addRow({
    sNo: 1,
    fullName: "[EXAMPLE] Arun Kumar",
    mobile: "9840000001",
    gender: "Male",
    age: 21,
    alternateMobile: "9840000002",
    qualification: "BE",
    department: "EEE",
    address: "Anna Nagar, Trichy",
    clientName: "Godrej",
    joinedDate: "2026-12-25",
    finalStatus: "Selected",
    email: "arun@example.invalid",
    experienceYears: 0,
    sourceType: "Field Sourcing",
    sourceDetail: "Field Sourcing",
  });

  for (let r = 2; r <= 500; r++) {
    dataSheet.getCell(`D${r}`).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: ['"Male,Female,Other"'],
    };
    dataSheet.getCell(`O${r}`).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [
        '"Field Sourcing,Social Media,Referral,Internal Referral,Vendor,Drive,Campus,Walk-in,Direct Sourcing,Other"',
      ],
    };
  }

  const instrSheet = wb.addWorksheet("Instructions");
  instrSheet.columns = [
    { header: "Column", key: "field", width: 24 },
    { header: "Required?", key: "required", width: 14 },
    { header: "Accepted Values & Format", key: "details", width: 74 },
  ];
  styleHeaderRow(instrSheet.getRow(1));

  const instructions = [
    ["S No", "Optional", "Row serial number."],
    ["Name", "Required", "Candidate full name (min 2 characters)."],
    ["Mobile Number", "Required", "Primary mobile number stored as text (leading zeros preserved)."],
    ["Gender", "Optional", "Male, Female, or Other."],
    ["Age", "Optional", "Numeric age (16–80)."],
    ["Alternate Mobile", "Optional", "Secondary contact number."],
    ["Qualification", "Optional", "Degree/diploma (e.g., BE, B Tech, Diploma, ITI)."],
    ["Department", "Optional", "Specialization/branch (e.g., EEE, ECE, CSE, Mechanical)."],
    ["Address", "Optional", "Candidate residential address."],
    ["Client Name", "Required*", "Assigned client name. If blank or not matched, can use the default client selected in the import dialog."],
    ["Date of Joining", "Optional", "Supports YYYY-MM-DD, MM/DD/YYYY, or text dates like '26th Dec 2026'."],
    ["Final Status", "Optional", "Pending, Selected, Joined, Rejected, Not Interested, Backed Out, On Hold."],
    ["Email / Experience / Source", "Optional", "Optional extended columns; defaults to the import screen's selected Recruitment Source."],
  ];
  for (const row of instructions) {
    instrSheet.addRow({ field: row[0], required: row[1], details: row[2] });
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

export async function generateErrorWorkbook(
  sheetName: string,
  errorRows: Array<{ rowNumber: number; identifier: string; errors: string[] }>
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName);
  ws.columns = [
    { header: "Excel Row #", key: "rowNumber", width: 14 },
    { header: "Record / Name", key: "identifier", width: 32 },
    { header: "Validation Errors", key: "errorText", width: 70 },
  ];
  styleHeaderRow(ws.getRow(1));

  for (const er of errorRows) {
    ws.addRow({
      rowNumber: er.rowNumber,
      identifier: er.identifier,
      errorText: er.errors.join("; "),
    });
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

export function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number" || typeof val === "boolean") return String(val).trim();
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === "object") {
    if ("text" in val && typeof val.text === "string") return val.text.trim();
    if ("result" in val && val.result !== undefined) return String(val.result).trim();
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join("").trim();
    }
  }
  return String(val).trim();
}

/**
 * Parses real-world Excel date strings into YYYY-MM-DD:
 * - "2026-12-25"
 * - "12/26/2026" or "1/20/2027"
 * - "26th Dec 2026" or "26 Dec 2026"
 * Returns null if the string is empty or non-date text (like "Not Interested").
 */
export function parseFlexibleDate(raw: string): string | null {
  const s = (raw || "").trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // MM/DD/YYYY or M/D/YYYY
  const slashMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    // If first part > 12, treat as DD/MM/YYYY; otherwise MM/DD/YYYY
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // "26th Dec 2026", "26 Dec 2026", etc.
  const cleaned = s.replace(/(\d+)(st|nd|rd|th)\b/gi, "$1");
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 2000 && parsed.getFullYear() <= 2040) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(
      parsed.getDate()
    ).padStart(2, "0")}`;
  }

  return null;
}

export async function readWorksheetRows(
  buffer: Buffer,
  preferredSheetName?: string
): Promise<Array<{ rowNumber: number; values: Record<string, string> }>> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);

  const ws =
    (preferredSheetName ? wb.getWorksheet(preferredSheetName) : undefined) ||
    wb.worksheets[0];
  if (!ws) return [];

  const headerRow = ws.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell((cell, colNumber) => {
    headers[colNumber] = cellToString(cell.value).toLowerCase().replace(/\s+/g, " ");
  });

  const rows: Array<{ rowNumber: number; values: Record<string, string> }> = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const record: Record<string, string> = {};
    let hasAnyValue = false;
    headers.forEach((header, colNumber) => {
      if (!header) return;
      const str = cellToString(row.getCell(colNumber).value);
      if (str) hasAnyValue = true;
      record[header] = str;
    });
    if (hasAnyValue) {
      rows.push({ rowNumber, values: record });
    }
  });

  return rows;
}

export async function extractZipAttachments(
  zipBuffer: Buffer
): Promise<Map<string, { originalName: string; buffer: Buffer }>> {
  const zip = await JSZip.loadAsync(zipBuffer);
  const map = new Map<string, { originalName: string; buffer: Buffer }>();

  for (const [entryPath, zipEntry] of Object.entries(zip.files)) {
    if (zipEntry.dir) continue;
    const baseName = path.basename(entryPath);
    if (!baseName || baseName.startsWith(".") || entryPath.includes("__MACOSX")) continue;
    const buf = await zipEntry.async("nodebuffer");
    map.set(baseName.toLowerCase(), { originalName: baseName, buffer: buf });
  }

  return map;
}
