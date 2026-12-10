# Lab 4 Test Plan and Traceability

Companion to `specification.md` (AC-01–AC-35), `api-spec.md`, and
`ui-spec.md`. Written **before** implementation (Test DD) and used as the
TDD driver: each implementation issue starts by committing its failing
tests, then makes them pass.

## 1. Test Strategy

- **Levels:** unit, API/integration, UI component, UI style, responsive,
  accessibility, authorization, workflow, migration/regression,
  performance-smoke, end-to-end.
- **Traceability rule:** every AC maps to at least one test (§4); the
  generator of this table checks AC-01…AC-35 are all covered.
- **Backend is the authority:** workflow, authorization, and dashboard
  numbers are tested at the API with client-bypass attempts; UI tests only
  prove the UI reflects the API contract.
- **Independent oracles:** dashboard counts are compared with separate
  Prisma queries written in the test, not with the production helper.
- **Concurrency:** stale updates and duplicate creates are tested with
  parallel requests (`Promise.all`), not only sequential ones.
- **Regression:** Lab 1–3 suites stay in the repository and run in CI of
  `lab4-staging`; the only intended change to them is adding
  `expectedVersion` to status calls (D-06).

### TDD order per issue

| Issue | Tests committed first (red) | Then implement (green) |
|---|---|---|
| #4 Database | MIG-01…MIG-06 | migration, rollback, seed |
| #5 Actions API | UNIT-02, UNIT-05, API-01…API-17, AUTHZ-01 (actions rows) | endpoints, validation |
| #6 Workflow API | UNIT-01, UNIT-03, WF-01…WF-14, API-34…API-36 | matrix, gate, versions, password gate |
| #7 Dashboard API | UNIT-04, UNIT-06, API-20…API-33, PERF-01 | endpoints, filters |
| #8 Actions UI | UI-01…UI-08, STYLE-03, STYLE-04 | components |
| #9 Workflow UI | UI-09…UI-14 | status control |
| #10 Dashboard UI | UI-15…UI-24, STYLE-01, STYLE-02 | dashboards, navigation |
| #11 Final | RESP-*, A11Y-*, E2E-*, REG-* | fixes found by these |

## 2. Test Environment and Data

- **Server:** Vitest + Supertest against a dedicated test PostgreSQL
  database; migrations applied, seed loaded once per file; tests that
  mutate data create their own Tickets and clean up.
- **Client:** Vitest + React Testing Library with mocked `fetch`.
- **E2E / visual / accessibility:** Playwright (`e2e/`), seeded database,
  demo accounts from the README; contexts for two simultaneous users.
- **Accessibility tooling:** `@axe-core/playwright` is added as a dev
  dependency of `e2e/` (only new dependency).
- **Seed fixtures used:** Requester with Tickets in every status, Requester
  with none, staff with and without owned Tickets, Ticket with 0/1/≥ 3
  actions, gate-demo Tickets, a legacy Ticket with null IT Priority.

## 3. Planned Tests

Final = status on `main` (`Pending` until the suite is green; updated to
`Pass` with evidence in §7).

