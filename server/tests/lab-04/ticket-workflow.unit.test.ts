import { describe, it, expect } from "vitest";
import {
  ALL_TICKET_STATUSES,
  isTransitionAllowed,
  getAllowedTransitions,
  evaluateResolutionGate,
  isTicketEditable,
} from "../../src/services/statusTransitions.js";

describe("Ticket Workflow Unit Tests (UNIT-01, UNIT-03)", () => {
  it("UNIT-01: checks all 64 (from, to) pairs against the Lab 4 transition matrix", () => {
    const expected: Record<string, string[]> = {
      NEW: ["OPEN", "IN_PROGRESS", "CANCELLED"],
      OPEN: ["IN_PROGRESS", "WAITING_FOR_REQUESTER", "CANCELLED"],
      IN_PROGRESS: ["OPEN", "WAITING_FOR_REQUESTER", "RESOLVED", "CANCELLED"],
      WAITING_FOR_REQUESTER: ["OPEN", "IN_PROGRESS", "RESOLVED", "CANCELLED"],
      RESOLVED: ["CLOSED", "REOPENED"],
      CLOSED: ["REOPENED"],
      REOPENED: ["OPEN", "IN_PROGRESS", "WAITING_FOR_REQUESTER", "CANCELLED"],
      CANCELLED: ["REOPENED"],
    };

    expect(ALL_TICKET_STATUSES).toHaveLength(8);

    let checked = 0;
    for (const from of ALL_TICKET_STATUSES) {
      expect(getAllowedTransitions(from)).toEqual(expected[from]);
      for (const to of ALL_TICKET_STATUSES) {
        checked++;
        const allowed = expected[from].includes(to);
        expect(isTransitionAllowed(from, to)).toBe(allowed);
        if (from === to) {
          expect(isTransitionAllowed(from, to)).toBe(false);
        }
        if (to === "NEW") {
          expect(isTransitionAllowed(from, to)).toBe(false);
        }
      }
    }
    expect(checked).toBe(64);
  });

  it("UNIT-03: evaluates resolution gate combinations accurately", () => {
    const activeStaff = { isActive: true, role: "IT_STAFF" };
    const activeAdmin = { isActive: true, role: "ADMIN" };
    const inactiveStaff = { isActive: false, role: "IT_STAFF" };
    const requester = { isActive: true, role: "REQUESTER" };

    expect(evaluateResolutionGate(0, null)).toEqual({
      met: false,
      failed: ["NO_ACTIONS_TAKEN", "NO_ACTIVE_OWNER"],
    });
    expect(evaluateResolutionGate(0, activeStaff)).toEqual({
      met: false,
      failed: ["NO_ACTIONS_TAKEN"],
    });
    expect(evaluateResolutionGate(2, null)).toEqual({
      met: false,
      failed: ["NO_ACTIVE_OWNER"],
    });
    expect(evaluateResolutionGate(1, inactiveStaff)).toEqual({
      met: false,
      failed: ["NO_ACTIVE_OWNER"],
    });
    expect(evaluateResolutionGate(1, requester)).toEqual({
      met: false,
      failed: ["NO_ACTIVE_OWNER"],
    });
    expect(evaluateResolutionGate(1, activeStaff)).toEqual({
      met: true,
      failed: [],
    });
    expect(evaluateResolutionGate(3, activeAdmin)).toEqual({
      met: true,
      failed: [],
    });
  });

  it("marks CLOSED and CANCELLED as non-editable and all other statuses as editable", () => {
    for (const s of ALL_TICKET_STATUSES) {
      expect(isTicketEditable(s)).toBe(s !== "CLOSED" && s !== "CANCELLED");
    }
  });
});
