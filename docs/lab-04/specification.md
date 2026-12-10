# Lab 4 Sprint Engineering Specification

> Sprint 4 — TokTickIT Actions Taken, Dashboards, and Final Regression.
> Companion documents: `ui-spec.md`, `api-spec.md`, `tests.md`.
> This specification extends `docs/lab-02/` and `docs/lab-03/`; nothing in
> those contracts is removed unless §13 says so explicitly.

## 1. Sprint Goal

Complete the core TokTickIT service-desk workflow: IT Staff and
Administrators record the actual work on a Ticket as **Actions Taken**
(visible read-only to the Requester), the Ticket status workflow is
finalised and protected by a backend resolution gate and stale-update
detection, and every role gets a concise, backend-computed **Dashboard**
that links to the detailed screens — while all Lab 1–3 behavior keeps
working under the Zen Green design language.

## 2. Stakeholder Request Interpretation

The service desk can already receive Tickets and talk to Requesters, but
it cannot show *what was done*. We add a parent-child structure
(Ticket → many Actions Taken) where any IT Staff member can log work on
any accessible Ticket, even when someone else owns it. The Ticket Owner
stays the single coordinator. A Requester's "problem appears resolved"
signal stays advisory: only IT Staff/Admin can move a Ticket to
Resolved, and only after the work is documented. Dashboards answer
"where do I start?" (staff) and "what needs my attention?" (requester)
without replacing the Queue or My Tickets screens. Finally, the app is
polished and regression-tested as one coherent product.

## 3. Scope

**Included**

- `ActionTaken` model, migration, idempotent seed, APIs, UI (Ticket Detail).
- Final Ticket status-transition matrix, resolution gate, stale-update
  (optimistic concurrency) protection, status-control UI feedback.
- Requester dashboard and IT Staff/Admin dashboard (APIs, UI, drill-down).
- Dashboard navigation and role-aware home redirect.
- Hardening: server-side first-login password gate, consistent
  loading/empty/error/forbidden/conflict feedback, duplicate-submit
  protection, accessibility and responsive pass, cleanup of console
  errors / placeholders / obsolete UI, README refresh.

**Explicitly excluded** (from the handout §4.2, plus Sprint 4 decisions)

- SLA clocks, escalation, on-call scheduling, breach notifications.
- Email / SMS / LINE / push or any external notification.
- Inventory, spare parts, purchasing, service cost accounting.
- Time-sheets, billing, payroll, labor cost.
- Multi-level approvals, e-signatures.
- BI tools, custom report builders, exports.
- Multi-tenant organizations, production cloud operations.
- Per-action assignee, per-action status, deleting an action, uploading
  files *to an action* (see §13, D-01 and D-02).
- Trend deltas such as "+3 from yesterday" (no status-history data
  exists; see D-09).
- A separate audit-log table (auditability is covered by immutable
  `performedBy`, timestamps, and `version`; see D-10).

## 4. Functional Requirements

**Actions Taken**

- FR-01: IT Staff/Admin can create an Action Taken on any Ticket whose
  status is not Closed or Cancelled.
- FR-02: IT Staff/Admin can edit any existing Action Taken of an
  accessible, editable Ticket (not only their own).
- FR-03: Each Action Taken stores Action Date/Time, Action Description,
  Result, Performed by (automatic), Follow-Up Required?, Follow-up Note,
  Attachment Notes, plus system `createdAt` / `updatedAt`.
- FR-04: The Ticket Detail shows all Actions Taken of the Ticket in
  stable chronological order to IT Staff/Admin (editable) and to the
  owning Requester (read-only).
- FR-05: Creating the same action twice (double click, network retry)
  produces exactly one record.

**Ticket workflow**

- FR-06: Status changes follow the final transition matrix (§6) and are
  accepted only from IT Staff/Admin.
- FR-07: A Ticket cannot become Resolved unless the resolution gate
  (BR-15) passes; the backend enforces it regardless of the client.
