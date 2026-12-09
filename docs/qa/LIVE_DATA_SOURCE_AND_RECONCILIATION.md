# Live Data Source & Reconciliation Report

**Date:** 2026-12-09  
**Original Source Workbooks Unmodified:** Confirmed (`Files/college_directory_tamil_nadu_districts - dhakshanamoorthy.xlsx` was read-only; no source file was renamed, modified, or deleted).

## 1. College Directory Reconciliation

- **Source File:** `Files/college_directory_tamil_nadu_districts - dhakshanamoorthy.xlsx`
- **Worksheets Found:** `College Directory` (77 populated data rows), `Sources` (13 provenance rows)
- **Imported Records:** 77 / 77 (`DirectoryEntry` with `recordType = "COLLEGE"`)
- **Duplicates Skipped:** 0
- **Provenance Preserved:** Workbook filename, worksheet name, source row number, `SN. No`, distance (if present), and secondary general email stored in `notes`.

### Data Quality Observations (Raw Empty Values Preserved — Not Fabricated)

| Field | Missing Count (of 77) | Handling |
|---|---:|---|
| Contact Person | 76 | Preserved empty (`""`) |
| Contact Number | 5 | Preserved empty (`""`) |
| Email (Placement & General) | 23 | Preserved empty (`""`) |
| Website | 57 | Preserved empty (`""`) |
| Distance (KM) | 77 | Preserved empty (not coerced to `0`) |
| Non-standard Email Warnings | 0 | All populated emails passed format validation |

## 2. Client Master Reconciliation

- **Authoritative Baseline:** 18 real STANCO clients (`STANCO_Client_Wise_Weekly_Hiring_Tracker (3).xlsx` — `Client Master` worksheet, rows 2–19, reconciled via `prisma/seed.ts` baseline).
- **Clients Restored & Verified:** 18 (`Zebronics`, `TVS SBL`, `Intergrow`, `Emerald`, `Godrej`, `RV Forms`, `ASM Technologies`, `JM Frictech`, `GE Tek`, `Integra`, `Amrutanjan`, `Cape Electric`, `Udaan`, `Clarion`, `GRB`, `TRANS ACNR`, `Gestamp Automotive Pvt Ltd`, `HL Mando`).
- **Job Requirements Linked:** 18 (preserving exact salary strings, `GS`/`NAPS` scheme labels, and legacy `activeCount`/`currentRequirement` snapshots).
- **Weekly Tracker Incomplete Rows:** Not fabricated or promoted into KPIs; the 3 incomplete legacy rows (`Balaji`, `Zebronics`, `Ram`) remain flagged for manual completion before historical import.

## 3. Vendor Master Limitation

- **Verified Real Vendors Preserved:** 2 (`Ragubathi`, `Sathiya`) with `status = "ACTIVE"`, `approvalStatus = "APPROVED"`, `invoiceableDays = 30`.
- **Template Protection:** No example vendors from `stanco-vendor-college-directory-template.xlsx` were imported. Colleges were strictly kept as `COLLEGE` records and never classified as vendors.
- **Action Required:** Supply an authoritative real Vendor Master workbook if additional genuine vendors are to be onboarded.
