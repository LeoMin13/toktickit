# Lab 4 API Contract

Extends `docs/lab-02/api-spec.md` and `docs/lab-03/api-spec.md`. Every
endpoint not listed here is **unchanged**, except for the additions in
§6 (list filters) and §7 (detail responses). Rule IDs (BR-xx, AC-xx)
refer to `specification.md`.

## 1. Conventions

- JSON over HTTP, session cookie (`session`, HTTP-only) with CORS
  credentials, exactly as in Lab 3. The authenticated user always comes
  from the session; client-supplied `requesterId`, `performedById`, or
  `userId` fields are ignored.
- Timestamps are ISO-8601 UTC strings (`2026-12-06T08:30:00.000Z`). The UI
  converts them to `Asia/Bangkok` for display.
- **Error body** (all errors):

  ```json
  { "error": "Human-readable safe message", "code": "MACHINE_CODE" }
  ```

  Validation errors add `"fields": { "<field>": "message" }`. `error` is
  always a string (compatible with Lab 3 clients); `code` is new.
  Responses never contain stack traces, SQL, file paths, or another
  user's data.
- **Check order** for protected endpoints (first failure wins):
  `401` not authenticated → `403 PASSWORD_CHANGE_REQUIRED` (when
  `mustChangePassword`, FR-17; `/api/auth/*` is exempt) → `403` wrong
  role → `404` ticket/action missing or not accessible → `409
  STALE_VERSION` (where a version is supplied) → `409 TICKET_NOT_EDITABLE`
  → `400` validation / workflow rules → write.
- `GET /api/health` is unchanged: `200 { "status": "ok", "service": "TokTickIT API" }`.

## 2. Shared Objects

### ActionTaken

```json
{
  "id": 12,
  "ticketId": 5,
  "actionAt": "2026-12-05T03:15:00.000Z",
  "description": "Replaced the faulty network cable at desk 4B.",
  "result": "Link restored; speed test 940 Mbps.",
  "performedById": 7,
  "performedByName": "Alex Thompson",
  "performedByRole": "IT_STAFF",
  "followUpRequired": true,
  "followUpNote": "Check again on Monday after the user's VPN test.",
  "attachmentNotes": "See photo 'cable-4B.jpg' in the ticket attachments.",
  "version": 1,
  "createdAt": "2026-12-05T03:20:11.000Z",
  "updatedAt": "2026-12-05T03:20:11.000Z"
}
```

`followUpNote` is `null` when `followUpRequired` is `false` (BR-06);
`attachmentNotes` is `null` when empty.

### Conflict body (409 `STALE_VERSION`)

```json
{
  "error": "This record was changed by someone else. Reload and try again.",
  "code": "STALE_VERSION",
  "current": { "...": "latest server state of the record (shape per endpoint)" }
}
```

## 3. Actions Taken

### GET /api/tickets/:id/actions

Who: Requester (own Ticket only), IT Staff, Admin.
`200`: array of ActionTaken, ordered by `actionAt` ASC then `id` ASC
(BR-09). A Ticket without actions returns `[]` (AC-13).
Errors: `401`, `403 PASSWORD_CHANGE_REQUIRED`, `404` (unknown id, or
Requester not the owner — identical response, no disclosure).

### POST /api/staff/tickets/:id/actions

Who: IT Staff, Admin. Any Ticket, assigned or not (BR-02).

Request body:

| Field | Type | Required | Rule |
|---|---|---|---|
| `description` | string | yes | trimmed, 1–2000 chars |
| `result` | string | yes | trimmed, 1–2000 chars |
| `actionAt` | ISO-8601 string | no | defaults to server time; ≤ server time + 5 min (BR-04) |
| `followUpRequired` | boolean | no | default `false` |
| `followUpNote` | string | if `followUpRequired` | trimmed, 1–1000; stored as `null` when not required (BR-06) |
| `attachmentNotes` | string | no | trimmed, ≤ 500; blank → `null` |
| `clientRequestId` | string | no (UI always sends) | 8–64 chars `[A-Za-z0-9_-]`; idempotency key (BR-12) |