- FR-08: Status, owner, and priority changes detect stale updates and
  return a conflict instead of silently overwriting.
- FR-09: The Ticket Detail status control offers only permitted
  transitions and, after a successful change, refreshes the summary
  status and version.
- FR-10: Reopening a Ticket clears the Requester's advisory
  "problem appears resolved" flag.

**Dashboards**

- FR-11: The Requester dashboard returns only metrics and Tickets owned
  by the authenticated Requester.
- FR-12: The IT Staff/Admin dashboard returns operational metrics,
  urgent Tickets, recently updated Tickets, and the current user's most
  recent Actions Taken.
- FR-13: The Admin dashboard reuses the staff dashboard and adds concise
  user-account counts.
- FR-14: Every metric card links to a pre-filtered list whose total
  equals the card value.
- FR-15: Each dashboard has defined loading, empty, forbidden, and
  safe-failure behavior.
- FR-16: The app shell shows a role-appropriate **Dashboard** entry with
  clear active-page indication; the post-login home is the Dashboard.

**Hardening**

- FR-17: While `mustChangePassword` is true, every protected API except
  `/api/auth/*` rejects with 403 (server-side, not only client redirect).
- FR-18: Validation, success, empty/no-results, forbidden, conflict,
  not-found, and API-failure feedback is consistent across all screens.
- FR-19: Forms keep the user's entered data after a recoverable failure.
- FR-20: The final application has no console errors, broken links,
  placeholder text, or unfinished controls; README is current.

## 5. Business Rules

**Actions Taken**

- BR-01: An Action Taken belongs to exactly one Ticket; `ticketId` is
  set at creation and never changes.
- BR-02: The Ticket Owner coordinates the Ticket, but an Action Taken
  may be performed by a different IT Staff/Admin user. Any IT Staff/Admin
  may act on any Ticket, including unassigned ones.
- BR-03: *Performed by* is always the authenticated user at creation.
  Any client-supplied performer is ignored; it is never editable.
- BR-04: *Action Date/Time* is required, ISO-8601, stored in UTC,
  defaults to the server time when omitted, and may not be later than
  server time + 5 minutes (clock-skew tolerance). It is editable.
- BR-05: *Action Description* and *Result* are required after trimming
  (max 2000 characters each).
- BR-06: *Follow-Up Required?* is a boolean (default false). If true,
  *Follow-up Note* is required (non-blank, max 1000). If false, the
  server stores the note as `null` regardless of what was sent.
- BR-07: *Attachment Notes* is optional text (max 500) that tells a
  reader which file or image to look for. It does not upload or link
  files.
- BR-08: Actions are never deleted. They are corrected by editing;
  every edit updates `updatedAt` and increments the action `version`.
- BR-09: Actions are listed ordered by `actionAt` ascending, then `id`
  ascending (stable ordering).
- BR-10: Actions cannot be created or edited when the Ticket is `Closed`
  or `Cancelled` (409 `TICKET_NOT_EDITABLE`). They remain readable.
- BR-11: Requesters may read all Actions Taken of their own Tickets (all
  fields) and can never create or edit them (403). A Ticket they do not
  own returns 404.
- BR-12: Create is idempotent per `(ticketId, clientRequestId)`: a
  replay with the same key returns the original record (200) instead of
  creating a duplicate (201 on first creation).
- BR-13: Creating or editing an action sets the parent Ticket's
  `updatedAt` to now (so it counts as recent activity) but does **not**
  change the Ticket `version`.

**Ticket workflow**

- BR-14: Only the transitions in §6 are allowed; anything else returns
  400 `TRANSITION_NOT_ALLOWED`. Only IT Staff/Admin may change status.
- BR-15 (resolution gate): a transition to `Resolved` requires (a) at
  least one Action Taken on the Ticket and (b) an active Ticket Owner.
  Otherwise 400 `RESOLUTION_REQUIREMENTS_NOT_MET` with the failed
  conditions listed. The gate applies to new transitions only; legacy
  Tickets already `Resolved`/`Closed` stay valid.
