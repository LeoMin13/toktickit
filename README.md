# TokTickIT

IT service desk application — CPE 334 (Labs 1–4).

- **Labs 1–2:** Ticket creation, categorization, attachments, Requester *My Tickets* & Ticket Detail, Zen Green design system.
- **Lab 3:** Real authenticated users (`REQUESTER`, `IT_STAFF`, `ADMIN`), role-based authorization, IT Staff Ticket Queue & Ticket Detail, Public Comments / Internal Notes, and Administrator User Management.
- **Lab 4:** **Actions Taken** (create/edit with optimistic locking and `clientRequestId` idempotency), **Ticket Workflow Hardening** (strict 8-status transition matrix, resolution gate requiring ≥ 1 Action Taken + active IT Staff/Admin owner, mandatory `expectedVersion` conflict detection, server-side `mustChangePassword` enforcement), **Role-Based Dashboards** (Staff/Admin & Requester KPIs with drill-down filters), and **WCAG 2.1 AA Accessibility, Responsive & Regression Verification**.

## Stack

React + TypeScript + Vite + Bootstrap · Node.js + Express + TypeScript · PostgreSQL + Prisma · Vitest + Supertest · Playwright + `@axe-core/playwright`

## Setup

### Prerequisites
- Node.js 20+ and npm
- PostgreSQL 14+ running locally

### 1. Database
```bash
psql -U postgres -c "CREATE DATABASE toktickit;"
```

### 2. Backend (Migration & Idempotent Seed)
```bash
cd server
npm install
cp .env.example .env   # edit DATABASE_URL (and SESSION_SECRET) with your local values
npx prisma migrate deploy
npm run prisma:seed    # idempotent: safe to re-run
npm run dev            # http://localhost:3000
```

#### Database Rollback (Lab 4 Migration)
To roll back the Lab 4 schema changes (`ActionTaken` table and `Ticket.version` column) while preserving Lab 1–3 data:
```bash
psql -U postgres -d toktickit -f server/prisma/migrations/20261210041639_add_actions_taken_and_ticket_version/rollback.sql
```

### 3. Frontend
```bash
cd client
npm install
npm run dev            # http://localhost:5173
```

## Local Development Accounts (Seed)

For local development only — never use these in production.

| Role | Email | Password | Notes |
|---|---|---|---|
| Requester | `jennifer.anderson@example.com` | `Requester123!` | Tickets across all 8 statuses |
| Requester (empty) | `david.lee@example.com` | `Requester123!` | Zero tickets (empty-state dashboard) |
| IT Staff | `alex.thompson@tiktockit.com` | `Staff123!` | Active IT Staff with owned tickets & actions |
| IT Staff | `priya.patel@tiktockit.com` | `Staff123!` | Active IT Staff (multi-staff collaboration) |
| IT Staff (empty) | `chris.nguyen@tiktockit.com` | `Staff123!` | Zero owned tickets (zero-metric staff dashboard) |
| Administrator | `admin@tiktockit.com` | `Admin123!` | Full access + Admin User Management & user counts |

The seed also creates:
- Two inactive accounts (`former.employee@example.com`, `inactive.staff@tiktockit.com`) to verify inactive users cannot sign in or be assigned as ticket owners.
- 18 idempotent demo tickets (`TKT-2026-900001` through `TKT-2026-900018`) covering all 8 statuses, all 3 priorities, unassigned/assigned states, 0/1/≥ 3 actions taken, resolution-gate demos, and a legacy ticket with `itPriority = null`.
- Users created by an Administrator must change their initial password at first login (enforced both in the UI and server-side with `403 PASSWORD_CHANGE_REQUIRED`).

## Tests

```bash
# Server: unit, API, workflow, migration, rollback, authz, perf-smoke (Labs 1–4)
cd server && npm test

# Client: UI component & Zen Green style tests (Labs 1–4)
cd client && npm test

# E2E: Playwright workflow, dashboards, responsive, WCAG 2.1 AA a11y & regression
# (requires backend on :3000 and frontend on :5173)
cd e2e && npx playwright test lab-04
```

Visual regression screenshots are saved under `artifacts/lab-04/screenshots/` (`staff-dashboard/`, `requester-dashboard/`, `actions-taken/`).

## Documentation

### Lab 4
- [`docs/lab-04/specification.md`](docs/lab-04/specification.md) — Sprint 4 engineering specification (FR-01–FR-20, BR-01–BR-26, AC-01–AC-35)
- [`docs/lab-04/api-spec.md`](docs/lab-04/api-spec.md) — API contract & error codes
- [`docs/lab-04/ui-spec.md`](docs/lab-04/ui-spec.md) — Zen Green UI & accessibility specification
- [`docs/lab-04/tests.md`](docs/lab-04/tests.md) — Test plan, AC traceability & final results
- [`docs/lab-04/reviewer.md`](docs/lab-04/reviewer.md) — Peer review record & integration findings
- [`docs/lab-04/ai-use.md`](docs/lab-04/ai-use.md) — AI use & reflection

### Previous Labs
- `docs/lab-03/` — Lab 3 specification, API/UI specs, test plan, peer review record, and AI use