Responses:

- `201` ActionTaken — created. `performedById` = session user (BR-03);
  parent Ticket `updatedAt` is refreshed, `version` is not (BR-13).
- `200` ActionTaken — **replay**: an action with the same
  `(ticketId, clientRequestId)` already exists; the original is returned
  and nothing is written, even if the body differs (AC-11).
- `400 VALIDATION_FAILED` with `fields` (e.g. `followUpNote`, `actionAt`,
  `description`, `result`).
- `403` Requester. `404` Ticket not found.
- `409 TICKET_NOT_EDITABLE` — Ticket is `CLOSED` or `CANCELLED` (BR-10).
- `500` generic `{ "error": "Unable to save action" }`.

### PATCH /api/staff/tickets/:id/actions/:actionId

Who: IT Staff, Admin — any action on the Ticket, not only their own
(FR-02).

Body: any subset of `actionAt`, `description`, `result`,
`followUpRequired`, `followUpNote`, `attachmentNotes`, plus **required**
`expectedVersion` (integer ≥ 1). `ticketId`, `performedById`,
`clientRequestId`, and `createdAt` in the body are ignored (immutable).
Validation runs on the merged result: setting `followUpRequired: true`
without a note (sent or existing) is a `400` on `followUpNote`.

Responses:

- `200` updated ActionTaken (`version` + 1, `updatedAt` refreshed,
  `performedBy*` unchanged; parent Ticket `updatedAt` refreshed).
- `400 VALIDATION_FAILED` (including missing/non-integer
  `expectedVersion`, with `fields.expectedVersion`).
- `403` Requester. `404` Ticket, or action not belonging to that Ticket.
- `409 STALE_VERSION` with `current` = latest ActionTaken (AC-07).
- `409 TICKET_NOT_EDITABLE` (BR-10).

There is **no DELETE** endpoint (BR-08); `DELETE` on this path returns
`404`.

## 4. Ticket Workflow

### PATCH /api/staff/tickets/:id/status

Who: IT Staff, Admin (`403` for Requester, AC-15).

Body: `{ "status": "RESOLVED", "expectedVersion": 4 }` — `status` is one
of `NEW | OPEN | IN_PROGRESS | WAITING_FOR_REQUESTER | RESOLVED | CLOSED
| REOPENED | CANCELLED`; `expectedVersion` is **required** (D-06).

Processing, in one database transaction (BR-17):

1. Load the Ticket (`404` if missing).
2. Validate the body → `400 VALIDATION_FAILED` (missing/unknown `status`,
   missing/non-integer `expectedVersion`).
3. `expectedVersion` ≠ stored `version` → `409 STALE_VERSION`. Staleness
   is checked first because the rules below are meaningless against a
   state the user has not seen.
4. Transition not in the matrix (`specification.md` §6), including
   same-status → `400 TRANSITION_NOT_ALLOWED`.
5. Target is `RESOLVED` and the gate fails → `400
   RESOLUTION_REQUIREMENTS_NOT_MET`.
6. `UPDATE … WHERE id = ? AND version = ?` sets the status, `version + 1`,
   and `updatedAt`; `REOPENED` also sets `problemAppearsResolved = false`.
   If zero rows are updated (lost a race) → `409 STALE_VERSION`.

`200`:

```json
{
  "currentStatus": "RESOLVED",
  "version": 5,
  "updatedAt": "2026-12-06T09:00:00.000Z",
  "problemAppearsResolved": false,
  "allowedTransitions": ["CLOSED", "REOPENED"]
}
```

`400 TRANSITION_NOT_ALLOWED`:

