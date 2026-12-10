# Lab 4 AI Use and Reflection

## 1. LLMs and Agents Used

| Role | Tool / model | Used for |
|---|---|---|
| Specification agent | Claude (Anthropic), Claude Sonnet 5.5, via claude.ai | Splitting the sprint into Issues; writing `specification.md`, `api-spec.md`, `ui-spec.md`, `tests.md`; Issue structure summary for the coding agent |
| Coding agent | Antigravity (Google DeepMind) | GitHub Issues & Kanban setup (#41–#52); strict red-to-green TDD implementation of Issues #4–#11 (Prisma migration/rollback/seed, Actions Taken API & UI, Ticket Workflow hardening, Dashboards API & UI, E2E/responsive/WCAG 2.1 AA accessibility/regression suites); PR creation & integration fixes; Issue #12 documentation & repository cleanup |

The specification agent worked from the Lab 4 handout (PDF) and from the
real project (`toktickit.zip`: Prisma schema, `app.ts` routes, status
transition service, client shell, seed, and the Lab 3 docs), so the
Sprint 4 documents extend the existing system instead of being generic.

## 2. Summary of the Specification-Agent Session

1. **Issue breakdown.** From the handout, the work was split into 12
   Issues (under the 12-issue target), separating documentation Issues
   (#1–#3, #12) from code Issues (#4–#11), with a dependency order and the
   rule that the specification must exist before implementation PRs.
   The agent also noticed a handout inconsistency: the grading rubric
   (Part 6) mentions assign / complete / cancel / inactive-assignee for
   Actions Taken, but the Action Taken model has no assignee or status.
2. **Project review and plan adjustment.** After reading the real code,
   the agent adapted the Issues: the seed creates no tickets (Issue #4);
   the `itPriority` filter in the staff queue is read but never applied
   (Issue #7); `requireNoPendingPasswordChange` is defined but unused
   (Issue #6); the repo root contains `debug.log` and a Lab 3 PDF
   (Issue #12).
3. **`specification.md`.** Sprint goal, scope, FR-01–FR-20, BR-01–BR-26,
   the final status-transition matrix, authorization matrix, dashboard
   metric definitions with drill-down, data model with four justified
   database decisions (integer `version`, `clientRequestId`, composite
   indexes, immutable `performedById`), migration/backfill/rollback and
   seed plan, AC-01–AC-34, Definition of Done, and assumptions D-01–D-13.
4. **`api-spec.md` and `ui-spec.md`.** Endpoint contracts with request and
   response shapes, check order, error codes (`STALE_VERSION`,
   `RESOLUTION_REQUIREMENTS_NOT_MET`, …), dashboard payloads, filter
   changes; UI spec with navigation, dashboard layouts, Actions Taken
   create/edit modes, status control, states, responsive and
   accessibility rules, and a visual checklist.
5. **`tests.md`.** 113 planned tests across unit, API, workflow,
   migration, performance-smoke, UI, style, authorization, responsive,
   accessibility, E2E, and regression, generated with a script that
   verifies every AC maps to at least one test. This check revealed a
   missing criterion for navigation (FR-16), so AC-35 and decisions D-14
   and D-15 were added to the specification.
6. **Handover and review.** A self-audit listed what remained to be
   verified against the code (cookie name, endpoint paths, pagination
   shape, staff navigation, breakpoints), and a short Issue-structure
   document was written for the coding agent.

## 3. Key Prompts

Prompts were written in French; they are translated here.

| # | Agent | Prompt (translated) | Result |
|---|---|---|---|
| 1 | Claude | "Here are the Lab 4 instructions for my SWE project. Split the work into issues according to the requested work, try to stay under 12 issues, and clearly separate the tasks that require writing documents from those that require code changes." | 12 Issues in 4 phases (DOC vs CODE), dependencies, and the Part 6 rubric inconsistency flagged |
| 2 | Claude | "Here is the current state of the project. If parts of the issue breakdown must change, say so; otherwise do issue 1 and write the requested documents." | Project analysed; changes to Issues #4, #6, #7, #12 identified; `specification.md` written |
| 3 | Claude | "Now write the api-spec.md and ui-spec.md files." (typed "ai-spec.md and UI-spec.md"; interpreted as the handout's file names) | `api-spec.md` and `ui-spec.md` written; two follow-ups found (effective IT Priority, Reopened card) |
| 4 | Claude | "Move on to issue 3." | `tests.md` with 113 tests and AC traceability; specification updated with AC-35, D-14, D-15 |
| 5 | Claude | "What is left for me to complete in the 4 documents you gave me?" | Honest list of items to verify against the code and to complete after implementation |
| 6 | Claude | "Write a text document with the strict minimum about the structure of the issues, to summarize my work organisation for Antigravity, who already has the lab instructions." | `lab4-issues-structure.md` for the coding agent |
| 7 | Claude | "Write a summary of this conversation that can be integrated into ai-use.md, and also the reflection part; leave some room so Antigravity can complete it too." | Initial draft of `docs/lab-04/ai-use.md` |
| 8 | Antigravity | "Here are the Lab 4 instructions and the prepared workflow. Add at the end that every issue must end with a Pull Request with ClemDelGh as reviewer, create the corresponding issues on the Kanban project, and commit the 4 spec markdown files in issue order." | Updated `lab4-issues-structure.md`, created GitHub Issues #41–#52 on Kanban Project #5, and delivered PRs #53–#55 for Issues #1–#3 |
| 9 | Antigravity | "Move on to Issue #4, then #6, #5, #7, #8, #9, #10, and #11 following the TDD workflow." | Implemented Issues #4–#11 on separate feature branches with red-to-green TDD (130 server tests, 53 client tests, 17 Lab 4 Playwright E2E/a11y/visual specs + 12 screenshots) and opened PRs #56–#63 with `ClemDelGh` as reviewer |
| 10 | Antigravity | "Here is the start of ai-use.md; complete what remains in it, then finish Issue #12 by writing reviewer.md and updating .gitignore and README (do not generate the submission PDF yet)." | Completed `docs/lab-04/ai-use.md`, `docs/lab-04/reviewer.md`, `docs/lab-04/tests.md` §3/§7, refreshed `README.md` and `.gitignore`, and cleaned the repository root |

## 4. What I Checked or Decided Myself

- *Decision to confirm with the instructors:* interpretation D-01 of the
  Part 6 wording (assign / complete / cancel as Ticket-level behavior,
  while Actions Taken remain append-and-edit chronological log records
  without an assignee or status field).
- *Review of the generated documents against the real code* (items listed
  in the self-audit):
  - Verified session cookie handling (`express-session`) and existing
    endpoint paths (`/api/tickets`, `/api/tickets/:id`,
    `/api/tickets/:id/status`, `/api/tickets/:id/owner`,
    `/api/tickets/:id/priority`, `/api/users`).
  - Verified the list pagination payload shape
    (`{ items, pagination: { page, pageSize, totalItems, totalPages } }`)
    so dashboard drill-down totals match `pagination.totalItems`.
  - Verified the error contract (`api-spec.md` §9): generic 401/403
    (wrong role)/404/500 keep `{ error: "..." }` without `code` so Lab 3
    `authorization.api.test.ts` remains unchanged, while all Lab 4 domain
    errors include `code` (`VALIDATION_FAILED`, `TRANSITION_NOT_ALLOWED`,
    `RESOLUTION_REQUIREMENTS_NOT_MET`, `PASSWORD_CHANGE_REQUIRED`,
    `STALE_VERSION`, `TICKET_NOT_EDITABLE`).
  - Verified Playwright responsive viewports (`1280×720` desktop,
    `768×1024` tablet, `360×800` mobile) and confirmed zero horizontal
    overflow (`scrollWidth <= clientWidth`).
- *Choices accepted or overridden from the agent's proposals:*
  - Accepted **D-03** (`result` is required on Actions Taken), **D-06**
    (mandatory `expectedVersion` on status PATCH — adapting only Lab 3
    `staff-ticket-detail.api.test.ts` — while keeping `expectedVersion`
    optional on owner/priority PATCH for Lab 3 compatibility), and
    **D-08** (`Active` status group excludes `Resolved`, `Closed`, and
    `Cancelled`).
  - Enforced a strict GitHub workflow rule: every single issue (#1–#12)
    must be delivered on its own `feature/lab4-*` branch via a Pull
    Request targeting `lab4-staging` (and finally `lab4-staging` →
    `main`) with peer reviewer `ClemDelGh`, tracked on GitHub Kanban
    Project #5, without self-approving or self-merging PRs.

## 5. My Reflection

### 5.1 Specification agent (Claude)

**What worked well.**
- Giving the agent the real project, not only the handout, led to
  specifications tied to the existing code: it found three defects that
  Sprint 4 depended on (ignored `itPriority` filter, unused password gate,
  seed without tickets) and the numbering risk of the `count + 1` ticket
  generator.
- It spotted an inconsistency in the handout (rubric items for Actions
  Taken that the model does not support) before it could cost points.
- Turning the acceptance criteria into a test plan with a mechanical
  coverage check exposed a gap (no AC for navigation) that a manual read
  would probably have missed.
- Splitting the work into documents with clear inputs and outputs
  (specification, then API/UI, then tests) kept the three documents
  consistent with each other.

**Limits and risks I saw.**
- The agent wrote the documents from the uploaded files only; it did not
  run the application or the tests, so names such as the session cookie,
  some endpoint paths, and breakpoints were assumptions to be verified.
  It listed them itself when asked, but I still had to check them.
- Its confident, complete-looking output can hide design choices that are
  mine to make (for example whether Result is required). I had to read the
  Assumptions section as decisions to accept or reject, not as facts.
- The handout asks for the specification in my own words; I had to review
  and adapt the text so I can explain every rule during the demonstration.
- Ambiguous instructions (the "ai-spec.md" typo) were resolved by
  interpretation; this worked, but it shows the value of stating the
  assumption in the answer.

**What I would do differently.** Ask the agent earlier to verify its
assumptions against the code before writing the contracts, and ask for the
traceability check from the first draft of the acceptance criteria.

### 5.2 Coding agent (Antigravity)

**What worked well.**
- Having precise `specification.md`, `api-spec.md`, `ui-spec.md`, and
  `tests.md` documents before writing any code let Antigravity execute
  Issues #4–#11 in strict red-to-green TDD order: for each issue, failing
  tests were committed first, then the implementation was written until
  the suite turned green, and finally a PR with `ClemDelGh` as reviewer
  was opened and tracked on the Kanban board.
- Independent verification caught real bugs early:
  - **Ticket numbering collision (`MIG-06`):** Seeding 18 idempotent
    tickets (`TKT-2026-900001`..`TKT-2026-900018`) exposed a collision in
    `generateUniqueTicketNumber` (`count + 1`). Antigravity fixed the
    generator in `server/src/services/ticketNumber.ts` while preserving
    compatibility with the Lab 1 unit test mock.
  - **Merge conflict regression (`server/src/app.ts`):** Resolving a
    GitHub merge conflict between PRs #57 and #59 accidentally dropped
    the `/api/dashboard/*` routes and imports. Running the full server
    regression suite in Issue #11 caught it immediately and restored the
    routes in commit `409fb89`.
  - **WCAG 2.1 AA accessibility (`A11Y-01`):** `@axe-core/playwright`
    detected color-contrast issues on `.btn-outline-secondary` and
    amber/green badges, plus a `label-content-name-mismatch` violation
    caused by redundant `aria-label` attributes on `.metric-card` links.
    All were fixed in `client/src/styles/theme.css`, `StaffDashboard.tsx`,
    and `RequesterDashboard.tsx`.
  - **Client regression guards:** Adding `code: "FORBIDDEN"` to the
    shared `requireRole` middleware broke Lab 3 `authorization.api.test.ts`
    and was immediately reverted to match `api-spec.md` §9; a duplicate
    mount fetch in `MyTickets.tsx` broke Lab 2 `MyTickets.test.tsx` and
    was guarded with a `prevKeyRef` check.

**Limits and risks I saw.**
- Environment quirks still require vigilance: on Windows PowerShell,
  `npm.cmd` / `npx.cmd` had to be used, and `client/tsconfig.json`
  emitted `.js` files next to `.tsx` files during `npm run build`, which
  could shadow `.tsx` modules in Vitest unless cleaned up.
- Parallel PRs touching the same central file (`server/src/app.ts`) can
  silently drop code during manual conflict resolution unless the full
  regression suite is re-run right after merging.

**Automated vs. manual verification.**
- Automated suites verified 130 server tests (Labs 1–4, workflow,
  concurrency, migrations, rollback, authorization, performance smoke),
  53 client tests (Labs 1–4, UI & style), and 17 Lab 4 Playwright tests
  (end-to-end flows, responsive layout checks across 360/768/1280 px, and
  axe-core WCAG 2.1 AA scans) with 12 screenshots captured.
- Manual verification covered peer review of every PR by `ClemDelGh`,
  Kanban state transitions, and visual inspection of the generated
  screenshots for desktop, tablet, mobile, admin, empty, and
  resolution-gate states.

### 5.3 Overall

Splitting Sprint 4 into a **two-agent workflow** — a specification agent
(Claude) to produce coherent, code-grounded contracts and a test plan,
followed by a coding agent (Antigravity) to execute strict TDD per issue
— dramatically improved both speed and traceability compared with ad-hoc
prompting or manual coding. Every requirement (FR-01–FR-20, BR-01–BR-26,
AC-01–AC-35) maps directly to automated tests and to a dedicated PR
reviewed by a peer. For future sprints, I would keep this two-stage
separation and strict TDD discipline, and add an automated CI workflow on
`lab4-staging` so merge-conflict regressions are flagged on GitHub before
merging.
