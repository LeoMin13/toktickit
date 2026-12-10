# Lab 4 UI Specification — Zen Green Final Application

Extends the Lab 2 and Lab 3 Zen Green specs (palette, spacing, field
states, button hierarchy, status/priority/role badges, responsive rules —
all unchanged, see `docs/lab-02/ui-spec.md` and `docs/lab-03/ui-spec.md`).
This document defines only what Lab 4 adds or changes. Requirement IDs
refer to `specification.md`; data shapes to `api-spec.md`.

## 1. Design Tokens and Reuse

No new palette. Existing tokens in `client/src/styles/theme.css` are
reused: `--color-primary #006B3C`, `--color-secondary #0B7A46`,
`--color-pale #EAF6EF`, `--color-bg #F5F7F6`, `--color-surface #FFFFFF`,
`--color-border #D9E2DD`, `--color-text #1F2B25`,
`--color-readonly-bg #EEF3F0`, `--color-error #8A1F1F`,
`--color-warning #B9770E`.

New component classes (added to `theme.css`, built only from the tokens above):

| Class | Purpose |
|---|---|
| `.metric-card` | dashboard card: surface background, 1 px `--color-border`, 8 px radius, 16 px padding; hover/focus shows `--color-primary` border |
| `.metric-value` | 2rem, bold number |
| `.action-card` | one Action Taken (mobile) / expanded row (desktop edit) |
| `.badge-followup` | amber-outline pill with a flag icon and the text "Follow-up" |
| `.conflict-banner` | warning banner (amber tint, `role="alert"`) |
| `.dashboard-grid` | responsive card grid (see §3) |

Reused as-is: Bootstrap grid/table/form classes, status badges (8 states),
priority badges, role badges, `.field-readonly`, `.comment-public`,
`.note-internal`, toast/alert patterns, spinner for loading.

## 2. Application Shell and Navigation (FR-16)

- Header: brand, nav, user name + role badge, Logout (unchanged).
- Nav entries by role (never render a link to an unauthorized page):
  - **Requester:** Dashboard · My Tickets · Create Ticket
  - **IT Staff:** Dashboard · My Queue
  - **Administrator:** Dashboard · My Queue · Users
- The active entry uses `.nav-link-active` **and** `aria-current="page"`.
  "Dashboard" is active only on `/dashboard`; "My Queue" stays active on
  `/queue` and `/queue/:id`; "My Tickets" on `/tickets` and `/tickets/:id`.
- `/` redirects to `/dashboard` for every role. `/dashboard` renders the
  Requester or the Staff dashboard according to the session role.
- Below 768 px the nav wraps under the brand (no horizontal scroll, no
  hidden entries); each entry is ≥ 44 × 44 px touch target.
- Obsolete elements from earlier labs (leftover "Change Requester"
  remnants, duplicate headings, placeholder text, unused buttons) are
  removed (FR-20); the visual checklist (§11) covers this.

## 3. Dashboards

### 3.1 Common behavior

- Page structure: `<h1>` "Welcome back, {first name}" + subtitle +
  **Refresh** button (secondary, shows a spinner while reloading and keeps
  the previous data visible until the new data arrives).
- Data comes only from `GET /api/dashboard/requester|staff`; the client
  never computes a count.
- Each metric card is a **single link** (`<a class="metric-card">`)
  containing: label, value, and a "View all" cue (text, not color). The
  whole card is the drill-down target (`drilldown` from the API). Its
  accessible name reads e.g. "Unassigned Tickets: 4. View all."
- Lists (Urgent, Recently updated, My recent actions): up to 5 rows; each
  row is a link to the Ticket detail with Ticket No., summary, status badge
  (text + icon), relative/absolute updated time in `Asia/Bangkok`
  (e.g. "6 Dec 2026, 15:55"). A "View all" link appears when relevant.
- Layout (`.dashboard-grid`): **≥ 1200 px** cards in one row (staff: 5,
  requester: 4), lists in two columns (2/3 + 1/3 with Quick Actions);
  **768–1199 px** cards 2–3 per row, lists stacked; **< 768 px** cards
  1 per row (or 2 compact columns for the 5 status cards), lists stacked
  with full-width rows. No horizontal page scroll at 360 px.
- Quick Actions are plain links styled as secondary buttons.

### 3.2 IT Staff / Administrator dashboard (SD-01…SD-07, AD-01)

Top-to-bottom:

1. **Status cards** (from `byStatus` and `myAssigned`): New · Open ·
   In Progress · Waiting for Requester · Reopened · **My Assigned**. All
   six are always shown, even at 0, so no count is hidden; they wrap onto a
   second row on tablet and mobile.