- BR-16: The Requester's `problemAppearsResolved` flag never changes the
  status (unchanged from Lab 3 BR-05). A transition to `Reopened` resets
  it to false.
- BR-17: `Ticket.version` starts at 1 and increments on every successful
  status, owner, or IT Priority change. A status change **must** carry
  `expectedVersion`; owner/priority changes check it when provided.
  A mismatch returns 409 `STALE_VERSION` with the current server state.
  The gate check and the write happen in one transaction.
- BR-18: Action `PATCH` must carry `expectedVersion`; mismatch returns
  409 `STALE_VERSION`.
- BR-19: Owner assignment keeps Lab 3 BR-08 (active IT Staff/Admin only;
  an inactive or non-staff assignee is rejected with 400).

**Dashboards**

- BR-20: All metrics are computed by the backend from the database; the
  client never derives counts.
- BR-21: **Active** means status ∉ {`Resolved`, `Closed`, `Cancelled`}.
- BR-22: "Recent" lists contain at most 5 Tickets, ordered by
  `updatedAt` descending, then `id` descending.
- BR-23: Date-sensitive logic uses the instant in UTC; timestamps are
  *displayed* in `Asia/Bangkok` (UTC+7). Sprint 4 metrics use no
  calendar-day boundaries and no rolling windows other than "recent
  lists", so no metric changes at midnight.
- BR-24: With no matching records, counts are `0` and lists are `[]`.
  Empty data is a 200, never an error.
- BR-25: Each count equals `pagination.totalItems` of the drill-down
  query it links to, evaluated at the same moment.
- BR-26: The Requester dashboard is scoped by the session identity;
  client-supplied user ids are ignored (Lab 3 BR-03).

### Dashboard metric definitions

| ID | Role | Label | Calculation | Empty | Drill-down |
|---|---|---|---|---|---|
| RD-01 | Requester | Active Tickets | own Tickets, Active | 0 | `/tickets?statusGroup=active` |
| RD-02 | Requester | Waiting for you | own, `Waiting for Requester` | 0 | `/tickets?currentStatus=WAITING_FOR_REQUESTER` |
| RD-03 | Requester | Resolved | own, `Resolved` | 0 | `/tickets?currentStatus=RESOLVED` |
| RD-04 | Requester | Closed | own, `Closed` | 0 | `/tickets?currentStatus=CLOSED` |
| RD-05 | Requester | Recently updated | own, any status, top 5 (BR-22) | `[]` | row → `/tickets/:id`; "View all" → `/tickets` |
| SD-01 | Staff/Admin | Unassigned | Active, `ticketOwnerId` null | 0 | `/queue?ownerId=unassigned&statusGroup=active` |
| SD-02 | Staff/Admin | My assigned | Active, owner = me | 0 | `/queue?ownerId=<me>&statusGroup=active` |
| SD-03 | Staff/Admin | By status | count per `New`, `Open`, `In Progress`, `Waiting for Requester`, `Reopened` | each 0 | `/queue?currentStatus=<S>` |
| SD-04 | Staff/Admin | By IT Priority | Active, count per High/Medium/Low | each 0 | `/queue?itPriority=<P>&statusGroup=active` |
| SD-05 | Staff/Admin | Urgent | Active, IT Priority High, `updatedAt` ascending (longest untouched first), top 5 | `[]` | row → `/queue/:id` |
| SD-06 | Staff/Admin | Recently updated | any status, top 5 (BR-22) | `[]` | row → `/queue/:id` |
| SD-07 | Staff/Admin | My recent actions | Actions Taken where `performedById` = me, `actionAt` descending, top 5 | `[]` | row → `/queue/:ticketId` |
| AD-01 | Admin only | User accounts | active users per role + inactive total | 0 | `/admin/users` |