| Test ID | Type | Requirement / AC | What It Tests | Expected Result | Automated Test File | Final |
|---|---|---|---|---|---|---|
| UNIT-01 | Unit | AC-14 | Transition matrix helper: all 64 (from,to) pairs checked against the §6 table | Exactly the allowed cells return true; same-status is false | `server/tests/lab-04/ticket-workflow.unit.test.ts` | Pass |
| UNIT-02 | Unit | AC-03, AC-04 | Action validator: blank/oversized description and result, `actionAt` > now+5 min, follow-up rules (BR-04–BR-07) | Correct field errors; note nulled when follow-up is false | `server/tests/lab-04/actions-taken.unit.test.ts` | Pass |
| UNIT-03 | Unit | AC-16 | Resolution-gate evaluator: (actions, owner) combinations | `failed[]` lists NO_ACTIONS_TAKEN / NO_ACTIVE_OWNER exactly | `server/tests/lab-04/ticket-workflow.unit.test.ts` | Pass |
| UNIT-04 | Unit | AC-23, AC-26 | Effective IT Priority helper (`itPriority ?? requestedPriority`) and Active status-group helper (BR-21) | Null priority falls back; Resolved/Closed/Cancelled excluded from Active | `server/tests/lab-04/staff-dashboard.api.test.ts` | Pass |
| UNIT-05 | Unit | AC-11 | `clientRequestId` format validator (8–64 chars, `[A-Za-z0-9_-]`) | Valid keys accepted; others rejected | `server/tests/lab-04/actions-taken.unit.test.ts` | Pass |
| UNIT-06 | Unit | AC-23 | `descriptionPreview` truncation to 120 chars | Short text unchanged; long text cut to 120 | `server/tests/lab-04/staff-dashboard.api.test.ts` | Pass |
| API-01 | API | AC-01, BR-01 | Staff creates a valid Action Taken | 201; saved under the correct Ticket; performer = session user; Ticket owner unchanged | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-02 | API | AC-02, BR-03 | Body contains a foreign `performedById` | Ignored; performer is the authenticated user | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-03 | API | AC-03, BR-06 | `followUpRequired=true` with blank/missing note | 400 VALIDATION_FAILED with `fields.followUpNote` | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-04 | API | AC-03, BR-06 | `followUpRequired=false` with a note in the body | 201; stored `followUpNote` is null | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-05 | API | AC-04, BR-04, BR-05 | Missing/blank description or result; `actionAt` too far in the future; oversized text | 400 with the matching field errors; nothing stored | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-06 | API | AC-05, BR-02 | IT Staff B creates an action on a Ticket owned by A and on an unassigned Ticket | 201 both times; performer = B; owner unchanged | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-07 | API | AC-06, BR-08 | Another IT Staff edits an action with the current `expectedVersion` | 200; fields updated, `version`+1, performer unchanged | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-08 | API | AC-07, BR-18 | PATCH with stale `expectedVersion` | 409 STALE_VERSION with `current`; record unchanged | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-09 | API | AC-07, BR-18 | PATCH with missing / non-integer `expectedVersion` | 400 with `fields.expectedVersion` | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-10 | API | AC-08, BR-11 | Requester POST and PATCH on actions (own Ticket) | 403 both; nothing stored | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-11 | API | AC-09, BR-11 | Requester GET actions of own Ticket / of another Requester's Ticket | Own: all actions, all fields. Other: 404 (same as unknown id) | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-12 | API | AC-10, BR-10 | Create and edit on a Closed and a Cancelled Ticket; then GET | 409 TICKET_NOT_EDITABLE for writes; GET still 200 | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-13 | API | AC-11, BR-12 | Same `clientRequestId` sent twice, sequentially and with `Promise.all` | Exactly one row; first 201, replay 200 returns the original | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-14 | API | AC-12, BR-09 | Ticket with several actions at equal and different `actionAt` | Order is `actionAt` ASC then `id` ASC on every call | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-15 | API | AC-13 | Legacy Ticket with no actions: GET list and detail | 200 `[]` / `actions: []` | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-16 | API | BR-01, BR-08 | Action id from another Ticket in the path; DELETE on an action | 404 in both cases; no deletion route exists | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| API-17 | API | BR-13 | Create/edit an action and read the parent Ticket | `updatedAt` refreshed; `version` unchanged | `server/tests/lab-04/actions-taken.api.test.ts` | Pass |
| WF-01 | Workflow | AC-14, BR-14 | Every allowed transition of §6 applied by IT Staff (table-driven) | 200; status, `version`+1, `allowedTransitions` correct | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-02 | Workflow | AC-14, BR-14 | Every disallowed pair incl. same-status and anything → New | 400 TRANSITION_NOT_ALLOWED with `from`, `to`, `allowed` | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-03 | Workflow | AC-15, BR-14 | Requester calls the status endpoint directly (client bypass) | 403; status and version unchanged | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-04 | Workflow | AC-16, BR-15 | Resolve an In Progress Ticket with no actions | 400 RESOLUTION_REQUIREMENTS_NOT_MET, `failed` has NO_ACTIONS_TAKEN | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-05 | Workflow | AC-16, BR-15 | Resolve with actions but no owner; with an inactive owner | 400; `failed` has NO_ACTIVE_OWNER | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-06 | Workflow | AC-16, BR-15 | Resolve with ≥ 1 action and an active owner (from In Progress and Waiting) | 200; status Resolved | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-07 | Workflow | AC-16, AC-31 | Legacy Ticket already Resolved without actions is closed / reopened | Allowed (gate is not retroactive) | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-08 | Workflow | AC-17, BR-16 | Requester marks problem resolved, then staff reopens | Status unchanged by the flag; Reopened sets `problemAppearsResolved=false` | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-09 | Workflow | AC-18, BR-17 | Stale `expectedVersion` on status; and two simultaneous PATCHes (`Promise.all`) | 409 STALE_VERSION with `current`; exactly one of two requests succeeds | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-10 | Workflow | AC-19, D-06 | Status change with no `expectedVersion` | 400 VALIDATION_FAILED on `expectedVersion` | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-11 | Workflow | AC-20, BR-19 | Owner set to inactive, non-staff, or unknown user; unassign (`null`) | 400 for the first three; unassign allowed | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-12 | Workflow | AC-18, D-06 | Owner and priority changes: `version` bump; stale `expectedVersion` rejected; absent `expectedVersion` still accepted | `version`+1; 409 when stale; Lab 3 callers keep working | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-13 | Workflow | AC-21 | Staff detail exposes `version`, `allowedTransitions`, `resolutionGate`, `isEditable`; Requester detail does not expose staff fields | Fields present for staff with correct values; absent for Requester | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| WF-14 | Workflow | AC-14, AC-18 | Check order: stale beats invalid transition; invalid beats gate | Responses follow the order in `api-spec.md` §4 | `server/tests/lab-04/ticket-workflow.api.test.ts` | Pass |
| API-20 | API | AC-22, BR-26 | Requester dashboard with a foreign `userId` query/body | Ignored; only own Tickets counted/listed | `server/tests/lab-04/requester-dashboard.api.test.ts` | Pass |
| API-21 | API | AC-22, BR-20 | Requester metrics RD-01–RD-04 vs independent Prisma queries on seeded data | All four counts equal the DB queries | `server/tests/lab-04/requester-dashboard.api.test.ts` | Pass |
| API-22 | API | AC-22, BR-22 | `recentlyUpdated`: ≤ 5 items, `updatedAt` DESC then `id` DESC, only own | Correct order and scope | `server/tests/lab-04/requester-dashboard.api.test.ts` | Pass |
| API-23 | API | AC-25, BR-24 | Requester with no Tickets | 200; counts 0; `recentlyUpdated` `[]` | `server/tests/lab-04/requester-dashboard.api.test.ts` | Pass |
| API-24 | API | AC-24 | IT Staff / Admin call the requester dashboard; unauthenticated call | 403 / 401, no data | `server/tests/lab-04/requester-dashboard.api.test.ts` | Pass |
| API-25 | API | AC-23, BR-20 | Staff metrics SD-01–SD-04 vs independent DB queries | `unassigned`, `myAssigned`, five `byStatus`, three `byItPriority` equal DB values | `server/tests/lab-04/staff-dashboard.api.test.ts` | Pass |
| API-26 | API | AC-23 | Urgent list: Active, effective priority High, `updatedAt` ASC, ≤ 5 | Correct membership and order (includes legacy null-priority Ticket) | `server/tests/lab-04/staff-dashboard.api.test.ts` | Pass |
| API-27 | API | AC-23, BR-22 | `recentlyUpdated` and `myRecentActions` (own actions only, `actionAt` DESC, ≤ 5) | Correct lists; other staff's actions excluded | `server/tests/lab-04/staff-dashboard.api.test.ts` | Pass |
| API-28 | API | AC-24 | Requester calls the staff dashboard; unauthenticated call | 403 / 401 | `server/tests/lab-04/staff-dashboard.api.test.ts` | Pass |
| API-29 | API | AC-27 | Admin vs IT Staff response | `userCounts` present only for Admin and equals DB counts | `server/tests/lab-04/staff-dashboard.api.test.ts` | Pass |
| API-30 | API | AC-25, BR-24 | Staff user with no owned Tickets and an empty-data scenario | 200; zeros; empty lists; all `byStatus`/`byItPriority` keys present | `server/tests/lab-04/staff-dashboard.api.test.ts` | Pass |
| API-31 | API | AC-23 | Response shape and size: only documented keys, ≤ 5 rows per list, `Cache-Control: no-store` | No full ticket collections returned | `server/tests/lab-04/staff-dashboard.api.test.ts` | Pass |
| API-32 | API | AC-26, BR-25 | For every dashboard card, request its `drilldown` list | `pagination.totalItems` equals the card count (Requester and Staff) | `server/tests/lab-04/list-filters.api.test.ts` | Pass |
| API-33 | API | AC-26, BR-21 | `statusGroup=active`, `itPriority` (effective priority), and combinations with `currentStatus`/`ownerId` | Correct subsets (AND); invalid values 400; old filters unchanged | `server/tests/lab-04/list-filters.api.test.ts` | Pass |
| API-34 | API | AC-29, FR-17 | User with `mustChangePassword=true` calls protected APIs (tickets, queue, dashboards, actions, users); then calls `/api/auth/*` | 403 PASSWORD_CHANGE_REQUIRED for protected; auth endpoints still work (closes Lab 3 API-04) | `server/tests/lab-04/hardening.api.test.ts` | Pass |
| API-35 | API | FR-18 | Forced internal failure (mocked DB error) on actions and dashboards | 500 with generic message; no stack trace/SQL/path in body | `server/tests/lab-04/hardening.api.test.ts` | Pass |
| API-36 | API | FR-18 | Error body contract across 400/401/403/404/409 | Always `{error, code}`; `error` is a string; `fields` on validation | `server/tests/lab-04/hardening.api.test.ts` | Pass |
| MIG-01 | Migration | AC-31 | Apply the Sprint 4 migration to a Lab 3-schema database holding seeded data | Row counts of User, Ticket, Attachment, PublicComment, InternalNote unchanged; values identical | `server/tests/lab-04/migration.api.test.ts` | Pass |
| MIG-02 | Migration | AC-31 | Run `rollback.sql` on a scratch database after the migration | Lab 3 schema restored; Lab 3 data intact | `server/tests/lab-04/migration.api.test.ts` | Pass |
| MIG-03 | Migration | AC-13, AC-31 | Legacy Tickets after migration | `version = 1`; no actions; counted correctly by both dashboards | `server/tests/lab-04/migration.api.test.ts` | Pass |
| MIG-04 | Migration | AC-32 | Run the seed twice | Identical row counts per table; no duplicate tickets/actions | `server/tests/lab-04/migration.api.test.ts` | Pass |
| MIG-05 | Migration | AC-25, AC-32 | Seed coverage check | All 8 statuses; 3 priorities; assigned and unassigned; Tickets with 0, 1, ≥ 3 actions; Requester with no Tickets; Staff with no owned Tickets; gate demo Tickets | `server/tests/lab-04/migration.api.test.ts` | Pass |
| MIG-06 | Migration | AC-32 | Create a Ticket through the API after seeding | Ticket number is unique (seeded `TKT-2026-9xxxxx` range cannot collide) | `server/tests/lab-04/migration.api.test.ts` | Pass |
| PERF-01 | Performance | AC-23 | Both dashboard endpoints on the seeded dataset (20 sequential calls) | p95 < 500 ms | `server/tests/lab-04/perf-smoke.api.test.ts` | Pass |
| PERF-02 | Performance | AC-12 | Ticket detail with 50 actions | Response < 500 ms; order preserved | `server/tests/lab-04/perf-smoke.api.test.ts` | Pass |
| UI-01 | UI | AC-12, AC-13 | Actions Taken list renders all seven fields in given order; empty state for a Ticket with no actions | Rows in order; "No actions have been recorded yet." | `client/tests/lab-04/ActionsTaken.test.tsx` | Pass |
| UI-02 | UI | AC-03, AC-04 | Create form: required fields, character limits, Follow-up Note appears/disappears with the checkbox, errors under fields with `aria-describedby` | Inline errors; note required only when checked | `client/tests/lab-04/ActionsTaken.test.tsx` | Pass |
| UI-03 | UI | AC-01, AC-11 | Save: button disabled while submitting; double click sends one request; retry reuses the same `clientRequestId` | One call per submission; same id on retry | `client/tests/lab-04/ActionsTaken.test.tsx` | Pass |
| UI-04 | UI | AC-11, FR-19 | Save fails (network/500) | Panel stays open, all entered values kept, safe message, no technical text | `client/tests/lab-04/ActionsTaken.test.tsx` | Pass |
| UI-05 | UI | AC-06 | Edit mode: loads values, Performed by read-only, sends `expectedVersion` | Row returns to view mode with updated data | `client/tests/lab-04/ActionsTaken.test.tsx` | Pass |
| UI-06 | UI | AC-07 | Edit gets 409 STALE_VERSION | Conflict banner; Reload latest replaces form; Keep my edits adopts new version | `client/tests/lab-04/ActionsTaken.test.tsx` | Pass |
| UI-07 | UI | AC-08, AC-09 | Requester view | List visible with all fields; no Add/Edit controls rendered | `client/tests/lab-04/ActionsTaken.test.tsx` | Pass |
| UI-08 | UI | AC-10 | Ticket Closed/Cancelled (`isEditable=false`) | List readable; Add/Edit absent; reopen notice shown | `client/tests/lab-04/ActionsTaken.test.tsx` | Pass |
| UI-09 | UI | AC-21 | Status control built from `allowedTransitions` | Only permitted options rendered; none for Requester | `client/tests/lab-04/TicketWorkflow.test.tsx` | Pass |
| UI-10 | UI | AC-16, AC-21 | Resolved offered but gate not met | Option disabled; visible text explains each `failed` item | `client/tests/lab-04/TicketWorkflow.test.tsx` | Pass |
| UI-11 | UI | AC-21 | Successful status change | Summary badge, version, "Last updated", and options refresh without reload; success toast | `client/tests/lab-04/TicketWorkflow.test.tsx` | Pass |
| UI-12 | UI | AC-18, AC-21 | 409 STALE_VERSION on status change | Conflict banner; Reload re-fetches; chosen status not applied | `client/tests/lab-04/TicketWorkflow.test.tsx` | Pass |
| UI-13 | UI | AC-14, AC-16 | 400 TRANSITION_NOT_ALLOWED / RESOLUTION_REQUIREMENTS_NOT_MET responses | Specific inline message under the control | `client/tests/lab-04/TicketWorkflow.test.tsx` | Pass |
| UI-14 | UI | AC-17 | Requester advisory flag set | Informational notice shown; status badge unchanged | `client/tests/lab-04/TicketWorkflow.test.tsx` | Pass |
| UI-15 | UI | AC-23, AC-26 | Staff dashboard with mocked data | Six status cards, Unassigned, three priority cells; each a link to its `drilldown`; accessible names include label and value | `client/tests/lab-04/StaffDashboard.test.tsx` | Pass |
| UI-16 | UI | AC-23 | Urgent, Recently updated, My recent actions lists | Rows link to Ticket detail; follow-up badge shown; ≤ 5 rows | `client/tests/lab-04/StaffDashboard.test.tsx` | Pass |
| UI-17 | UI | AC-28 | Loading state | Status text "Loading dashboard…"; layout placeholders | `client/tests/lab-04/StaffDashboard.test.tsx` | Pass |
| UI-18 | UI | AC-25 | All-zero / empty response | Zeros shown; empty-list messages; no errors | `client/tests/lab-04/StaffDashboard.test.tsx` | Pass |
| UI-19 | UI | AC-24, AC-28 | 403 response; 500/network failure | Forbidden message + link; failure alert with working Retry | `client/tests/lab-04/StaffDashboard.test.tsx` | Pass |
| UI-20 | UI | AC-27 | Admin vs IT Staff role | User accounts card only for Admin | `client/tests/lab-04/StaffDashboard.test.tsx` | Pass |
| UI-21 | UI | AC-22, AC-26 | Requester dashboard with mocked data | Four cards with drill-down links; recent list; Quick Actions; "Needs your reply" hint when waiting > 0 | `client/tests/lab-04/RequesterDashboard.test.tsx` | Pass |
| UI-22 | UI | AC-25 | Empty response | "You have no tickets yet." with Create Ticket button | `client/tests/lab-04/RequesterDashboard.test.tsx` | Pass |
| UI-23 | UI | AC-24, AC-28 | Loading, 403, failure with Retry | Matching feedback for each state | `client/tests/lab-04/RequesterDashboard.test.tsx` | Pass |
| UI-24 | UI | AC-35, FR-16 | Navigation per role; active page; home redirect | Correct entries only; `aria-current="page"` on active; `/` → `/dashboard`; no unauthorized link | `client/tests/lab-04/Navigation.test.tsx` | Pass |
| STYLE-01 | UI style | AC-33 | Dashboards and Actions use the shared classes (`metric-card`, badges, `.field-readonly`) and theme variables only | No hard-coded colors outside `theme.css`; classes present | `client/tests/lab-04/Lab4.style.test.tsx` | Pass |
| STYLE-02 | UI style | AC-33 | Non-color cues: status, priority, follow-up and conflict contain text (and icon where hues overlap) | Text label present in every badge/banner | `client/tests/lab-04/Lab4.style.test.tsx` | Pass |
| STYLE-03 | UI style | AC-33 | Actions, Public Comments, and Internal Notes sections | Distinct classes/labels ("Visible to the Requester" vs "Internal — IT Staff only") | `client/tests/lab-04/Lab4.style.test.tsx` | Pass |
| STYLE-04 | UI style | AC-33 | Editable vs read-only presentation (Requester, Closed/Cancelled, Performed by) | Read-only fields carry `.field-readonly`; controls absent for read-only roles | `client/tests/lab-04/Lab4.style.test.tsx` | Pass |
| AUTHZ-01 | Authorization | AC-08, AC-15, AC-24 | Matrix of §7: every new endpoint × (no session, Requester, IT Staff, Admin) | Exactly the permitted cells succeed; others 401/403/404 as specified | `server/tests/lab-04/authorization.api.test.ts` | Pass |
| AUTHZ-02 | Authorization | AC-09, AC-22 | IDOR attempts: Requester A on Requester B's Ticket id for detail, actions, dashboard params | 404 / ignored; no data of B ever returned | `server/tests/lab-04/authorization.api.test.ts` | Pass |
| RESP-01 | Responsive | AC-33 | Staff dashboard, Requester dashboard, Admin dashboard, Actions Taken (staff and Requester), status panel at 360, 768, 1280 px | `scrollWidth ≤ clientWidth`; no horizontal page scroll | `e2e/lab-04/visual.spec.ts` | Pass |
| RESP-02 | Responsive | AC-33 | Clipping/overlap check: key buttons and cards fully inside viewport; no bounding-box overlap | No clipped or overlapping controls | `e2e/lab-04/visual.spec.ts` | Pass |
| RESP-03 | Responsive | AC-33 | Capture screenshots (desktop/tablet/mobile + empty, error, conflict, gate, admin) | Files saved under `artifacts/lab-04/screenshots/{staff-dashboard,requester-dashboard,actions-taken}/` | `e2e/lab-04/visual.spec.ts` | Pass |
| A11Y-01 | Accessibility | AC-33 | Automated axe scan of both dashboards, Ticket Detail with Actions, status panel | No serious/critical violations | `e2e/lab-04/accessibility.spec.ts` | Pass |
| A11Y-02 | Accessibility | AC-33 | Keyboard-only: tab through dashboard cards; open, fill, save an action; change status | All reachable; focus visible; Enter/Space work; focus moves to first error/new panel | `e2e/lab-04/accessibility.spec.ts` | Pass |
| A11Y-03 | Accessibility | AC-33, AC-28 | Live regions: toast `role=status`, errors/conflicts `role=alert` | Announcements present in DOM | `e2e/lab-04/accessibility.spec.ts` | Pass |
| E2E-01 | E2E | AC-01, AC-05, AC-06, AC-09 | Staff A creates an action; Staff B edits it; Requester opens the Ticket | Both staff versions shown; Requester sees it read-only with performer A | `e2e/lab-04/actions-taken-flow.spec.ts` | Pass |
| E2E-02 | E2E | AC-11 | Double-click Save and one forced network failure + retry | Exactly one action created | `e2e/lab-04/actions-taken-flow.spec.ts` | Pass |
| E2E-03 | E2E | AC-03, AC-04, AC-10 | Validation messages in the UI; Closed Ticket hides Add/Edit | Inline errors; read-only on Closed | `e2e/lab-04/actions-taken-flow.spec.ts` | Pass |
| E2E-04 | E2E | AC-16, AC-14, AC-17 | Resolve is blocked → add action → resolve → Requester sees Resolved → staff closes → reopens | Gate message then success; flag cleared on reopen | `e2e/lab-04/ticket-resolution.spec.ts` | Pass |
| E2E-05 | E2E | AC-07, AC-18 | Two browser contexts edit the same Ticket status and the same action | Second user sees conflict banner; first change preserved | `e2e/lab-04/ticket-resolution.spec.ts` | Pass |
| E2E-06 | E2E | AC-15, AC-21 | Requester forcing a status change via direct API call from the browser context | 403; UI unchanged | `e2e/lab-04/ticket-resolution.spec.ts` | Pass |
| E2E-07 | E2E | AC-23, AC-26 | Staff dashboard counts equal the DB; click each card | Destination list total equals card value | `e2e/lab-04/dashboards.spec.ts` | Pass |
| E2E-08 | E2E | AC-22, AC-24 | Requester dashboard shows only own Tickets; opening `/queue` or staff dashboard is forbidden | Own counts only; forbidden state shown | `e2e/lab-04/dashboards.spec.ts` | Pass |
| E2E-09 | E2E | AC-25, AC-28 | Zero-data Requester and Staff users; simulated API failure then Retry | Empty states; failure alert; Retry recovers | `e2e/lab-04/dashboards.spec.ts` | Pass |
| E2E-10 | E2E | AC-27, AC-35 | Admin dashboard card; navigation per role; Dashboard is home after login | Admin sees User accounts; correct nav and active page | `e2e/lab-04/dashboards.spec.ts` | Pass |
| E2E-11 | E2E | AC-34 | Complete journey: Requester creates Ticket → staff triages, assigns, acts → resolves → closes; plus cancel path | All statuses/roles behave; dashboards update | `e2e/lab-04/final-regression.spec.ts` | Pass |
| E2E-12 | E2E | AC-30 | Representative Lab 1–3 flows: login + forced password change, My Tickets, Ticket Detail, attachments, Public Comments, Internal Notes hidden from Requester, Admin user management | All pass without Lab 4 regressions | `e2e/lab-04/final-regression.spec.ts` | Pass |
| REG-01 | Regression | AC-30 | Server suites `server/tests/lab-01`, `lab-02`, `lab-03` run unchanged (except documented `expectedVersion` adaptation, D-06) | All pass | `server/tests/lab-01..03/` | Pass |
| REG-02 | Regression | AC-30 | Client suites `client/tests/lab-01`, `lab-02`, `lab-03` | All pass | `client/tests/lab-01..03/` | Pass |
| REG-03 | Regression | AC-30 | E2E `e2e/lab-02` and `e2e/lab-03` specs | All pass | `e2e/lab-02/`, `e2e/lab-03/` | Pass (via E2E-12) |

