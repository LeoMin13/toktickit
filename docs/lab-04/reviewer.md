# Lab 4 — Peer Review Record

## Reviewer Identity

| Field | Value |
|---|---|
| Name | LEPOUTRE Léo |
| Student ID | 69540460045 |
| GitHub username | LeoMin13 |
| Peer reviewer of my PRs | ClemDelGh |

## Pull Requests I Submitted (reviewed by peer)

All Lab 4 work was split into 12 GitHub Issues (`#41`–`#52`), tracked on
GitHub Kanban Project #5, implemented on one `feature/lab4-*` branch per
Issue, and submitted as a Pull Request targeting `lab4-staging` with
`ClemDelGh` as reviewer. Once all 12 issues are merged into
`lab4-staging`, a final release PR merges `lab4-staging` into `main`
with `ClemDelGh` as reviewer.

| Issue | PR | Branch → Target | Merged | Reviewer | Review Received |
|---|---|---|---|---|---|
| #41 (Lab 4 #1) | #53 | `feature/lab4-1-specification` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "way to go !" |
| #42 (Lab 4 #2) | #54 | `feature/lab4-2-api-ui-specs` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "You're goated twin :fire:" |
| #43 (Lab 4 #3) | #55 | `feature/lab4-3-test-plan` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "can't wait for more (please continue)" |
| #44 (Lab 4 #4) | #56 | `feature/lab4-4-database` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "looks good" |
| #46 (Lab 4 #6) | #57 | `feature/lab4-6-workflow-backend` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "damn" |
| #45 (Lab 4 #5) | #58 | `feature/lab4-5-actions-api` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "nice" |
| #47 (Lab 4 #7) | #59 | `feature/lab4-7-dashboards-api` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "i might be in love / Good code though, continue!" |
| #48 (Lab 4 #8) | #60 | `feature/lab4-8-actions-ui` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "nice work" |
| #49 (Lab 4 #9) | #61 | `feature/lab4-9-workflow-ui` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "wowowow" |
| #50 (Lab 4 #10) | #62 | `feature/lab4-10-dashboards-ui` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "crazy" |
| #51 (Lab 4 #11) | #63 | `feature/lab4-11-e2e-regression` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "PUISSANT" |
| #52 (Lab 4 #12) | #64 | `feature/lab4-12-final-delivery` → `lab4-staging` | 2026-12-10 | ClemDelGh | Approved — "LEGENDAIRE" |

## Detailed Review & Integration Findings

In addition to per-PR peer reviews, the full application was audited
against `docs/lab-04/specification.md`, `api-spec.md`, `ui-spec.md`, and
`tests.md` using automated regression suites, axe-core WCAG 2.1 AA
scans, responsive viewport checks, and manual inspection of generated
screenshots.

### Finding 1 — Lab 3 Finding 1 Closed: Server-side mandatory password change enforcement

**Severity:** High (FR-17 / AC-29; carried over as *open* from Lab 3
`reviewer.md`). Previously, `requireNoPendingPasswordChange` existed in
`server/src/app.ts` but was not wired to protected routes. **Fix (PR #57):**
Applied `requireNoPendingPasswordChange` to every protected route outside
`/api/auth/*`, returning `403 PASSWORD_CHANGE_REQUIRED` until the user
changes their initial password. Verified by `API-34` in
`server/tests/lab-04/hardening.api.test.ts` (closes Lab 3 API-04).

### Finding 2 — Merge conflict in `server/src/app.ts` dropped Dashboard routes

**Severity:** High (FR-11–FR-15). When PR #57 and PR #59 were merged into
`lab4-staging`, conflict resolution in `server/src/app.ts` dropped the
`statusTransitions.js` / `dashboards.js` imports and the
`GET /api/dashboard/requester` and `GET /api/dashboard/staff` route
registrations. **Fix (PR #63, commit `409fb89`):** Restored the missing
imports, both dashboard routes, and the safe global error handler, and
verified all 130 server tests pass.

### Finding 3 — Ticket number collision after seeding Lab 4 tickets

**Severity:** High (AC-32 / MIG-06). `generateUniqueTicketNumber` used
`count + 1`, which collided with seeded `TKT-2026-9xxxxx` tickets and
caused `500` errors on `POST /api/tickets` after deletions. **Fix (PR #63):**
Updated `server/src/services/ticketNumber.ts` to query the maximum
existing sequence `< 500000` on retries while keeping
`generateTicketNumber(prisma)` compatible with the Lab 1 unit test mock.
Verified by `MIG-06` and `E2E-11`.

### Finding 4 — WCAG 2.1 AA contrast & accessible-name violations

**Severity:** Medium (AC-33 / A11Y-01). Running `@axe-core/playwright` on
the dashboards and Ticket Detail surfaced color-contrast failures on
`.btn-outline-secondary`, amber warning/badge text, and green badge text,
as well as `label-content-name-mismatch` on `.metric-card` links carrying
a redundant `aria-label`. **Fix (PR #63):** Darkened `.btn-outline-secondary`
to `#495057`, amber text to `#7D4E00`, and green badge text to
`var(--color-primary)` (`#006B3C`) in `client/src/styles/theme.css`, and
removed redundant `aria-label` attributes from `.metric-card` links in
`StaffDashboard.tsx` and `RequesterDashboard.tsx`. Re-running `A11Y-01`
produced zero serious or critical violations.

### Finding 5 — Lab 3 authorization error contract compatibility

**Severity:** Medium (AC-30 / REG-01). Adding `code: "FORBIDDEN"` to the
generic `requireRole` middleware broke Lab 3
`server/tests/lab-03/authorization.api.test.ts` (which asserts exact
`{ error: "Forbidden" }`). **Fix (PR #57):** Aligned `authorization.ts`
with `api-spec.md` §9 so generic 401/403/404/500 omit `code`, while all
Lab 4 domain errors include `code`.

### Finding 6 — Documented Lab 1–3 test adaptation (D-06)

Per `docs/lab-04/specification.md` D-06 and `docs/lab-04/tests.md` §5,
the **only** Lab 1–3 test modified in Sprint 4 is
`server/tests/lab-03/staff-ticket-detail.api.test.ts`, which now sends
`expectedVersion` on `PATCH /api/tickets/:id/status`. No other Lab 1–3
test was modified, weakened, or skipped.

## Final Verification

Run on `feature/lab4-12-final-delivery` (including all Lab 1–4 suites):

```
server: 130/130 passing (28 files, 0 failed, 0 skipped)
client:  53/53 passing  (19 files, 0 failed, 0 skipped)
e2e (lab-04): 17 passed, 28 skipped (desktop-only functional specs on tablet/mobile), 0 failed
screenshots:  12 PNGs under artifacts/lab-04/screenshots/{staff-dashboard,requester-dashboard,actions-taken}/
```
