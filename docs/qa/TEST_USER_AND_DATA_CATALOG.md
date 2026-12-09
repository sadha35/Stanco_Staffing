# Test User & Data Catalog

**Environment:** Local SQLite Development (`prisma/dev.db`)  
**Backup Location:** `backups/dev.db.20261209_152456.bak`

## 1. Preserved Live STANCO Accounts (11 Total)

| Full Name | Email | Role | Status |
|---|---|---|---|
| App Admin | `admin@stancosolutions.com` | `SUPER_ADMIN` | Active |
| Karthikeyan Raghavan | `businesshead@stancosolutions.com` | `BUSINESS_HEAD` | Active |
| Karthick Kumar D | `manager@stancosolutions.com` | `MANAGER` | Active |
| Prakash R | `prakash.r@stancosolutions.com` | `RECRUITER` (`REC-001`) | Active |
| Balaji S | `balaji.s@stancosolutions.com` | `RECRUITER` (`REC-002`) | Active |
| Ramkumar R | `ramkumar.r@stancosolutions.com` | `RECRUITER` (`REC-003`) | Active |
| Shankar | `shankar@stancosolutions.com` | `RECRUITER` (`REC-004`) | Active |
| Dhakshnamoorthy M | `dhakshnamoorthy.m@stancosolutions.com` | `RECRUITER` (`REC-005`) | Active |
| Sivanathan | `sivanathan@stancosolutions.com` | `RECRUITER` (`REC-006`) | Active |
| Laxmi Thapa | `laxmi.thapa@stancosolutions.com` | `RECRUITER` (`REC-007`) | Active |
| Augusty Pandey | `augusty.pandey@stancosolutions.com` | `RECRUITER` (`REC-008`) | Active |

*(Passwords are never hardcoded in QA reports; managed securely via bcrypt hashes in the database.)*

## 2. Prior `QA-TEST-*` Accounts & Synthetic Records Removed

- 9 `qa.*@stancotest.invalid` accounts (2 Super Admin, 1 Business Head, 2 Managers, 4 Recruiters)
- 6 `QA-TEST-*` clients, 12 `QA-TEST-*` job requirements, 8 `QA-TEST-*` vendors, 6 `QA-TEST-*` colleges
- 12 QA daily reports, 20 report approval logs, 8 QA targets, 24 QA audit logs

## 3. Ephemeral Verification Records (`QA-VERIFY-*`)

During automated workflow execution (`run_qa_suite.mjs`), 1 temporary candidate (`QA-VERIFY-Candidate One`) and 1 temporary vendor (`QA-VERIFY-Staffing Partner`) were created to verify E2E workflows and immediately purged in a `finally` block. Post-test verification (`TC-CLEAN-01`) confirmed **0 candidates, 2 real vendors, 18 real clients, 77 real colleges**.
