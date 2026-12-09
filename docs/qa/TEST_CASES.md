# Executed Test Cases Matrix

**Execution Timestamp:** 2026-12-09 (Post-Fix Regression Run)  
**Result:** 47 / 47 PASSED (0 Failed)

| Test ID | Category | Test Case | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| TC-AUTH-01 | Auth | Reject invalid password | HTTP 401 | HTTP 401 | PASS |
| TC-AUTH-02 | Auth | Reject empty credentials | HTTP 400 | HTTP 400 | PASS |
| TC-AUTH-03 | Security | Block unauthenticated `/api/clients` | HTTP 401 | HTTP 401 | PASS |
| TC-AUTH-04 | Auth | Super Admin login & redirect | HTTP 200 -> `/admin` | HTTP 200, redirect=`/admin` | PASS |
| TC-AUTH-05 | Auth | Business Head login & redirect | HTTP 200 -> `/business-head` | HTTP 200, redirect=`/business-head` | PASS |
| TC-AUTH-06 | Auth | Manager login & redirect | HTTP 200 -> `/manager` | HTTP 200, redirect=`/manager` | PASS |
| TC-AUTH-07 | Auth | Recruiter login & redirect | HTTP 200 -> `/recruiter` | HTTP 200, redirect=`/recruiter` | PASS |
| TC-RBAC-01 | Security | Recruiter blocked from `/api/users` | HTTP 403 | HTTP 403 | PASS |
| TC-RBAC-02 | Security | Recruiter blocked from `/api/admin/permissions` | HTTP 403 | HTTP 403 | PASS |
| TC-RBAC-03 | Security | Manager blocked from `/api/admin/permissions` | HTTP 403 | HTTP 403 | PASS |
| TC-RBAC-04 | Security | Business Head blocked from `/api/admin/permissions` | HTTP 403 | HTTP 403 | PASS |
| TC-RT-01 | Routes | Public -> `/login` | HTTP 200 | HTTP 200 (39ms) | PASS |
| TC-RT-02..05 | Routes | Super Admin -> `/admin`, `/admin/users`, `/admin/permissions`, `/admin/reporting-config` | HTTP 200 | All HTTP 200 (16–44ms) | PASS |
| TC-RT-06..13 | Routes | Business Head -> `/business-head` & all 7 `/business-head/analytics/*` routes | HTTP 200 | All HTTP 200 (14–21ms) | PASS |
| TC-RT-14..20 | Routes | Manager -> `/manager`, `/manager/performance`, `/manager/sourcing`, `/clients`, `/vendors-colleges`, `/reports`, `/candidates` | HTTP 200 | All HTTP 200 (10–23ms) | PASS |
| TC-RT-21..23 | Routes | Recruiter -> `/recruiter`, `/recruiter/candidates`, `/recruiter/target-monitor` | HTTP 200 | All HTTP 200 (16–20ms) | PASS |
| TC-DATA-01 | Live Data | `/api/clients` returns 18 real STANCO clients | count = 18 | count = 18 | PASS |
| TC-DATA-02 | Live Data | `/api/directory` returns 77 real TN colleges | count = 77 | count = 77 | PASS |
| TC-DATA-03 | Live Data | `/api/vendors` returns 2 verified STANCO vendors | count = 2 | count = 2 | PASS |
| TC-WF-01 | Workflow | Recruiter creates single candidate | HTTP 201 | HTTP 201 (`CND-00001`) | PASS |
| TC-WF-02 | Workflow | Duplicate mobile detection | `found=true, locked=true` | `found=true, locked=true` | PASS |
| TC-WF-03 | Workflow | 6-stage lifecycle (`Sourced -> Billed`) | All 5 transitions HTTP 200 | All 5 transitions HTTP 200 | PASS |
| TC-WF-04 | Workflow | Bulk status update (`/api/candidates/bulk-status`) | HTTP 200, updated=1 | HTTP 200, updated=1 | PASS |
| TC-WF-05 | Workflow | Recruiter submits vendor for approval | HTTP 201, `SUBMITTED` | HTTP 201, `SUBMITTED` | PASS |
| TC-WF-06 | Workflow | Manager approves submitted vendor | HTTP 200 | HTTP 200 (after `DEF-001`/`DEF-002` fix) | PASS |
| TC-WF-07 | Workflow | Profile API (`/api/profile`) | HTTP 200 | HTTP 200 | PASS |
| TC-WF-08 | Workflow | Performance API (`/api/performance`) | HTTP 200 | HTTP 200 | PASS |
| TC-WF-09 | Workflow | Excel export (`/api/reports/export`) | Valid XLSX binary | HTTP 200, 6,043 bytes | PASS |
| TC-CLEAN-01 | Data Safety | Zero synthetic QA leftovers after cleanup | `0 cand, 2 vend, 18 cli, 77 col` | `0 cand, 2 vend, 18 cli, 77 col` | PASS |
