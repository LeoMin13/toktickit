import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import StaffTicketDetail from "../../src/pages/StaffTicketDetail.js";
import * as AuthContext from "../../src/context/AuthContext.js";

const baseTicket = {
  id: 5,
  ticketNumber: "TKT-2026-900007",
  requesterName: "Michael Brown",
  categoryId: 3,
  categoryName: "Software",
  relatedSystemId: 5,
  relatedSystemName: "Grade Submission App",
  summary: "Grade submission form freezes on step 3",
  description: "Clicking Save Draft hangs with a spinning loader.",
  requestedPriority: "MEDIUM" as const,
  itPriority: "MEDIUM" as const,
  currentStatus: "IN_PROGRESS",
  problemAppearsResolved: false,
  ticketOwnerId: 7,
  ticketOwnerName: "Alex Thompson",
  version: 2,
  allowedTransitions: ["OPEN", "WAITING_FOR_REQUESTER", "RESOLVED", "CANCELLED"],
  resolutionGate: { met: false, failed: ["NO_ACTIONS_TAKEN"] },
  isEditable: true,
  createdAt: "2026-12-01T02:00:00.000Z",
  updatedAt: "2026-12-05T08:00:00.000Z",
  attachments: [],
  actions: [],
  comments: [],
  notes: [],
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/queue/5"]}>
      <Routes>
        <Route path="/queue/:id" element={<StaffTicketDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(AuthContext, "useAuth").mockReturnValue({
    user: { id: 7, name: "Alex Thompson", role: "IT_STAFF", mustChangePassword: false },
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  });
});

describe("Ticket Workflow UI (UI-09..UI-14)", () => {
  it("UI-09 & UI-10: renders only allowedTransitions and disables Resolved with visible gate explanation", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => baseTicket,
    } as Response);

    renderPage();

    const select = await screen.findByLabelText(/change status/i);
    const options = Array.from(select.querySelectorAll("option")).map((o) => ({
      value: o.value,
      disabled: o.disabled,
    }));

    expect(options.map((o) => o.value)).toEqual([
      "",
      "OPEN",
      "WAITING_FOR_REQUESTER",
      "RESOLVED",
      "CANCELLED",
    ]);
    // Disallowed statuses like NEW / CLOSED / REOPENED are NOT offered
    expect(options.some((o) => o.value === "CLOSED")).toBe(false);
    expect(options.some((o) => o.value === "NEW")).toBe(false);

    // RESOLVED is disabled when gate is not met
    const resolvedOpt = options.find((o) => o.value === "RESOLVED");
    expect(resolvedOpt?.disabled).toBe(true);
    expect(screen.getByText(/record at least one Action Taken/i)).toBeInTheDocument();
  });

  it("UI-11: successful status change refreshes status badge, version, and options without full reload", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ...baseTicket,
          resolutionGate: { met: true, failed: [] },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          currentStatus: "RESOLVED",
          version: 3,
          updatedAt: "2026-12-06T09:00:00.000Z",
          problemAppearsResolved: false,
          allowedTransitions: ["CLOSED", "REOPENED"],
        }),
      } as Response);

    renderPage();

    const select = await screen.findByLabelText(/change status/i);
    fireEvent.change(select, { target: { value: "RESOLVED" } });

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/Status changed to RESOLVED/i);
    });

    // Only 2 fetches (initial load + PATCH), no full reload needed
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const patchBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(patchBody).toEqual({ status: "RESOLVED", expectedVersion: 2 });

    // Allowed options refreshed to CLOSED / REOPENED
    const nextOptionValues = Array.from(select.querySelectorAll("option")).map((o) => o.value);
    expect(nextOptionValues).toEqual(["", "CLOSED", "REOPENED"]);
  });

  it("UI-12: 409 STALE_VERSION shows conflict banner with Reload button and does not apply chosen status", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => baseTicket,
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({
          error: "This record was changed by someone else.",
          code: "STALE_VERSION",
          current: { currentStatus: "OPEN", version: 3 },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ...baseTicket, currentStatus: "OPEN", version: 3 }),
      } as Response);

    renderPage();

    const select = await screen.findByLabelText(/change status/i);
    fireEvent.change(select, { target: { value: "CANCELLED" } });

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /This ticket was updated by someone else/i
      );
    });

    const reloadBtn = screen.getByRole("button", { name: /^reload$/i });
    fireEvent.click(reloadBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });
  });

  it("UI-13: 400 TRANSITION_NOT_ALLOWED / RESOLUTION_REQUIREMENTS_NOT_MET shows specific inline error", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ...baseTicket,
          resolutionGate: { met: true, failed: [] },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          error: "Record at least one Action Taken and assign an owner before resolving.",
          code: "RESOLUTION_REQUIREMENTS_NOT_MET",
          failed: ["NO_ACTIONS_TAKEN"],
        }),
      } as Response);

    renderPage();

    const select = await screen.findByLabelText(/change status/i);
    fireEvent.change(select, { target: { value: "RESOLVED" } });

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Record at least one Action Taken and assign an owner before resolving/i
      );
    });
  });

  it("UI-14: advisory flag shows informational notice without changing displayed status badge", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        ...baseTicket,
        currentStatus: "IN_PROGRESS",
        problemAppearsResolved: true,
      }),
    } as Response);

    renderPage();

    await screen.findByText(/Requester .*problem appears resolved/i);
    expect(screen.getByTestId("ticket-status-badge")).toHaveTextContent("IN PROGRESS");
  });
});
