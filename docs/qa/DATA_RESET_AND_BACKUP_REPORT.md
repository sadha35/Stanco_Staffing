# Data Reset & Backup Report

**Execution Date:** 2026-12-09  
**Environment Inspected:** Local Development SQLite (`DATABASE_URL="file:./dev.db"`) — Confirmed NOT production.

## 1. Restorable Backup Created

- **Backup File:** `backups/dev.db.20261209_152456.bak`
- **Size:** 798,720 bytes
- **Status:** Verified on disk prior to any record deletion. Restorable by copying back to `prisma/dev.db`.

## 2. Disposable QA Test Data Removed (Positively Identified `QA-TEST-*` Only)

| Entity | Records Removed | Identification Rule |
|---|---:|---|
| Users | 9 | `email LIKE '%@stancotest.invalid'` or `fullName LIKE 'QA-TEST-%'` |
| Managers / Team Members | 2 / 4 | Linked to QA test users |
| Clients / Job Requirements | 6 / 12 | `name LIKE 'QA-TEST-%'` |
| Vendors | 8 | `name LIKE 'QA-TEST-%'` |
| Colleges | 6 | `name LIKE 'QA-TEST-%'` |
| Daily Reports / Approvals | 12 / 20 | Linked to QA test recruiters |
| Recruitment Targets | 8 | Linked to QA test recruiters |
| Audit Logs | 24 | Linked to QA test actors |

## 3. Live Business Data Preserved & Reconciled

- **0 genuine business records were deleted.**
- **11 genuine `@stancosolutions.com` accounts** preserved intact.
- **18 real STANCO clients** + **18 job requirements** restored & reconciled.
- **2 verified STANCO vendors** (`Ragubathi`, `Sathiya`) preserved & active.
- **77 real Tamil Nadu colleges** imported directly from `Files/college_directory_tamil_nadu_districts - dhakshanamoorthy.xlsx` with full workbook/sheet/row/SN provenance.
- **0 synthetic candidates or demo reports** remain in the database.