2. **Attention cards**: **Unassigned** (`unassigned`) and **IT Priority**
   (three compact cells High / Medium / Low, each its own link from
   `byItPriority`).
3. **Urgent Tickets** list (SD-05) — heading "Urgent (High IT Priority)".
4. **Recently updated** list (SD-06) — heading "Recently Updated Tickets".
5. **My Recent Actions** list (SD-07): action date, Ticket No., first line of
   the description, and a `.badge-followup` when follow-up is required.
6. **Quick Actions:** Open Queue · View Unassigned · View My Assigned.
7. **Administrator only:** compact **User accounts** card (AD-01):
   "Requesters 8 · IT Staff 4 · Administrators 1 · Inactive 2", linking to
   `/admin/users`. Not rendered for IT Staff.

### 3.3 Requester dashboard (RD-01…RD-05)

1. **Cards:** Active Tickets · Waiting for you · Resolved · Closed.
   "Waiting for you" gets an extra text hint "Needs your reply" when its
   count > 0.
2. **Recently updated** list (RD-05) with "View all" → `/tickets`.
3. **Quick Actions:** Create Ticket (primary) · View My Tickets.
   The dashboard does not repeat the My Tickets filters or table.

### 3.4 Dashboard states (AC-25, AC-28)

| State | Behavior |
|---|---|
| Loading | skeleton/spinner in the card and list areas with `role="status"` and text "Loading dashboard…"; layout does not jump when data arrives |
| Empty (all zeros) | cards show `0` (still links); each list shows an empty message: Requester "You have no tickets yet." + Create Ticket button; Staff "No tickets need attention right now." / "You have not recorded any actions yet." |
| Forbidden (403) | "You do not have access to this dashboard." + link to the user's own home screen; no data rendered |
| Not authenticated (401) | redirect to `/login` (existing behavior) |
| Password change required (403 `PASSWORD_CHANGE_REQUIRED`) | redirect to `/change-password` |
| Failure (network / 500) | inline `alert`: "We couldn't load the dashboard. Please try again." + **Retry** button; no stack trace or technical text; page chrome stays usable |
| Partial list empty | other sections still render normally |

## 4. Actions Taken on Ticket Detail

### 4.1 Placement and structure

- **IT Staff Ticket Detail (`/queue/:id`):** new section
  "**Actions Taken**" placed after the Ownership & Priority panel and
  before Public Comments / Internal Notes. Header row: title, count badge
  ("3"), and the **Add action** button (primary) when `isEditable`.
- **Requester Ticket Detail (`/tickets/:id`):** the same section titled
  "**Actions Taken**", **read-only**, placed before Public Comments, with
  a note: "These updates are visible to you and to IT Staff." No Add/Edit
  controls are rendered (not merely disabled).
- Section content is visually separate from Public Comments (green tint)
  and Internal Notes (amber tint): Actions use a neutral white card with a
  thin pale-green left border and the heading "Work performed".
  Staff see the helper text "Visible to the Requester. Use Internal Notes
  for private remarks." (D-04).

### 4.2 List / view mode

Ordered by action date ascending (BR-09), the most recent at the bottom,
with the list scrolled into view after a new save.

| Column (desktop table ≥ 992 px) | Content |
|---|---|
| Date / Time | `actionAt` in `Asia/Bangkok`, e.g. "5 Dec 2026, 10:15" |
| Description | full text, wraps (no truncation) |
| Result | full text |
| Performed by | name + role badge |
| Follow-up | `.badge-followup` + the note below it when required; otherwise "—" |
| Attachment notes | text or "—" |
| Actions | **Edit** (staff only, if editable) |

Below 992 px each action is an `.action-card` (stacked): header line =
date + performer; body = Description, Result; footer = follow-up badge/note
and attachment notes; Edit link at the end. Long words wrap
(`overflow-wrap: anywhere`); nothing is clipped.

Edited records show "Edited {time}" when `updatedAt` > `createdAt`
(non-color cue, plain text).

### 4.3 Create mode (FR-01, FR-03)

Clicking **Add action** opens an **inline panel** under the section header
(not a modal dialog, avoiding focus-trap problems) and moves focus to the
first field. Fields, in order:

| Field | Control | Rules shown inline |
|---|---|---|
| Action Date/Time * | `datetime-local`, prefilled with now (Asia/Bangkok) | "Cannot be in the future" |
| Action Description * | textarea, 2000-char counter | required |
| Result * | textarea, 2000-char counter | required |
| Performed by | read-only text with the current user's name (`.field-readonly`) | "Set automatically" |
| Follow-Up Required? | checkbox (default off) | — |
| Follow-up Note | textarea, **appears only when the checkbox is on**, 1000-char counter | "Required when follow-up is needed" |
| Attachment Notes | text input, 500 chars | placeholder "Which file or image should the reader look for?" (placeholder is an example only; label is always visible) |

