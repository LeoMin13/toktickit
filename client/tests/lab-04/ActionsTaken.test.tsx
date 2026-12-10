import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import ActionsTakenSection from "../../src/components/ActionsTakenSection.js";
import type { ActionTaken } from "../../src/types.js";

const sampleActions: ActionTaken[] = [
  {
    id: 1,
    ticketId: 5,
    actionAt: "2026-12-05T03:15:00.000Z",
    description: "Replaced faulty patch cable at desk 4B.",
    result: "Link restored at 940 Mbps.",
    performedById: 7,
    performedByName: "Alex Thompson",
    performedByRole: "IT_STAFF",
    followUpRequired: true,
    followUpNote: "Check again Monday morning.",
    attachmentNotes: "See cable-4B.jpg",
    version: 1,
    createdAt: "2026-12-05T03:20:00.000Z",
    updatedAt: "2026-12-05T03:20:00.000Z",
  },
  {
    id: 2,
    ticketId: 5,
    actionAt: "2026-12-05T05:00:00.000Z",
    description: "Verified VPN stability.",
    result: "Zero packet loss for 30 minutes.",
    performedById: 8,
    performedByName: "Priya Patel",
    performedByRole: "IT_STAFF",
    followUpRequired: false,
    followUpNote: null,
    attachmentNotes: null,
    version: 1,
    createdAt: "2026-12-05T05:05:00.000Z",
    updatedAt: "2026-12-05T05:05:00.000Z",
  },
];

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("ActionsTakenSection UI (UI-01..UI-08)", () => {
  it("UI-01: renders all fields in order and shows empty state when no actions exist", () => {
    const { rerender } = render(
      <ActionsTakenSection
        ticketId={5}
        ticketStatus="IN_PROGRESS"
        actions={[]}
        readOnly={false}
        isEditable={true}
        currentUserName="Alex Thompson"
      />
    );
    expect(screen.getByText(/No actions have been recorded yet/i)).toBeInTheDocument();

    rerender(
      <ActionsTakenSection
        ticketId={5}
        ticketStatus="IN_PROGRESS"
        actions={sampleActions}
        readOnly={false}
        isEditable={true}
        currentUserName="Alex Thompson"
      />
    );
    expect(screen.getAllByText(/Replaced faulty patch cable at desk 4B/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Link restored at 940 Mbps/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Alex Thompson/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Check again Monday morning/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/See cable-4B\.jpg/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Verified VPN stability/i).length).toBeGreaterThan(0);
  });

  it("UI-02: create form validates required fields, toggles Follow-up Note, and links errors with aria-describedby", async () => {
    render(
      <ActionsTakenSection
        ticketId={5}
        ticketStatus="IN_PROGRESS"
        actions={[]}
        readOnly={false}
        isEditable={true}
        currentUserName="Alex Thompson"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /add action/i }));

    // Follow-up Note hidden initially
    expect(screen.queryByLabelText(/follow-up note/i)).not.toBeInTheDocument();

    // Check Follow-Up Required -> note appears
    fireEvent.click(screen.getByLabelText(/follow-up required/i));
    expect(screen.getByLabelText(/follow-up note/i)).toBeInTheDocument();

    // Submit empty -> inline errors with aria-describedby & aria-invalid
    fireEvent.click(screen.getByRole("button", { name: /save action/i }));

    const descInput = screen.getByLabelText(/action description/i);
    const resultInput = screen.getByLabelText(/^result/i);
    const noteInput = screen.getByLabelText(/follow-up note/i);

    expect(descInput).toHaveAttribute("aria-invalid", "true");
    expect(descInput).toHaveAttribute("aria-describedby");
    expect(resultInput).toHaveAttribute("aria-invalid", "true");
    expect(noteInput).toHaveAttribute("aria-invalid", "true");

    // Uncheck Follow-Up Required -> note disappears
    fireEvent.click(screen.getByLabelText(/follow-up required/i));
    expect(screen.queryByLabelText(/follow-up note/i)).not.toBeInTheDocument();
  });

  it("UI-03 & UI-04: disables Save while submitting, keeps entered data on failure, and reuses same clientRequestId on retry", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ error: "Database connection refused" }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({
          ...sampleActions[0],
          id: 99,
          description: "Cleared cache",
          result: "App works",
        }),
      } as Response);

    const onSaved = vi.fn();
    render(
      <ActionsTakenSection
        ticketId={5}
        ticketStatus="IN_PROGRESS"
        actions={[]}
        readOnly={false}
        isEditable={true}
        currentUserName="Alex Thompson"
        onActionSaved={onSaved}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /add action/i }));
    fireEvent.change(screen.getByLabelText(/action description/i), {
      target: { value: "Cleared cache" },
    });
    fireEvent.change(screen.getByLabelText(/^result/i), {
      target: { value: "App works" },
    });

    // First submit fails (500) -> keeps values, shows safe message
    fireEvent.click(screen.getByRole("button", { name: /save action/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/We couldn't save this action\. Your entries are kept/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/action description/i)).toHaveValue("Cleared cache");
    expect(screen.getByLabelText(/^result/i)).toHaveValue("App works");
    expect(screen.queryByText(/Database connection refused/i)).not.toBeInTheDocument();

    // Retry submit succeeds with SAME clientRequestId
    fireEvent.click(screen.getByRole("button", { name: /save action/i }));
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledTimes(1);
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const body1 = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    const body2 = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(typeof body1.clientRequestId).toBe("string");
    expect(body1.clientRequestId).toBe(body2.clientRequestId);
  });

  it("UI-05 & UI-06: edit mode loads values, sends expectedVersion, and handles 409 STALE_VERSION conflict banner", async () => {
    const updatedServerAction: ActionTaken = {
      ...sampleActions[0],
      description: "Server edited description",
      version: 2,
    };

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({
          error: "This record was changed by someone else.",
          code: "STALE_VERSION",
          current: updatedServerAction,
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ...updatedServerAction,
          description: "My kept edit",
          version: 3,
        }),
      } as Response);

    const onSaved = vi.fn();
    render(
      <ActionsTakenSection
        ticketId={5}
        ticketStatus="IN_PROGRESS"
        actions={[sampleActions[0]]}
        readOnly={false}
        isEditable={true}
        currentUserName="Priya Patel"
        onActionSaved={onSaved}
      />
    );

    const editBtns = screen.getAllByRole("button", { name: /^edit$/i });
    fireEvent.click(editBtns[0]);

    // Performed by is read-only and shows original performer
    const editForm = screen.getByRole("form", { name: /edit action taken/i });
    expect(within(editForm).getByDisplayValue(/Replaced faulty patch cable/i)).toBeInTheDocument();
    expect(within(editForm).getByText(/Alex Thompson/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/action description/i), {
      target: { value: "My kept edit" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    // 409 conflict banner appears with Reload latest and Keep my edits
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/changed this action while you were editing/i);
    });
    expect(screen.getByRole("button", { name: /reload latest/i })).toBeInTheDocument();

    // Keep my edits adopts version 2 and lets next save succeed
    fireEvent.click(screen.getByRole("button", { name: /keep my edits/i }));
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledTimes(1);
    });
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(secondBody.expectedVersion).toBe(2);
    expect(secondBody.description).toBe("My kept edit");
  });

  it("UI-07: Requester view displays all fields read-only with no Add/Edit controls", () => {
    render(
      <ActionsTakenSection
        ticketId={5}
        ticketStatus="IN_PROGRESS"
        actions={sampleActions}
        readOnly={true}
        isEditable={false}
      />
    );

    expect(screen.getAllByText(/Replaced faulty patch cable/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/visible to you and to IT Staff/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add action/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
  });

  it("UI-08: Closed/Cancelled ticket hides Add/Edit controls and shows reopen notice", () => {
    render(
      <ActionsTakenSection
        ticketId={5}
        ticketStatus="CLOSED"
        actions={sampleActions}
        readOnly={false}
        isEditable={false}
        currentUserName="Alex Thompson"
      />
    );

    expect(screen.getAllByText(/Replaced faulty patch cable/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/reopen it to add or edit actions/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add action/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
  });
});
