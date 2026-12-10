import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ActionsTakenSection from "../../src/components/ActionsTakenSection.js";
import type { ActionTaken } from "../../src/types.js";

const sampleAction: ActionTaken = {
  id: 1,
  ticketId: 5,
  actionAt: "2026-12-05T03:15:00.000Z",
  description: "Replaced cable",
  result: "Link restored",
  performedById: 7,
  performedByName: "Alex Thompson",
  performedByRole: "IT_STAFF",
  followUpRequired: true,
  followUpNote: "Check Monday",
  attachmentNotes: null,
  version: 1,
  createdAt: "2026-12-05T03:20:00.000Z",
  updatedAt: "2026-12-05T03:20:00.000Z",
};

describe("Lab 4 Style Rules — Actions Taken (STYLE-03, STYLE-04)", () => {
  it("STYLE-03: Actions Taken section has distinct class and Requester visibility notice", () => {
    const { container } = render(
      <ActionsTakenSection
        ticketId={5}
        ticketStatus="IN_PROGRESS"
        actions={[sampleAction]}
        readOnly={false}
        isEditable={true}
        currentUserName="Alex Thompson"
      />
    );

    expect(container.querySelector(".action-section")).not.toBeNull();
    expect(container.querySelector(".badge-followup")).not.toBeNull();
    expect(screen.getByText(/Visible to the Requester/i)).toBeInTheDocument();
  });

  it("STYLE-04: Performed by field uses .field-readonly and read-only roles have no write controls", () => {
    const { container, rerender } = render(
      <ActionsTakenSection
        ticketId={5}
        ticketStatus="IN_PROGRESS"
        actions={[sampleAction]}
        readOnly={false}
        isEditable={true}
        currentUserName="Alex Thompson"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /add action/i }));
    const readonlyFields = container.querySelectorAll(".field-readonly");
    expect(readonlyFields.length).toBeGreaterThan(0);

    rerender(
      <ActionsTakenSection
        ticketId={5}
        ticketStatus="IN_PROGRESS"
        actions={[sampleAction]}
        readOnly={true}
        isEditable={false}
      />
    );
    expect(screen.queryByRole("button", { name: /add action/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
  });
});