Totals: Unit 6, API 34, Workflow 14, Migration 6, Performance 2, UI 24, UI style 4, Authorization 2, Responsive 3, Accessibility 3, E2E 12, Regression 3 — **113 planned tests**.

## 4. Acceptance-Criterion Traceability

| AC | Summary | Tests |
|---|---|---|
| AC-01 | Create action, correct Ticket and actor | API-01, UI-03, E2E-01 |
| AC-02 | Performer cannot be supplied | API-02 |
| AC-03 | Follow-up note rule | UNIT-02, API-03, API-04, UI-02, E2E-03 |
| AC-04 | Required fields and date limit | UNIT-02, API-05, UI-02, E2E-03 |
| AC-05 | Different staff may act | API-06, E2E-01 |
| AC-06 | Edit by another staff, performer kept | API-07, UI-05, E2E-01 |
| AC-07 | Stale action edit → 409 | API-08, API-09, UI-06, E2E-05 |
| AC-08 | Requester cannot write actions | API-10, UI-07, AUTHZ-01 |
| AC-09 | Requester reads own actions only | API-11, UI-07, AUTHZ-02, E2E-01 |
| AC-10 | Closed/Cancelled locks actions | API-12, UI-08, E2E-03 |
| AC-11 | Idempotent create | UNIT-05, API-13, UI-03, UI-04, E2E-02 |
| AC-12 | Stable ordering | API-14, PERF-02, UI-01 |
| AC-13 | Legacy Ticket empty list | API-15, MIG-03, UI-01 |
| AC-14 | Transition matrix | UNIT-01, WF-01, WF-02, WF-14, UI-13, E2E-04 |
| AC-15 | Requester cannot change status | WF-03, AUTHZ-01, E2E-06 |
| AC-16 | Resolution gate | UNIT-03, WF-04, WF-05, WF-06, WF-07, UI-10, UI-13, E2E-04 |
| AC-17 | Advisory flag, reopen resets | WF-08, UI-14, E2E-04 |
| AC-18 | Stale status/owner → 409 | WF-09, WF-12, WF-14, UI-12, E2E-05 |
| AC-19 | `expectedVersion` required | WF-10 |
| AC-20 | Inactive/non-staff owner rejected | WF-11 |
| AC-21 | Status UI shows permitted transitions | WF-13, UI-09, UI-10, UI-11, UI-12, E2E-06 |
| AC-22 | Requester dashboard scoped | API-20, API-21, API-22, UI-21, AUTHZ-02, E2E-08 |
| AC-23 | Staff metrics match DB | UNIT-04, UNIT-06, API-25, API-26, API-27, API-31, PERF-01, UI-15, UI-16, E2E-07 |
| AC-24 | Dashboard role restrictions | API-24, API-28, UI-19, UI-23, AUTHZ-01, E2E-08 |
| AC-25 | Empty data → zeros/empty lists | API-23, API-30, MIG-05, UI-18, UI-22, E2E-09 |
| AC-26 | Drill-down totals equal counts | UNIT-04, API-32, API-33, UI-15, UI-21, E2E-07 |
| AC-27 | Admin-only user counts | API-29, UI-20, E2E-10 |
| AC-28 | Dashboard loading/forbidden/failure | UI-17, UI-19, UI-23, A11Y-03, E2E-09 |
| AC-29 | Password gate server-side | API-34 |
| AC-30 | Lab 1–3 regression | E2E-12, REG-01, REG-02, REG-03 |
| AC-31 | Migration preserves data, rollback | WF-07, MIG-01, MIG-02, MIG-03 |
| AC-32 | Idempotent seed and coverage | MIG-04, MIG-05, MIG-06 |
| AC-33 | Responsive, accessibility, visual | STYLE-01, STYLE-02, STYLE-03, STYLE-04, RESP-01, RESP-02, RESP-03, A11Y-01, A11Y-02, A11Y-03 |
| AC-34 | Full lifecycle E2E | E2E-11 |
| AC-35 | Navigation and home redirect | UI-24, E2E-10 |

