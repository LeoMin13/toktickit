# TokTickIT

IT service desk application — CPE 334 (Labs 1–3).

Lab 3 adds real authenticated users (Requester, IT Staff, Administrator),
role-based authorization, the IT Staff Ticket Queue and Ticket Detail, and
the Administrator User Management screen.

## Stack
React + TypeScript + Vite + Bootstrap · Node.js + Express + TypeScript · PostgreSQL + Prisma · Vitest + Supertest · Playwright

## Setup

### Prerequisites
- Node.js 20+ and npm
- PostgreSQL 14+ running locally

### 1. Database
```bash
psql -U postgres -c "CREATE DATABASE toktickit;"
```

### 2. Backend
```bash
cd server
npm install
cp .env.example .env   # edit DATABASE_URL (and SESSION_SECRET) with your local values
npx prisma migrate deploy
npm run prisma:seed
npm run dev            # http://localhost:3000
```

### 3. Frontend
```bash
cd client
npm install
npm run dev            # http://localhost:5173
```

## Local Development Accounts (seed)

For local development only — never use these in production.

| Role | Email | Password |
|---|---|---|
| Requester | jennifer.anderson@example.com | Requester123! |
| IT Staff | alex.thompson@tiktockit.com | Staff123! |
| Administrator | admin@tiktockit.com | Admin123! |

The seed also creates additional Requesters and IT Staff, plus one inactive
account per role family (`former.employee@example.com`,
`inactive.staff@tiktockit.com`) to verify that inactive users cannot sign in.
Users created by an Administrator must change their initial password at
first login.

## Tests

```bash
cd server && npm test            # unit + API (requires the database)
cd client && npm test            # UI component tests
cd e2e && npx playwright test    # E2E + responsive screenshots (server and client running)
```

Screenshots are written to `artifacts/lab-03/screenshots/`.

## Documentation

- `docs/lab-03/specification.md` — engineering specification
- `docs/lab-03/ui-spec.md` — Zen Green UI specification
- `docs/lab-03/api-spec.md` — API contract
- `docs/lab-03/tests.md` — test plan and results
- `docs/lab-03/reviewer.md` — peer review record
- `docs/lab-03/ai-use.md` — AI use and reflection