## 6. Final Ticket Status Transition Matrix

Unchanged from Lab 3 in the allowed set; Sprint 4 adds roles, the
resolution gate, and side effects.

| From ↓ / To → | New | Open | In Progress | Waiting for Requester | Resolved | Closed | Reopened | Cancelled |
|---|---|---|---|---|---|---|---|---|
| New | — | ✅ | ✅ | — | — | — | — | ✅ |
| Open | — | — | ✅ | ✅ | — | — | — | ✅ |
| In Progress | — | ✅ | — | ✅ | ✅ gate | — | — | ✅ |
| Waiting for Requester | — | ✅ | ✅ | — | ✅ gate | — | — | ✅ |
| Resolved | — | — | — | — | — | ✅ | ✅ | — |
| Closed | — | — | — | — | — | — | ✅ | — |
| Reopened | — | ✅ | ✅ | ✅ | — | — | — | ✅ |
| Cancelled | — | — | — | — | — | — | ✅ | — |

- **Roles:** IT Staff and Admin only. Requesters never change status.
- **No transition back to New** (New is the creation state only).
- **Gate (BR-15):** every ✅ gate cell requires ≥ 1 Action Taken and an
  active owner.
- **Side effects:** any success bumps `version` and `updatedAt`;
  `→ Reopened` also sets `problemAppearsResolved = false`.
- **Action editability:** Actions Taken can be created/edited in every
  status except `Closed` and `Cancelled` (BR-10).
- **Reopen path:** `Closed → Reopened` and `Cancelled → Reopened` are
  allowed so mistakes can be corrected; actions become editable again.

## 7. Authorization Matrix

| Operation | Requester | IT Staff | Admin |
|---|---|---|---|
| Read Actions Taken (own Tickets) | ✅ read-only | ✅ any Ticket | ✅ any Ticket |
| Create / edit Action Taken | ❌ 403 | ✅ | ✅ |
| Change Ticket status | ❌ 403 | ✅ | ✅ |
| Change owner / IT Priority | ❌ 403 | ✅ | ✅ |
| Requester dashboard | ✅ own data | ❌ 403 | ❌ 403 |
| Staff dashboard | ❌ 403 | ✅ | ✅ (+ AD-01) |
| All Lab 2 / Lab 3 operations | unchanged (see Lab 3 §7) | unchanged | unchanged |

Every write is enforced in the backend with `requireAuth` +
`requireRole`; unowned Ticket ids return 404 to Requesters (no
disclosure). Hiding controls in the UI is not authorization.

## 8. UI Specification Summary

Full detail in `ui-spec.md`. All screens reuse the Zen Green tokens,
badges, cards, tables, and form conventions from Labs 2–3.

- **Navigation:** Requester — Dashboard, My Tickets, Create Ticket.
  IT Staff — Dashboard, My Queue. Admin — Dashboard, My Queue, Users.
  The active entry is highlighted and has `aria-current="page"`. Home (`/`)
  redirects to `/dashboard`.
- **Staff/Admin Dashboard (`/dashboard`):** welcome line + Refresh;
  metric cards SD-01…SD-04 (each a link); lists Urgent, Recently updated,
  My recent actions; Quick Actions (Open Queue, Unassigned, My Assigned).
  Admin additionally sees one compact User accounts card.
- **Requester Dashboard (`/dashboard`):** cards RD-01…RD-04, a
  "Recently updated" list, Quick Actions (Create Ticket, View My Tickets).
- **Actions Taken (Staff Ticket Detail):** a new section with a table on
  desktop / stacked cards on mobile; an "Add action" button opens an
  inline create form (no modal); each row has an Edit control that
  switches the row to an inline edit form; Follow-up Note appears and
  becomes required when Follow-Up Required is checked; non-editable
  statuses show the list with a "Ticket is closed" notice and no
  controls.
- **Requester Ticket Detail:** read-only Actions Taken list (all
  fields) with the notice that this information is visible to them.