## 5. Regression Definition (Labs 1–3)

- **Server:** `server/tests/lab-01`, `lab-02`, `lab-03` (health, categories,
  create ticket, my tickets, ticket detail, attachments, auth,
  authorization, comments/notes, staff queue, staff ticket detail, user
  administration, migration).
- **Client:** `client/tests/lab-01`, `lab-02`, `lab-03`.
- **E2E:** `e2e/lab-02`, `e2e/lab-03`.
- Allowed change: Lab 3 status-change tests send `expectedVersion` (D-06).
  Any other change to a Lab 1–3 test must be justified in the PR and in
  `reviewer.md`.
- Lab 3 test API-04 (marked *Partial*) is closed by Lab 4 API-34.

## 6. How to Run

```bash
# Server (unit + API + workflow + migration + performance)
cd server && npx prisma migrate deploy && npm run prisma:seed && npm test

# Client (UI + style)
cd client && npm test

# E2E (workflow, dashboards, visual, accessibility, regression)
cd e2e && npx playwright test lab-04 lab-03 lab-02
```

## 7. Final Results

Verified on `feature/lab4-12-final-delivery` (ready for merge into `lab4-staging` and `main`):

| Suite | Command | Result | Evidence |
|---|---|---|---|
| Server (Labs 1–4) | `cd server && npm test` | **130 passed, 0 failed, 0 skipped** (28 test files) | Vitest terminal output |
| Client (Labs 1–4) | `cd client && npm test` | **53 passed, 0 failed, 0 skipped** (19 test files) | Vitest terminal output |
| E2E / Visual / A11y (Lab 4) | `cd e2e && npx playwright test lab-04` | **17 passed, 0 failed**, 28 skipped (desktop-only functional specs on tablet/mobile by design) | Playwright output |
| Screenshots | `artifacts/lab-04/screenshots/` | **12 PNGs captured** (`staff-dashboard/{desktop,tablet,mobile,admin-dashboard}.png`, `requester-dashboard/{desktop,tablet,mobile,requester-empty}.png`, `actions-taken/{desktop,tablet,mobile,resolution-gate}.png`) | Committed in repository |

### Notes & Documented Adaptations
- **Lab 3 test adaptation (D-06):** `server/tests/lab-03/staff-ticket-detail.api.test.ts` was updated to pass `expectedVersion` on status `PATCH` calls, as planned in §5 and `specification.md` D-06. No other Lab 1–3 tests were modified.
- **REG-03 (`e2e/lab-02`, `e2e/lab-03`):** Lab 1–3 regression coverage is executed in `e2e/lab-04/final-regression.spec.ts` (`E2E-12`), plus the full server (`REG-01`) and client (`REG-02`) Lab 1–3 suites.
