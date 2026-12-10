import { describe, it, expect } from "vitest";
import {
  isValidClientRequestId,
  validateActionCreateInput,
  validateActionPatchInput,
} from "../../src/services/actionsTaken.js";

describe("Actions Taken Unit Tests (UNIT-02, UNIT-05)", () => {
  const fixedNow = new Date("2026-12-06T10:00:00.000Z");

  it("UNIT-02: validates description, result, actionAt future limit, follow-up rules, and attachmentNotes", () => {
    // Blank description & result
    const blank = validateActionCreateInput(
      { description: "   ", result: "" },
      fixedNow
    );
    expect(blank.ok).toBe(false);
    if (!blank.ok) {
      expect(blank.fields.description).toBeDefined();
      expect(blank.fields.result).toBeDefined();
    }

    // Oversized description & result (> 2000 chars)
    const oversized = validateActionCreateInput(
      { description: "a".repeat(2001), result: "b".repeat(2001) },
      fixedNow
    );
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) {
      expect(oversized.fields.description).toBeDefined();
      expect(oversized.fields.result).toBeDefined();
    }

    // actionAt > now + 5 min rejected; <= now + 5 min accepted
    const tooFuture = validateActionCreateInput(
      {
        description: "Checked cable",
        result: "OK",
        actionAt: new Date(fixedNow.getTime() + 6 * 60 * 1000).toISOString(),
      },
      fixedNow
    );
    expect(tooFuture.ok).toBe(false);
    if (!tooFuture.ok) {
      expect(tooFuture.fields.actionAt).toBeDefined();
    }

    const withinSkew = validateActionCreateInput(
      {
        description: "Checked cable",
        result: "OK",
        actionAt: new Date(fixedNow.getTime() + 4 * 60 * 1000).toISOString(),
      },
      fixedNow
    );
    expect(withinSkew.ok).toBe(true);

    // followUpRequired = true without note -> error
    const missingNote = validateActionCreateInput(
      {
        description: "Checked cable",
        result: "OK",
        followUpRequired: true,
        followUpNote: "   ",
      },
      fixedNow
    );
    expect(missingNote.ok).toBe(false);
    if (!missingNote.ok) {
      expect(missingNote.fields.followUpNote).toBeDefined();
    }

    // followUpRequired = false with note -> nulled (BR-06)
    const falseWithNote = validateActionCreateInput(
      {
        description: "  Checked cable  ",
        result: "  Restored  ",
        followUpRequired: false,
        followUpNote: "Should be dropped",
        attachmentNotes: "   ",
      },
      fixedNow
    );
    expect(falseWithNote.ok).toBe(true);
    if (falseWithNote.ok) {
      expect(falseWithNote.data.description).toBe("Checked cable");
      expect(falseWithNote.data.result).toBe("Restored");
      expect(falseWithNote.data.followUpNote).toBeNull();
      expect(falseWithNote.data.attachmentNotes).toBeNull();
    }

    // Patch validation on merged result: setting followUpRequired=true without note fails
    const existing = {
      actionAt: new Date("2026-12-06T09:00:00.000Z"),
      description: "Initial",
      result: "Done",
      followUpRequired: false,
      followUpNote: null,
      attachmentNotes: null,
    };
    const badPatch = validateActionPatchInput(
      { expectedVersion: 1, followUpRequired: true },
      existing,
      fixedNow
    );
    expect(badPatch.ok).toBe(false);
    if (!badPatch.ok) {
      expect(badPatch.fields.followUpNote).toBeDefined();
    }
  });

  it("UNIT-05: validates clientRequestId format (8-64 chars, [A-Za-z0-9_-])", () => {
    expect(isValidClientRequestId("req_12345678")).toBe(true);
    expect(isValidClientRequestId("a".repeat(64))).toBe(true);
    expect(isValidClientRequestId("A-Z_0-9_ab")).toBe(true);

    expect(isValidClientRequestId("short77")).toBe(false);
    expect(isValidClientRequestId("a".repeat(65))).toBe(false);
    expect(isValidClientRequestId("invalid space 123")).toBe(false);
    expect(isValidClientRequestId("invalid@char!123")).toBe(false);
    expect(isValidClientRequestId(12345678)).toBe(false);
  });
});