Buttons: **Save action** (primary) · **Cancel** (secondary).

- Validation messages appear **under the field** (red text + icon, linked
  with `aria-describedby`, `aria-invalid="true"`), on blur and on submit;
  on submit with errors, focus moves to the first invalid field and a short
  summary is announced via an `alert` region.
- Unchecking Follow-Up Required hides the note and clears any error; the
  note value is dropped on save (BR-06).
- **Submitting:** Save is disabled and shows a spinner + "Saving…"; a
  single `clientRequestId` is generated when the panel opens and reused
  for retries so a double click or retry cannot create a duplicate
  (FR-05, BR-12).
- **Success:** the panel closes, the new row appears in position, a success
  toast "Action saved" (`role="status"`) shows, the Ticket's "Last updated"
  refreshes, and the Resolution-gate hint (§5) updates.
- **Recoverable failure** (network / 500): inline alert "We couldn't save
  this action. Your entries are kept — try again." The panel stays open with
  all entered values and the same `clientRequestId` (FR-19).
- **409 `TICKET_NOT_EDITABLE`:** alert "This ticket is closed or cancelled,
  so actions can't be added." Controls are replaced by the read-only state.
- **403:** the "Access denied" state (never reachable normally; shown if a
  role changed mid-session).
- Cancel with unsaved changes asks for an inline "Discard changes?"
  confirmation (not `window.confirm`).

### 4.4 Edit mode (FR-02)

**Edit** switches that single row/card into an inline form with the same
fields and validation as create (Performed by stays read-only and shows the
original performer). Buttons **Save changes** / **Cancel**. Only one action
can be edited at a time; opening a second edit asks to save or discard the
first. The form submits `expectedVersion` from the loaded record.

- **409 `STALE_VERSION`:** the conflict banner appears inside the form:
  "{Name} changed this action while you were editing." with two buttons —
  **Reload latest** (replaces the form with the server version, discarding
  local edits) and **Keep my edits** (keeps the typed text and adopts the
  new version so the next save can succeed). Nothing is overwritten
  silently.
- Success: row returns to view mode, toast "Action updated".

### 4.5 Section states

| State | Behavior |
|---|---|
| Loading | spinner inside the section (`role="status"`) while the detail loads |
| Empty | "No actions have been recorded yet." (Staff: + **Add action**; Requester: "IT Staff haven't recorded any actions yet.") |
| Not editable (Closed/Cancelled) | list stays readable; Add/Edit hidden; notice "This ticket is {closed/cancelled}. Reopen it to add or edit actions." |
| Failure to load | inline alert + Retry; the rest of the Ticket Detail stays usable |

## 5. Ticket Workflow and Resolution Feedback (FR-09, §8.4)

Located in the existing **Ownership & Priority** panel on `/queue/:id`.

- The Status control is a select (or button group) **populated from
  `allowedTransitions`** returned by the API. The current status is shown
  as a read-only badge; transitions not allowed are not offered (no
  greyed-out options for matrix-illegal moves).
- **Resolved** is offered when the matrix allows it but is **disabled**
  while `resolutionGate.met` is false, with visible helper text (not only a
  tooltip): "To resolve: record at least one Action Taken" and/or "assign an
  active owner" (one line per entry in `failed`). A link scrolls to the Add
  action button.
- Changing status: control shows "Updating…" and is disabled; on success
  the Ticket summary status badge, `version`, "Last updated", and the allowed
  options **refresh without a full page reload**, and a toast "Status
  changed to {Status}" appears. Moving to **Reopened** also clears the
  "Requester indicates problem appears resolved" notice.
- The advisory notice "Requester indicates the problem appears resolved"
  (Lab 3 flag) is shown as an informational callout near the control; it
  never changes the displayed status.
- **Errors:**
  - `409 STALE_VERSION`: `.conflict-banner` "This ticket was updated by
    someone else. Reload to see the latest status." + **Reload** button
    (re-fetches the Ticket and its actions); the user's chosen status is
    not applied.
  - `400 TRANSITION_NOT_ALLOWED` / `RESOLUTION_REQUIREMENTS_NOT_MET`:
    inline error under the control with the specific reason.
  - Network/500: "We couldn't update the status. Please try again."
- Closed/Cancelled Tickets show only "Reopen" as the available
  transition. Requesters see only the read-only status badge.
- Owner and priority changes follow the same busy/success/conflict
  pattern.

