# Lab 3 — Peer Review Record

## Reviewer Identity

| Field | Value |
|---|---|
| Name | LEPOUTRE Léo |
| Student ID | 69540460045 |
| GitHub username | LeoMin13 |
| Peer reviewers of my PRs | ClemDelGh, ImanolLabarrere, Bptdbr, Matos07 |

## Pull Requests I Submitted (reviewed by peers)

All Lab 3 work was done on one `feature/*` branch per Issue and merged into
`lab3-staging` through a Pull Request, then `lab3-staging` was merged into
`main` at the end of the sprint.

| PR | Branch → Target | Merged | Reviewer | Review Received |
|---|---|---|---|---|
| #29 | `feature/1-spec-and-tests` → `lab3-staging` | 2026-09-18 | ClemDelGh | "Looks good" |
| #31 | `feature/2-user-migration` → `lab3-staging` | 2026-09-19 | ImanolLabarrere | "I am tarpin okay with this commit" |
| #33 | `feature/4-authorization` → `lab3-staging` | 2026-09-19 | ClemDelGh | "Looks Good" |
| #34 | `feature/5-requester-regression` → `lab3-staging` | 2026-10-03 | ImanolLabarrere | Approved — "Je ne comprend RIEN à ce que tu as fait :feu:" |
| #35 | `feature/6-public-comments` → `lab3-staging` | 2026-10-05 | ImanolLabarrere | Approved — "all good (rip prince wally)" |
| #36 | `feature/7-ticket-queue` → `lab3-staging` | 2026-10-06 | ImanolLabarrere | Approved — "Nice !" |
| #37 | `feature/8-ownership-priority` → `lab3-staging` | 2026-10-07 | Bptdbr | Approved — "Ok Perfect" |
| #38 | `feature/9-admin-management` → `lab3-staging` | 2026-10-07 | Bptdbr | Approved — "Seems good to me" |
| #39 | `feature/10-extensions-responsive` → `lab3-staging` | 2026-10-11 | Matos07 | "Very good code ! Requirements reached" |
| #40 | `feature/11-spec-e2e` → `lab3-staging` | 2026-10-16 | Matos07 | Approved — "e2e works fine, good job !" |

Notes: PR #30 (`feature/2-user-migration` → `main`) and PR #32
(`feature/3-authentication` → `main`) were opened against the wrong base
branch and closed without merging; the work was re-targeted to
`lab3-staging` (PR #31 and commit `bc07f38`).

## Pull Requests I Reviewed

I also reviewed and approved my peers' Pull Requests as a collaborator on
their repositories.

| Date | Action | Comment Left |
|---|---|---|
| 2026-11-05 | Approved | "I am VERY impressed by this work" |
| 2026-11-05 | Approved | "Wow what a super code ; I LOVE it 👍" |

![Review given 1](../../artifacts/lab-03/reviews/review-given-1.png)

![Review given 2](../../artifacts/lab-03/reviews/review-given-2.png)

## Detailed Review Findings

Beyond the per-PR reviews, I reviewed the whole application by running it
manually with each role (Requester, IT Staff, Administrator) and by auditing
the implementation against `specification.md`. This surfaced defects that
neither the PR reviews nor the automated tests written at the time had caught.

### Finding 1 — Mandatory password change was not enforced by the backend

**Severity:** High (BR-02 / AC-02). The rule was specified and enforced in
the UI only. A user with `mustChangePassword = true` could still call
protected endpoints directly. **Status: open.** A server-side guard
(`requireNoPendingPasswordChange` in `server/src/app.ts`) has been written
but is not yet applied to the protected routes; the rule is currently
enforced by the client (`RequireAuth` redirects to `/change-password`).
Remaining work: apply the guard to every protected route except
`/api/auth/*` and add an API test asserting `403` until the password is
changed.

### Finding 2 — IT Staff could not post Public Comments

**Severity:** High (authorization matrix §7). The comments route only accepted
the ticket's own Requester. **Fix:** the route now accepts the owning
Requester or any IT Staff/Admin, with the E2E staff flow (E2E-03) posting a
public comment and checking the Requester sees it.

### Finding 3 — Login redirect ignored the role

**Severity:** Medium. Every role landed on `My Tickets` after login.
**Fix:** `HomeRedirect` sends IT Staff/Admin to `/queue` and Requesters to
`/tickets`.

### Finding 4 — "Problem appears resolved" flag did not persist

**Severity:** Medium (FR-06 / AC-11). The confirmation was only local state
and disappeared after a refresh. **Fix:** `problemAppearsResolved` is now
returned by `GET /api/tickets/:id` and shown to both Requester and IT Staff,
without changing the status.

### Finding 5 — Password change gave no confirmation

**Severity:** Low (UI states). **Fix:** a success message is shown before
redirecting to the application; E2E-01 asserts it.

### Finding 6 — Specification drift

The migration description in `specification.md` (§9, migrated Requesters
get a random hashed password and `mustChangePassword = true`) does not match
what was actually done: the seed creates the Lab 3 accounts with known
local-dev passwords and `mustChangePassword = false`. This gap is recorded
here so the specification can be aligned with the implementation.

## Final Verification

Run from `main` after the merge of `lab3-staging`:

```
server: 71/71 passing (17 files)
client: 27/27 passing (13 files)
e2e:    29 passed, 16 skipped (desktop-only functional specs on tablet/mobile), 0 failed
```