- **Status control:** shows only permitted transitions; a disabled
  Resolved option explains the gate; success refreshes the summary;
  conflict shows a "Ticket changed — Reload" banner.
- **States:** every dashboard and the Actions section define loading,
  empty, forbidden, and safe-failure feedback; no horizontal page scroll
  at 360 px; non-color status cues (text labels in badges).

## 9. Data Changes

Prisma migration `add_actions_taken_and_ticket_version`, additive only.

**New model `ActionTaken`**

| Field | Type | Notes |
|---|---|---|
| id | Int, PK, autoincrement | |
| ticketId | Int, FK → Ticket | required, immutable (BR-01) |
| performedById | Int, FK → User | required, immutable (BR-03) |
| actionAt | DateTime | required (BR-04) |
| description | String | required (BR-05) |
| result | String | required (BR-05) |
| followUpRequired | Boolean | default false |
| followUpNote | String? | required when followUpRequired (BR-06) |
| attachmentNotes | String? | BR-07 |
| clientRequestId | String? | idempotency key, ≤ 64 chars (BR-12) |
| version | Int | default 1, +1 per edit (BR-08/18) |
| createdAt | DateTime | default now |
| updatedAt | DateTime | `@updatedAt` |

Constraints/indexes: `@@unique([ticketId, clientRequestId])`,
`@@index([ticketId, actionAt])`, `@@index([performedById, actionAt])`.

**Ticket (extended):** add `version Int @default(1)`; add indexes
`@@index([currentStatus])`, `@@index([ticketOwnerId, currentStatus])`,
`@@index([requesterId, currentStatus])` for dashboard counts;
add relation `actions ActionTaken[]`. **User (extended):** add relation
`performedActions ActionTaken[]`.

**Design decisions justified**

- **DB-1 — Optimistic concurrency with an integer `version`** (rather
  than comparing `updatedAt`). `updatedAt` is also touched by non-workflow
  events (BR-13: actions refresh it), so it would raise false conflicts
  and has millisecond-precision serialization pitfalls. A dedicated counter
  changes only on workflow mutations and is compared in a single
  `UPDATE … WHERE id = ? AND version = ?`.
- **DB-2 — Nullable `clientRequestId` with a composite unique key**
  instead of server-side time-window de-duplication. It is exact (no
  false positives for two legitimately similar actions), works across
  retries after a network failure, and lets the idempotent seed reuse
  fixed keys. Nullable so legacy/seed/manual inserts without a key stay
  valid.
- **DB-3 — Composite indexes on `(status)`, `(owner, status)`,
  `(requester, status)`** match exactly the dashboard `COUNT` filters
  (SD-01…SD-04, RD-01…RD-04), keeping the performance-smoke target
  (dashboard < 500 ms on the seeded dataset) realistic.
- **DB-4 — `performedById` is a separate immutable FK**, not "last
  editor", so authorship of the work is never lost when another staff
  member corrects the record (BR-02/BR-08).

### Migration, backfill, and recovery

- **Preservation:** only `CREATE TABLE`, `ADD COLUMN … DEFAULT 1`, and
  `CREATE INDEX`. All Users, Tickets, Attachments, Public Comments, and
  Internal Notes stay untouched.
- **Backfill:** none required. Existing Tickets get `version = 1`. Legacy
  Tickets have an empty `actions` list (API returns `[]`, UI shows the
  empty state). Dashboards count legacy Tickets by their current status
  like any other; legacy `Resolved`/`Closed` Tickets are not re-gated
  (BR-15).
- **Rollback / recovery:** the migration folder includes `rollback.sql`
  (`DROP TABLE "ActionTaken"; ALTER TABLE "Ticket" DROP COLUMN "version";`
  and drop of the new indexes), documented in the README together with a
  pre-migration `pg_dump`. A migration test (see `tests.md`) compares row
  counts of all pre-existing tables before/after and verifies the
  rollback script on a scratch database.