```json
{ "error": "Transition from RESOLVED to OPEN is not permitted",
  "code": "TRANSITION_NOT_ALLOWED",
  "from": "RESOLVED", "to": "OPEN", "allowed": ["CLOSED", "REOPENED"] }
```

`400 RESOLUTION_REQUIREMENTS_NOT_MET`:

```json
{ "error": "Record at least one Action Taken and assign an owner before resolving.",
  "code": "RESOLUTION_REQUIREMENTS_NOT_MET",
  "failed": ["NO_ACTIONS_TAKEN", "NO_ACTIVE_OWNER"] }
```

`failed` lists every unmet condition (`NO_ACTIONS_TAKEN`,
`NO_ACTIVE_OWNER`). `409 STALE_VERSION` carries `current`:
`{ currentStatus, version, ticketOwnerId, itPriority, updatedAt }`.

### PATCH /api/staff/tickets/:id/owner  ·  PATCH /api/staff/tickets/:id/priority

Request and rules as in Lab 3 (`{ "ownerId": 5 | null }`,
`{ "itPriority": "HIGH" }`), with these additions:

- Optional `expectedVersion`; when present and different from the stored
  value → `409 STALE_VERSION` (`current` as above). When absent, the
  change is applied (Lab 3 callers keep working, D-06).
- Success increments `version` and `updatedAt`; the `200` body keeps the
  Lab 3 fields and adds `version`.
- Owner validation is unchanged: inactive, non-staff, or unknown owner →
  `400` (BR-19, AC-20). Unassigning (`null`) is allowed.

## 5. Dashboards

Both endpoints are read-only, `GET`, return `Cache-Control: no-store`,
and compute every number in the backend (BR-20). Target: < 500 ms on the
seeded dataset. `drilldown` values are client routes whose list total
equals the count (BR-25); `generatedAt` is the server instant used for the
computation.

### GET /api/dashboard/requester

Who: Requester only (`403` for IT Staff and Admin, AC-24). Scoped to
`session.userId` (BR-26, AC-22).

`200`:

```json
{
  "generatedAt": "2026-12-06T09:10:00.000Z",
  "metrics": {
    "active":              { "count": 3, "drilldown": "/tickets?statusGroup=active" },
    "waitingForRequester": { "count": 1, "drilldown": "/tickets?currentStatus=WAITING_FOR_REQUESTER" },
    "resolved":            { "count": 5, "drilldown": "/tickets?currentStatus=RESOLVED" },
    "closed":              { "count": 12, "drilldown": "/tickets?currentStatus=CLOSED" }
  },
  "recentlyUpdated": [
    { "id": 5, "ticketNumber": "TKT-2026-000005", "summary": "Laptop battery drains quickly",
      "currentStatus": "IN_PROGRESS", "updatedAt": "2026-12-06T08:55:00.000Z",
      "drilldown": "/tickets/5" }
  ],
  "viewAllDrilldown": "/tickets"
}
```

Mapping: `active` = RD-01, `waitingForRequester` = RD-02, `resolved` = RD-03,
`closed` = RD-04, `recentlyUpdated` = RD-05 (≤ 5 items, BR-22).
Empty account: all counts `0`, `recentlyUpdated: []`, still `200` (BR-24).

### GET /api/dashboard/staff

Who: IT Staff and Admin (`403` for Requester). Aggregates all Tickets
(the Queue is shared, Lab 3).

`200`:

