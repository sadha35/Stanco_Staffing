# Security & Permission Audit

**Audit Date:** 2026-12-09

## 1. Authentication & Session Controls

- **Password Storage:** `bcryptjs` salted hashes stored in `users.passwordHash`. Plaintext passwords are never logged or returned by any API.
- **Session Cookies:** Signed HTTP-only session cookie via `SESSION_SECRET`.
- **Verified Behaviors:**
  - Invalid credentials return `HTTP 401` (`TC-AUTH-01`).
  - Missing/empty credentials return `HTTP 400` (`TC-AUTH-02`).
  - Unauthenticated API requests to `/api/clients` return `HTTP 401` (`TC-AUTH-03`).
  - Authenticated logins redirect strictly by server-validated role (`/admin`, `/business-head`, `/manager`, `/recruiter`).

## 2. Role-Based Access Control (RBAC) Verification

| Test | Role | Endpoint / Action | Result |
|---|---|---|---|
| TC-RBAC-01 | Recruiter | `GET /api/users` | Blocked (`HTTP 403`) |
| TC-RBAC-02 | Recruiter | `GET /api/admin/permissions` | Blocked (`HTTP 403`) |
| TC-RBAC-03 | Manager | `GET /api/admin/permissions` | Blocked (`HTTP 403`) |
| TC-RBAC-04 | Business Head | `GET /api/admin/permissions` | Blocked (`HTTP 403`) |

## 3. Data & File Protection

- All uploaded CVs, bulk Excel sheets, client commercial files, vendor agreements, and profile avatars are stored outside `public/` under `protected_media/<organizationId>/...` and served only through authenticated API routes.
- Multi-tenant `organizationId` scoping is enforced on every Prisma query.

## 4. Recommendations Before Production Cutover

1. Rotate `SESSION_SECRET` to a cryptographically generated production secret stored in a secrets manager.
2. Migrate from local SQLite (`file:./dev.db`) to managed PostgreSQL 16 (`prisma/schema.postgresql.prisma`) with automated daily snapshots.
3. Add rate-limiting / brute-force lockout middleware on `POST /api/auth/login` at the edge/reverse proxy.