### Seed (idempotent, safe to re-run)

- Upsert by natural keys: Tickets by `ticketNumber`, Actions by
  `(ticketId, clientRequestId)` with fixed keys (`seed-<ticket>-<n>`).
  Existing Lab 3 user upserts are kept.
- Seeded ticket numbers use the `TKT-2026-9xxxxx` range so they can never
  collide with the `count + 1` generator while real tickets are created.
- Dataset (≥ 16 Tickets): at least one Ticket per status (all 8); all
  three requested/IT priorities; assigned to several staff and
  unassigned; Tickets owned by two different Requesters; Tickets with
  **0**, **1**, and **≥ 3** Actions Taken (several performers, one with a
  follow-up and one with attachment notes).
- Zero-metric demos: one seeded Requester with no Tickets, and one
  IT Staff with no owned Tickets, so every empty state is reachable.
- Resolution-gate demos: an `In Progress` Ticket with no actions, and one
  with actions but no owner.

## 10. API Contract

Authoritative shapes are in `api-spec.md`. Summary of Sprint 4 changes:

| Method & path | Who | Purpose |
|---|---|---|
| `GET /api/tickets/:id/actions` | owner Requester, Staff, Admin | list actions (BR-09) |
| `POST /api/staff/tickets/:id/actions` | Staff, Admin | create (201 / 200 replay) |
| `PATCH /api/staff/tickets/:id/actions/:actionId` | Staff, Admin | edit, needs `expectedVersion` |
| `GET /api/dashboard/requester` | Requester | RD-01…RD-05 |
| `GET /api/dashboard/staff` | Staff, Admin | SD-01…SD-07 (+AD-01 for Admin) |
| `PATCH /api/staff/tickets/:id/status` | Staff, Admin | now requires `expectedVersion`, runs the gate |
| `PATCH /api/staff/tickets/:id/owner` · `/priority` | Staff, Admin | optional `expectedVersion`; bump `version` |
| `GET /api/tickets`, `GET /api/staff/tickets` | — | new `statusGroup=active`; `itPriority` filter actually applied |

Detail responses (`GET /api/tickets/:id`, `GET /api/staff/tickets/:id`)
gain `version` (staff only) and `actions[]`.
Error codes: `400 VALIDATION_FAILED | TRANSITION_NOT_ALLOWED |
RESOLUTION_REQUIREMENTS_NOT_MET`, `401`, `403`, `404`,
`409 STALE_VERSION | TICKET_NOT_EDITABLE`, `500` (generic, no internals).

## 11. Acceptance Criteria

**Actions Taken**