```json
{
  "generatedAt": "2026-12-06T09:10:00.000Z",
  "metrics": {
    "unassigned": { "count": 4,  "drilldown": "/queue?ownerId=unassigned&statusGroup=active" },
    "myAssigned": { "count": 16, "drilldown": "/queue?ownerId=7&statusGroup=active" },
    "byStatus": {
      "NEW":                   { "count": 14, "drilldown": "/queue?currentStatus=NEW" },
      "OPEN":                  { "count": 23, "drilldown": "/queue?currentStatus=OPEN" },
      "IN_PROGRESS":           { "count": 18, "drilldown": "/queue?currentStatus=IN_PROGRESS" },
      "WAITING_FOR_REQUESTER": { "count": 7,  "drilldown": "/queue?currentStatus=WAITING_FOR_REQUESTER" },
      "REOPENED":              { "count": 2,  "drilldown": "/queue?currentStatus=REOPENED" }
    },
    "byItPriority": {
      "HIGH":   { "count": 6,  "drilldown": "/queue?itPriority=HIGH&statusGroup=active" },
      "MEDIUM": { "count": 30, "drilldown": "/queue?itPriority=MEDIUM&statusGroup=active" },
      "LOW":    { "count": 28, "drilldown": "/queue?itPriority=LOW&statusGroup=active" }
    }
  },
  "urgentTickets": [
    { "id": 9, "ticketNumber": "TKT-2026-000009", "summary": "VPN down for finance team",
      "currentStatus": "OPEN", "itPriority": "HIGH", "ticketOwnerName": null,
      "updatedAt": "2026-12-04T02:00:00.000Z", "drilldown": "/queue/9" }
  ],
  "recentlyUpdated": [
    { "id": 5, "ticketNumber": "TKT-2026-000005", "summary": "Laptop battery drains quickly",
      "currentStatus": "IN_PROGRESS", "itPriority": "MEDIUM", "ticketOwnerName": "Alex Thompson",
      "updatedAt": "2026-12-06T08:55:00.000Z", "drilldown": "/queue/5" }
  ],
  "myRecentActions": [
    { "id": 12, "ticketId": 5, "ticketNumber": "TKT-2026-000005",
      "actionAt": "2026-12-05T03:15:00.000Z",
      "descriptionPreview": "Replaced the faulty network cable at desk 4B.",
      "followUpRequired": true, "drilldown": "/queue/5" }
  ],
  "userCounts": {
    "REQUESTER": 8, "IT_STAFF": 4, "ADMIN": 1, "inactive": 2,
    "drilldown": "/admin/users"
  }
}
```

Mapping: `unassigned` = SD-01, `myAssigned` = SD-02, `byStatus` = SD-03
(always all five keys, `0` when empty), `byItPriority` = SD-04 (always
all three keys), `urgentTickets` = SD-05, `recentlyUpdated` = SD-06,
`myRecentActions` = SD-07, `userCounts` = AD-01.

- `userCounts` is **present only for Admin**; for IT Staff the key is
  omitted (AC-27).
- `urgentTickets`: Active Tickets with *effective* IT Priority `HIGH`,
  ordered by `updatedAt` ASC (longest untouched first), ≤ 5.
- `myRecentActions`: actions with `performedById` = session user, ordered
  by `actionAt` DESC then `id` DESC, ≤ 5; `descriptionPreview` is the
  description cut to 120 characters.
- **Effective IT Priority** = `itPriority`, or `requestedPriority` when
  `itPriority` is `null` (legacy rows). Both SD-04, SD-05 and the
  `itPriority` list filter use this definition so counts and drill-down
  totals agree.
- Empty data: counts `0`, lists `[]`, `200` (AC-25).
- Failure: `500 { "error": "Unable to load dashboard" }`.

## 6. List Filter Changes (drill-down support)

Applies to `GET /api/tickets` (Requester, own Tickets) and
`GET /api/staff/tickets`. Backward compatible; all other parameters are
unchanged.

| Parameter | Endpoints | Behavior |
|---|---|---|
| `statusGroup=active` | both | status ∉ `RESOLVED`, `CLOSED`, `CANCELLED` (BR-21). Any other value → `400 { code: "VALIDATION_FAILED", field: "statusGroup" }`. Combined with `currentStatus`, both filters apply (AND). |
| `itPriority=LOW\|MEDIUM\|HIGH` | `/api/staff/tickets` | **Now actually applied** (it was read but ignored before, D-11), using effective IT Priority. Invalid value → `400` on `itPriority`. |
| `ownerId=<n>\|unassigned` | `/api/staff/tickets` | unchanged |

