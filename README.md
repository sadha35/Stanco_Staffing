<div align="center">

# STANCO GSMS — General Staffing Management System

**Enterprise Staffing Operations, Candidate Lifecycle Tracking, Automated Daily Reporting & Executive Business Intelligence Platform**

[![Next.js](https://img.shields.io/badge/Next.js-15.5-102840?style=for-the-badge&logo=next.js&logoColor=FFCB05)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-102840?style=for-the-badge&logo=react&logoColor=FFCB05)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-102840?style=for-the-badge&logo=typescript&logoColor=FFCB05)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-6.19-102840?style=for-the-badge&logo=prisma&logoColor=FFCB05)](https://www.prisma.io/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-102840?style=for-the-badge&logo=tailwindcss&logoColor=FFCB05)](https://tailwindcss.com/)

</div>

---

## Executive Overview

**STANCO GSMS (General Staffing Management System)** is a full-stack enterprise web application built for **STANCO Solutions** to unify end-to-end general staffing operations — connecting **Recruiters**, **Managers**, **Business Heads**, and **Super Admins** on a single platform from candidate sourcing through client billing.

<p align="center">
  <img src="docs/images/screen-login.png" alt="STANCO GSMS Login Page" width="100%" />
</p>

### Key Highlights
- **6-Stage Recruitment Lifecycle**: Unified candidate progression across `Sourced → To Be Interviewed → Interviewed → To Be Joined → Joined → Billed` with full audit history.
- **Cumulative Daily Draft & Automatic End-of-Day Submission**: Recruiters add candidates, CVs, and bulk Excel sheets throughout the day into an auto-saved daily draft that automatically finalizes and submits to their Manager at end of day — ready for next-morning verification.
- **Client-Requirement Fulfillment Incentive Engine**: Recruiter incentives automatically unlock when cumulative **Joined** candidates fulfill the assigned client's overall requirement (configurable by Managers with quick presets and per-extra-joining bonuses).
- **7-Module Executive BI Analytics Suite**: Dedicated Business Head analytics workspace covering Overall Staffing, Client Performance, Recruiter Performance, Target Monitor, Joining Reports, Target Achievement, and Performance Comparison.
- **Centralized Duplicate Protection & Active Candidate Lock**: Automatic mobile/email duplicate detection across the organization with Manager-approved reassignment workflows.
- **Vendor & College Partner Management**: End-to-end vendor onboarding with commercials & file attachments, multi-stage approval workflow, invoiceable-day tracking, and a searchable Tamil Nadu college placement directory.

---

## End-to-End Recruitment & Reporting Workflow

<p align="center">
  <img src="docs/images/gsms-recruitment-workflow.jpg" alt="STANCO GSMS Recruitment Lifecycle and Daily Reporting Workflow" width="100%" />
</p>

### Operational Data Flow

```mermaid
flowchart LR
    A[1. Sourced] --> B[2. To Be Interviewed]
    B --> C[3. Interviewed]
    C --> D[4. To Be Joined / Selected]
    D --> E[5. Joined]
    E --> F[6. Billed]

    subgraph Daily["Cumulative Daily Reporting (Zero Manual Friction)"]
      direction TB
      D1[Recruiter Adds Candidates / CVs / Bulk Excel] --> D2[Auto-Saved to Cumulative Daily Draft]
      D2 --> D3[Auto-Finalized at End of Day]
      D3 --> D4[Manager Reviews CVs & Excel Sheets Next Morning]
      D4 --> D5[Approved & Locked / Returned for Revision]
    end

    subgraph Incentive["Client Requirement Incentive Engine"]
      direction TB
      I1[Cumulative Joined Count] --> I2{Joined >= Client Requirement?}
      I2 -- Yes --> I3[Incentive Unlocked Banner & Payout]
      I2 -- No --> I4[Live Progress Tracked in Target Monitor]
    end

    A -.-> D1
    E -.-> I1
```

---

## Role-Based Portals & Functionalities

STANCO GSMS enforces strict server-side Role-Based Access Control (**RBAC**) across four specialized portals:

<p align="center">
  <img src="docs/images/gsms-role-portals.jpg" alt="STANCO GSMS Role-Based Portals and Core Capabilities" width="100%" />
</p>

### 1. Recruiter Workspace (`/recruiter`)

<p align="center">
  <img src="docs/images/screen-recruiter-workspace.png" alt="STANCO GSMS Recruiter Workspace" width="100%" />
</p>

- **Hover-to-Open Candidate Entry**: Clean, collapsible candidate entry card that smoothly opens on hover/focus and auto-saves in-progress entries to `localStorage` across page refreshes.
- **3 Sourcing Channels**: Single Candidate Entry, **Bulk Excel Upload** (with template download & validation preview), and **CV Upload with Deterministic Auto-Fill** (PDF / DOCX / TXT).
- **My Candidates & Collapsible Filters**: Multi-criteria filtering (Client, Status, Sort, Date Range) and **Bulk Status Update** inside a collapsible filter drawer.
- **Daily Reports & Draft Preview**: Preview any Draft or submitted Daily Report inline — complete with KPI totals, attached candidate CVs (inline CV viewer & download), and uploaded Bulk Excel sheet previews.
- **Target Monitor (`/recruiter/target-monitor`)**: Daily & weekly target tracking, date-wise breakdown, and exportable reports.
- **Client-Requirement Incentive Banner**: Automatically unlocks when cumulative Joined candidates meet/exceed the assigned client's overall requirement (auto-hides after 10 seconds with a **View Incentive** pill).

### 2. Manager Operations (`/manager`)

<p align="center">
  <img src="docs/images/screen-manager-overview.png" alt="STANCO GSMS Manager Overview" width="100%" />
</p>

- **Team Overview & Lifecycle KPIs**: Live team sourcing, interview, selection, joining, and billing funnel with consolidated timeline filtering (`Today`, `This Week`, `This Month`, `Q1–Q4`, `Custom`).
- **Auto-Calculated Target Assignment**: Assign `Daily`, `Weekly`, or `Monthly` targets — Target End Date and target quotas auto-calculate from the Start Date and Period while remaining fully editable.
- **Incentive & Internal Referral Policy Management**: Configure client-requirement fulfillment incentive presets, payout amounts, and employee referral DOJ eligibility windows.
- **Direct Candidate Sourcing (`/manager/sourcing`)**: Hover-to-open direct candidate entry, **Bulk Excel Upload**, collapsible filters, and bulk status updates.
- **Daily Report Verification (`/reports`)**: Review auto-submitted recruiter reports, inspect attached CVs & Bulk Excel files inline, and **Approve & Lock** or **Return** with remarks.

<p align="center">
  <img src="docs/images/screen-daily-reports.png" alt="STANCO GSMS Daily Reports Verification" width="100%" />
</p>
- **Clients & Requirements (`/clients`)**: Manage client accounts, commercials & document attachments, job requirements with JD images, recruiter allocations, and vendor mappings.
- **Vendors & Colleges (`/vendors-colleges`)**: Onboard vendors with MSA/commercial documents, manage colleges, and track partner timelines.

### 3. Business Head BI (`/business-head`)

<p align="center">
  <img src="docs/images/screen-business-head-analytics.png" alt="STANCO GSMS Business Head Analytics" width="100%" />
</p>

- **Executive Summary Dashboard**: Organization-wide KPIs, top recruiters leaderboard, sourcing channel breakdown, and direct quick links into all analytics modules.
- **7-Module Analytics Suite (`/business-head/analytics/*`)**:
  1. **Staffing Performance**: Executive KPIs, recruitment lifecycle funnel, monthly sourcing vs. joining trends, and stage distributions.
  2. **Client Performance**: Ranked horizontal comparisons, fill-rate progress, and client-level drilldowns.
  3. **Recruiter Performance**: Productivity rankings, sourcing vs. joining comparisons, and recruiter contribution breakdown.
  4. **Target Monitor**: Individual recruiter selector with daily/weekly/monthly/quarterly metrics and activity timelines.
  5. **Joining Reports**: Today / week / month joining counts, pending & delayed joinings, client joining mix, and upcoming DOJ schedule.
  6. **Target Achievement**: Organization-wide quota attainment, recruiters meeting vs. below target, and achievement distribution.
  7. **Performance Comparison**: Side-by-side benchmarking across Recruiters, Clients, and Time Periods.
- **Vendor Approval Governance**: Approve or reject submitted staffing vendors with full audit trail.
- **Export Preview & Download**: Preview data tables before exporting to **Excel (`.xlsx`)** or **CSV (`.csv`)**.

### 4. Super Admin Governance (`/admin`)
- **System Overview**: Live user, organization, and operational health summary.
- **User & Hierarchy Management (`/admin/users`)**: Create/edit/deactivate logins, manage roles, and assign recruiters to reporting managers.
- **Access & Permissions (`/admin/permissions`)**: Granular role-based feature permissions (`VIEW`, `CREATE`, `EDIT`, `DELETE`, `EXPORT`).
- **Reporting Configuration (`/admin/reporting-config`)**: Configure organization timezone, cut-off times, grace periods, and late-submission policies.

---

## Core Enterprise Capabilities

| Capability | Description |
|---|---|
| **Profile & Photo Adjuster** | Inline profile view/update modal with an HTML5 Canvas **Profile Photo Adjuster** (zoom, drag/pan, Fit Inside / Fill Frame, custom background color). |
| **Theme & Brand Identity** | Full Light & Dark mode support built around STANCO Navy (`#102840`), Brand Gold (`#FFCB05`), Roboto typography, and airy STANCO light-gradient card surfaces. |
| **Clickable Logo Navigation** | Clicking the STANCO logo (desktop collapsed/expanded sidebar or mobile drawer) routes directly to the logged-in user's primary workspace. |
| **Export Preview Modal** | Interactive tabular preview modal prior to downloading Excel/CSV exports across Candidates, Clients, Vendors, Colleges, and Daily Reports. |
| **Duplicate & Reassignment Guard** | Prevents duplicate active candidate ownership while allowing structured Manager-reviewed reassignment requests. |
| **Audit Logging & Notifications** | Every state mutation (candidate edits, report verifications, vendor approvals, target assignments, config changes) is recorded in `AuditLog` with targeted in-app `Notification` alerts. |

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | Next.js 15.5 (App Router, Server & Client Components) |
| **UI & Styling** | React 19, TypeScript 5.7, Tailwind CSS 3.4, Lucide Icons, Framer Motion, Sonner |
| **Data Visualization** | Recharts (Funnels, Area, Bar, Donut, Composed & Comparison Charts) |
| **Database & ORM** | Prisma 6.19 (SQLite for local dev, PostgreSQL schema ready at `prisma/schema.postgresql.prisma`) |
| **Auth & Security** | HTTP-only signed session cookies (`bcryptjs` password hashing, server-side RBAC guards) |
| **Validation & Files** | Zod 3, ExcelJS (`.xlsx` import/export), `pdf-parse` (CV extraction), protected local media storage |

---

## Project Structure

```text
├── docs/
│   ├── images/                     # Workflow, architecture, and platform preview visuals
│   └── qa/                         # QA audit reports, test cases, security & readiness docs
├── prisma/
│   ├── schema.prisma               # Primary Prisma schema (SQLite local dev)
│   ├── schema.postgresql.prisma    # Production PostgreSQL schema
│   └── seed.ts                     # Core organization, users, clients & vendors seed
├── public/                         # Static brand assets (STANCO Solutions logo)
├── src/
│   ├── app/
│   │   ├── (portal)/               # Authenticated role portals (recruiter, manager, business-head, admin, reports, clients, candidates, vendors-colleges, directory, jobs)
│   │   ├── api/                    # REST API routes (auth, candidates, reports, clients, jobs, vendors, directory, targets, incentives, profile, exports)
│   │   ├── login/                  # Split-screen enterprise authentication page
│   │   └── globals.css             # Theme tokens & STANCO light/dark gradients
│   ├── components/                 # Modular UI clients, charts, modals, and primitives
│   └── lib/                        # Auth, Prisma client, auto-finalize drafts, analytics, lifecycle, filter engine, Excel & CV parsers
├── next.config.ts                  # Optimized Next.js configuration
├── tailwind.config.ts              # STANCO brand design system tokens
└── package.json
```

---

## Getting Started

### Prerequisites
- **Node.js** `>= 20.x`
- **npm** `>= 10.x`

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/Shyam-Kumar-2004/GSMS.git
cd GSMS
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and update the secret key:
```bash
cp .env.example .env
```
```env
DATABASE_URL="file:./dev.db"
SESSION_SECRET="replace-with-a-strong-random-secret"
```

### 3. Initialize Database & Seed Baseline Data
```bash
npx prisma generate
npx prisma db push
npm run db:seed
```

### 4. Run Locally
```bash
# Development mode
npm run dev

# Production build & start
npm run typecheck
npm run build
npm run start
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Role Accounts (Local Seed)

| Role | Email | Default Password | Landing Portal |
|---|---|---|---|
| **Business Head** | `businesshead@stancosolutions.com` | `Stanco@123` | `/business-head` |
| **Manager** | `manager@stancosolutions.com` | `Stanco@123` | `/manager` |
| **Recruiter** | `prakash.r@stancosolutions.com` | `Stanco@123` | `/recruiter` |

> **Security Note**: Rotate default passwords and switch `prisma/schema.postgresql.prisma` with a managed PostgreSQL instance + object storage before deploying to production.

---

## Documentation & QA Reports

Comprehensive QA and readiness documentation is included under [`docs/qa/`](docs/qa/):
- [`FINAL_READINESS_REPORT.md`](docs/qa/FINAL_READINESS_REPORT.md)
- [`QA_AUDIT_REPORT.md`](docs/qa/QA_AUDIT_REPORT.md)
- [`SECURITY_AND_PERMISSION_AUDIT.md`](docs/qa/SECURITY_AND_PERMISSION_AUDIT.md)
- [`RESPONSIVE_AND_UI_UX_AUDIT.md`](docs/qa/RESPONSIVE_AND_UI_UX_AUDIT.md)
- [`TEST_CASES.md`](docs/qa/TEST_CASES.md)

---

<div align="center">
  <strong>STANCO Solutions · General Staffing Management System (GSMS)</strong>
</div>