- AC-01: Given a permitted IT Staff user and valid data, when an Action
  Taken is created, then it is saved under the correct Ticket with the
  authenticated user as *Performed by* (and the Ticket's owner unchanged).
- AC-02: Given a client-supplied `performedById`, when an action is
  created, then it is ignored.
- AC-03: Given `followUpRequired = true` and a blank note, when saving,
  then 400 with a field error on `followUpNote`; given `false`, any sent
  note is stored as null.
- AC-04: Given missing/blank description or result, or `actionAt` more
  than 5 minutes in the future, then 400 with field errors.
- AC-05: Given Ticket Owner A and IT Staff B, when B creates an action
  on A's Ticket, then it succeeds and shows B as performer.
- AC-06: Given an existing action, when another IT Staff edits it with
  the current `expectedVersion`, then it is updated, `performedBy` is
  unchanged, and `version` increments.
- AC-07: Given a stale `expectedVersion` on an action edit, then 409
  `STALE_VERSION` and the record is not modified.
- AC-08: Given a Requester, when POST/PATCH on Actions Taken, then 403.
- AC-09: Given a Requester, when listing actions of their own Ticket,
  then all actions with all fields are returned; of another's Ticket,
  then 404.
- AC-10: Given a `Closed` or `Cancelled` Ticket, when creating/editing
  an action, then 409 `TICKET_NOT_EDITABLE`; reading still works.
- AC-11: Given the same `clientRequestId` sent twice (retry or double
  click), then exactly one action exists and the second call returns the
  original.
- AC-12: Given a Ticket with multiple actions, then the list is ordered
  by `actionAt` ascending, then `id`, on every call.
- AC-13: Given a Ticket with no actions (legacy Ticket), then the list
  is `[]` and the UI shows the empty state.

**Workflow**

- AC-14: Given every (from, to) pair, then only the ✅ cells of §6 are
  accepted for IT Staff/Admin; all others return 400
  `TRANSITION_NOT_ALLOWED`.
- AC-15: Given a Requester calling the status endpoint directly, then
  403 and status unchanged.
- AC-16: Given an `In Progress` Ticket with no actions, when moving to
  `Resolved`, then 400 `RESOLUTION_REQUIREMENTS_NOT_MET`; given actions
  but no owner, then also rejected; given both, then accepted.
- AC-17: Given `problemAppearsResolved = true`, then the status does not
  change; when the Ticket is reopened, then the flag becomes false.
- AC-18: Given two users load the same Ticket and the first changes the
  status, when the second submits with the old `expectedVersion`, then
  409 `STALE_VERSION` with the current state, and nothing is overwritten.
- AC-19: Given a status change without `expectedVersion`, then 400.
- AC-20: Given an inactive or non-staff owner id, then 400 (unchanged
  Lab 3 behavior).
- AC-21: Given the Ticket Detail UI, then only permitted transitions are
  selectable, a success refreshes the summary status/version, and a 409
  shows the conflict banner.

**Dashboards**

- AC-22: Given a Requester, when requesting the dashboard, then only
  that Requester's Tickets are counted/listed, regardless of any
  client-supplied id.
- AC-23: Given a Staff/Admin user, then SD-01…SD-07 equal the values
  obtained by independent database queries on the seeded data.
- AC-24: Given a Requester token on the staff dashboard (or the reverse),
  then 403.
- AC-25: Given a user with no matching data, then counts are 0, lists are
  empty, status 200, and the UI shows the empty state.
- AC-26: Given any dashboard card, when followed, then the target list's
  `totalItems` equals the card value (BR-25), including
  `statusGroup=active` and `itPriority` filters.
- AC-27: Given an Admin, then the dashboard includes AD-01; given
  IT Staff, then it does not.
- AC-28: Given loading, empty, forbidden, and API failure, then the
  dashboard shows the matching feedback without crashing and with a
  retry action.

**Regression and hardening**

- AC-29: Given `mustChangePassword = true`, when calling any protected
  API except `/api/auth/*`, then 403.
- AC-30: Given the full Lab 1–3 suites, then they pass unchanged except
  for the documented `expectedVersion` adaptation (D-06).
- AC-31: Given the migration is applied to a Lab 3 database, then all
  pre-existing rows remain and the rollback script restores the Lab 3
  schema.
- AC-32: Given the seed is run twice, then row counts are identical.
- AC-33: Given 360 px, 768 px, and 1280 px viewports, then no horizontal
  page scroll, clipping, or overlap on dashboards, Actions Taken, and
  status controls; keyboard focus is visible and status is never
  conveyed by color alone.
- AC-34: Given the complete user journey (create → triage → action →
  resolve → close, and cancel/reopen), then the E2E suite passes on
  `main`.
- AC-35: Given each role, when the app shell renders, then it shows the
  Dashboard entry plus only that role's permitted entries, marks the
  active page (`aria-current="page"`), and `/` redirects to `/dashboard`.

Every AC maps to at least one planned test in `tests.md`.

## 12. Definition of Done (Product Completion)

- [x] FR-01–FR-20 implemented; BR-01–BR-26 enforced server-side.
- [x] Every AC-01–AC-35 has a passing, traceable automated test; no test
      skipped or disabled; all green on final `main`.
- [x] Migration committed, data-preserving, with tested rollback script;
      seed idempotent and demonstrates zero and non-zero metrics.
- [x] Authorization (§7) and status (§6) matrices tested directly at the
      API level, including client-bypass attempts.
- [x] Dashboard values verified against independent DB queries.
- [x] API matches `api-spec.md`; UI matches `ui-spec.md`.
- [x] Labs 1–3 regression passes (unit, API, UI, E2E).
- [x] Accessibility and visual checklist completed with desktop, tablet,
      and mobile screenshots in `artifacts/lab-04/screenshots/`.
- [x] No console errors, broken links, placeholder text, or obsolete UI.
- [x] README current (setup, migration, rollback, seed, tests, demo
      accounts); `.gitignore` covers `.env`, `uploads/`, logs.
- [x] All Sprint 4 Issues in Done; PRs reviewed and recorded in
      `reviewer.md`; `ai-use.md` complete; `lab4-staging` merged to
      `main`.

## 13. Assumptions and Decisions

- **D-01 — Handout vocabulary vs. data model.** The grading rubric
  (Part 6) mentions "assign", "complete", "cancel", "status transition",
  and "inactive-assignee rejection", and AC-01 of the handout mentions an
  "approved assignee". The Action Taken field list contains no assignee
  or status. We interpret these as **Ticket-level** behaviors: *assign* =
  Ticket Owner assignment (inactive assignee rejected, BR-19);
  *status transition / complete / cancel* = Ticket transitions to
  `Resolved` / `Closed` / `Cancelled`. The Action itself only has the
  fields listed in §9. To be confirmed with the instructors; the demo
  for Part 6 is organised around that reading.
- **D-02 — Attachment Notes** is descriptive text only; no new upload
  path. Existing Ticket Attachments (Lab 2) remain the only files.
- **D-03 — Result is required** on create: an action records work that
  happened; planned work is expressed through the Follow-Up fields.
- **D-04 — Actions are visible in full to the Requester**, as the
  handout states. Private remarks belong in Internal Notes; the UI
  reminds staff that Actions are visible to the Requester.
- **D-05 — No automatic status changes.** Creating an action never
  changes the Ticket status; staff move it explicitly.
- **D-06 — `expectedVersion` is mandatory for status changes** and for
  action edits, optional-but-enforced-when-present for owner and
  priority (to keep Lab 3 callers working). The Lab 3 status tests are
  adapted to send the version; this is the only intentional change to
  Lab 3 tests.
- **D-07 — Conflict vs. invalid transition:** a *stale* request is
  409; an *invalid* transition or failed gate on current data is 400.
- **D-08 — "Active" excludes Resolved**, because from the Requester's
  view a Resolved Ticket awaits closure rather than work.
- **D-09 — No "change since yesterday" figures** shown in the handout's
  mockup, because the system stores no status history and history
  storage is out of scope.
- **D-10 — Auditability** = immutable performer, `createdAt`/`updatedAt`,
  and versions; no separate audit table.
- **D-11 — Existing defects fixed in this sprint:** the staff queue
  ignores the `itPriority` filter (needed for SD-04 drill-down), and
  `requireNoPendingPasswordChange` exists but is not applied (Lab 3
  test API-04 was only partial; FR-17).
- **D-12 — Navigation label** "My Queue" is kept for the shared Queue to
  avoid regressing Lab 3 tests; the new entry is "Dashboard".
- **D-13 — Time zone:** storage in UTC, display in `Asia/Bangkok`.
- **D-14 — Effective IT Priority.** Legacy Tickets may have a null
  `itPriority`; metrics SD-04/SD-05 and the `itPriority` list filter use
  `itPriority ?? requestedPriority` so counts and drill-down totals agree.
- **D-15 — Reopened card.** The staff dashboard always shows a
  *Reopened* status card (even at 0) next to New, Open, In Progress,
  Waiting for Requester, and My Assigned.