## 6. Requester Ticket Detail (regression and additions)

All Lab 2/3 content remains (summary, description, attachments, Public
Comments, "Mark problem as resolved"). Added: read-only Actions Taken
(§4). After "Mark problem as resolved" the toast wording keeps saying that
IT Staff will review it, so the advisory nature stays clear.

## 7. Cross-Cutting Screen States (FR-18)

Applied to every screen (dashboards, Queue, My Tickets, Ticket Detail,
Actions, Users, Login, Change Password):

| State | Presentation |
|---|---|
| Loading | spinner/skeleton + `role="status"`, no layout jump |
| Validation | inline under field, `aria-describedby`, focus first error |
| Submitting | button disabled + "Saving…"/"Updating…", repeated clicks ignored |
| Success | toast (`role="status"`, auto-dismiss ≥ 5 s, dismissable) |
| Empty / No results | friendly message + next-step action |
| Forbidden | "You do not have access to this page." + link home |
| Not found | "Ticket not found." + link to the list (same for not-owned Tickets) |
| Conflict | `.conflict-banner` with Reload |
| Failure | plain-language alert + Retry; no technical details |

Forms keep entered data after any recoverable failure (FR-19).

## 8. Responsive Rules

Same breakpoints as Labs 2–3: **mobile 360–767 px, tablet 768–1023 px,
desktop ≥ 1024 px** (screenshots at 360, 768, 1280).

- No horizontal page scroll at any width; wide tables switch to cards
  below 992 px; any remaining wide content (long text) wraps.
- Buttons and links ≥ 44 × 44 px on touch widths; form controls full width
  on mobile.
- Dashboard cards and Actions cards never overlap or clip; text is not
  truncated except the explicit 120-char `descriptionPreview`.
- The Add/Edit action forms are single-column on mobile and two-column
  (date/performer, then full-width text areas) on desktop.

## 9. Accessibility Rules

Same as Lab 2/3, plus:

- Every interactive element is keyboard reachable in visual order; focus
  ring is always visible (≥ 3:1 contrast against the background) on cards,
  rows, buttons, and inline-form fields.
- Metric card links have meaningful accessible names (label + value +
  "View all"); lists use semantic `<ul>`/`<table>` with `<th scope>`.
- Status, priority, follow-up, and conflict are always conveyed with text
  (and an icon where badges share a hue), never by color alone.
- Form fields have visible `<label>`s; errors use `aria-describedby` and
  `aria-invalid`; required fields are marked with text "(required)", not
  only an asterisk.
- Dynamic updates (toast, saved action, status change, load results) are
  announced through `role="status"`; errors and conflicts through
  `role="alert"`.
- Inline panels replace modals; if any modal remains it traps focus,
  closes on Esc, and returns focus to its trigger.
- Text contrast ≥ 4.5:1 on all Zen Green surfaces; pages usable at 200 %
  zoom.

## 10. Screenshot Paths

`artifacts/lab-04/screenshots/{staff-dashboard,requester-dashboard,actions-taken}/{desktop,tablet,mobile}.png`

Additional captures in the same folders (named files) for the
evidence list: `*-empty.png`, `*-error.png`, `edit-conflict.png`,
`resolution-gate.png`, and `admin-dashboard.png`.

## 11. Visual and Accessibility Checklist

- [x] Dashboard entry present for every role, active page indicated, no
      unauthorized link rendered
- [x] Staff and Requester dashboards use the same card, badge, list, and
      spacing conventions as Labs 2–3
- [x] Every metric card is a link whose value matches the destination list
- [x] Loading, empty, forbidden, and failure states verified on both
      dashboards
- [x] Actions Taken: list/table (desktop) and cards (mobile) show all
      seven fields; empty state shown for legacy Tickets
- [x] Create and edit forms: required markers, validation under each field,
      Follow-up Note appears/disappears correctly, Performed by read-only
- [x] Editable vs read-only (Requester, Closed/Cancelled) clearly
      distinct; read-only has no Add/Edit controls
- [x] Status control offers only permitted transitions; Resolved gate
      explained in text
- [x] Stale-update conflict banner works for status and for action edit
- [x] Double-click Save creates a single action; failure keeps entered data
- [x] Actions Taken, Public Comments, Internal Notes visually unmistakable
- [x] Role / Status / Priority / Follow-up badges never confused; no
      color-only meaning
- [x] Keyboard-only walkthrough of both dashboards and the Actions form;
      focus visible everywhere
- [x] No clipped labels/buttons, no overlap, no horizontal page scroll at
      360 / 768 / 1280 px
- [x] No console errors, broken links, placeholder text, or obsolete
      controls from earlier labs
