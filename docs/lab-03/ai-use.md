# Lab 3 — AI Use and Reflection

I used Claude (Anthropic) through the Claude web interface as both the
specification agent and the coding agent for the whole sprint. No separate
"thinking level" setting applies to this interface.

## Selected Key Prompts

| Prompt Name | Actual Prompt Text |
|---|---|
| Plan the Sprint | "Tell me exactly what is expected in this lab, then split it into Issues the same way as Labs 1 and 2." |
| Draft Engineering Contract | "Write the Issue 1 documents (specification, ui-spec, api-spec, tests plan). Stay concise and go straight to the point, and give me the git commands to respect the workflow." |
| Migrate to Real Users | "Give me everything to change for Issue 2: the User model with hashed passwords, the idempotent seed, and tests I can run to verify it." (followed by the raw Prisma `P3018` migration error, asking for the cause and a clean recovery) |
| Authentication and Authorization | "Implement login, logout, current user and mandatory password change with sessions, then a generic `requireRole` middleware that is unit-tested on its own." |
| Migrate Lab 2 Without Regression | "Move all Lab 2 Requester routes and screens off the Development Requester selector." (later: "Generate the entire app.ts file, I think something went wrong in it.") |
| IT Staff Workflow | "Implement the Staff queue, ownership, IT Priority, the status transition matrix and Internal Notes, with API tests for each rule." |
| Administrator Safety Rules | "Implement user management, including duplicate-email rejection, no self-deactivation and never removing the last active Administrator." |
| Diagnose From Raw Output | Pasted raw Vitest, Playwright, Prisma or browser output after a failed run and asked for the root cause and the exact fix, repeated across many rounds. |
| Audit Before Validating | "Is there anything left to verify, fix, improve or redo more cleanly before I validate definitively?" |

## My Reflection

**Specification agent.** I used the agent to turn the stakeholder request
into the four contract documents: numbered business rules, an authorization
matrix, a status transition matrix and traceable acceptance criteria. This
worked well because the matrices became the source of truth for the code and
for the tests, and the contract existed before any implementation. The
weakness is that a generated specification can describe things that never
happened. An end-of-sprint audit found gaps between the specification and the
implementation, such as a mandatory-password-change rule that was specified
but never enforced by the backend, and a migration description that did not
match what I actually did.

**Coding agent.** Working one Issue at a time with a clear branch and a
run-and-report loop kept the changes reviewable. The agent was fastest at
boilerplate and at diagnosing pasted error output. It also made real mistakes:
it left out routes and middleware it had said it added, it forgot to wire
helpers into the app, and its first test selectors matched the wrong element.
I caught most of these by running the application myself rather than trusting
a green test run. Manual testing found that IT Staff could not post public
comments, that the login redirect ignored the role, that the "problem appears
resolved" flag did not persist after a refresh, and that a password change
gave no confirmation. None of these were caught by the tests written at the
time.

The main lesson is that "all tests pass" and "the feature works" are
different claims. I treated every generated change as a draft to run, read
and challenge, and I ended with an explicit audit of the work against the
requirements instead of accepting that it was done.