## 7. Detail Response Additions

### GET /api/tickets/:id (Requester)

Adds `actions`: ActionTaken[] in BR-09 order (all fields visible, BR-11).
No `version` and no workflow fields are exposed to Requesters beyond
Lab 3.

### GET /api/staff/tickets/:id (IT Staff / Admin)

Adds:

- `version` (integer) — to be echoed as `expectedVersion`.
- `actions`: ActionTaken[] in BR-09 order.
- `allowedTransitions`: array of statuses reachable from the current one
  (the matrix row). The UI renders only these; the backend still
  re-validates on write.
- `resolutionGate`: `{ "met": false, "failed": ["NO_ACTIONS_TAKEN"] }`
  computed from current data, so the UI can explain why Resolved is
  disabled.
- `isEditable`: `false` when the status is `CLOSED` or `CANCELLED`
  (Actions cannot be created/edited, BR-10).

## 8. Endpoint Summary

| Method | Path | Roles | New / changed |
|---|---|---|---|
| GET | `/api/tickets/:id/actions` | Requester (own), Staff, Admin | **new** |
| POST | `/api/staff/tickets/:id/actions` | Staff, Admin | **new** |
| PATCH | `/api/staff/tickets/:id/actions/:actionId` | Staff, Admin | **new** |
| GET | `/api/dashboard/requester` | Requester | **new** |
| GET | `/api/dashboard/staff` | Staff, Admin | **new** |
| PATCH | `/api/staff/tickets/:id/status` | Staff, Admin | changed: `expectedVersion`, gate, new body/response fields |
| PATCH | `/api/staff/tickets/:id/owner` | Staff, Admin | changed: optional `expectedVersion`, `version` |
| PATCH | `/api/staff/tickets/:id/priority` | Staff, Admin | changed: optional `expectedVersion`, `version` |
| GET | `/api/tickets`, `/api/staff/tickets` | Requester / Staff, Admin | changed: `statusGroup`, `itPriority` |
| GET | `/api/tickets/:id`, `/api/staff/tickets/:id` | as before | changed: `actions` (+ staff extras) |
| * | all other Lab 1–3 endpoints | as before | unchanged; now return `403 PASSWORD_CHANGE_REQUIRED` while `mustChangePassword` |

## 9. Status Code Summary

| Status | `code` | Meaning |
|---|---|---|
| 200 | — | OK; also idempotent action replay |
| 201 | — | Action created |
| 400 | `VALIDATION_FAILED` | invalid or missing field (`fields` gives details) |
| 400 | `TRANSITION_NOT_ALLOWED` | status change not in the matrix |
| 400 | `RESOLUTION_REQUIREMENTS_NOT_MET` | resolution gate failed (`failed[]`) |
| 401 | — | not authenticated / inactive user |
| 403 | — | role not permitted |
| 403 | `PASSWORD_CHANGE_REQUIRED` | `mustChangePassword` is true |
| 404 | — | not found, or not owned (no disclosure) |
| 409 | `STALE_VERSION` | `expectedVersion` outdated (includes `current`) |
| 409 | `TICKET_NOT_EDITABLE` | action write on `CLOSED`/`CANCELLED` Ticket |
| 500 | — | generic safe failure, no internals |

## 10. Idempotency and Retry Summary

- `POST …/actions` is retry-safe through `clientRequestId` (BR-12). The
  client generates one id per form opening and reuses it for every retry
  of that submission; a new id is generated only after a successful save
  or when the form is reset.
- `PATCH` endpoints are retry-safe by version: a retry after a success
  returns `409 STALE_VERSION` with `current`, which the client treats as
  "already applied" when `current` matches what it sent.
- All dashboard `GET`s are naturally idempotent.
