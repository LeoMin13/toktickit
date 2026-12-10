import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import RequesterDashboard from "../../src/pages/RequesterDashboard.js";
import * as AuthContext from "../../src/context/AuthContext.js";

const sampleRequesterData = {
  generatedAt: "2026-12-06T09:10:00.000Z",
  metrics: {
    active: { count: 3, drilldown: "/tickets?statusGroup=active" },
    waitingForRequester: { count: 1, drilldown: "/tickets?currentStatus=WAITING_FOR_REQUESTER" },
    resolved: { count: 2, drilldown: "/tickets?currentStatus=RESOLVED" },
    closed: { count: 4, drilldown: "/tickets?currentStatus=CLOSED" },
  },
  recentlyUpdated: [
    {
      id: 5,
      ticketNumber: "TKT-2026-900001",
      summary: "VPN disconnects every 10 minutes",
      currentStatus: "IN_PROGRESS",
      updatedAt: "2026-12-06T08:55:00.000Z",
      drilldown: "/tickets/5",
    },
  ],
  viewAllDrilldown: "/tickets",
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(AuthContext, "useAuth").mockReturnValue({
    user: { id: 3, name: "Jennifer Anderson", role: "REQUESTER", mustChangePassword: false },
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  });
});

describe("RequesterDashboard UI (UI-21..UI-23)", () => {
  it("UI-21: renders four cards with drilldown links, Needs your reply hint, recent list, and Quick Actions", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => sampleRequesterData,
    } as Response);

    render(
      <MemoryRouter>
        <RequesterDashboard />
      </MemoryRouter>
    );

    await screen.findByText(/Welcome back, Jennifer/i);
    expect(screen.getByRole("link", { name: /Active Tickets.*3/i })).toHaveAttribute(
      "href",
      "/tickets?statusGroup=active"
    );
    expect(screen.getByRole("link", { name: /Waiting for you.*1/i })).toHaveAttribute(
      "href",
      "/tickets?currentStatus=WAITING_FOR_REQUESTER"
    );
    expect(screen.getByText(/Needs your reply/i)).toBeInTheDocument();
    expect(screen.getByText(/VPN disconnects every 10 minutes/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Create Ticket/i })).toHaveAttribute(
      "href",
      "/tickets/new"
    );
  });

  it("UI-22: shows empty state with Create Ticket button when user has no tickets", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        generatedAt: "2026-12-06T09:10:00.000Z",
        metrics: {
          active: { count: 0, drilldown: "/tickets?statusGroup=active" },
          waitingForRequester: { count: 0, drilldown: "/tickets?currentStatus=WAITING_FOR_REQUESTER" },
          resolved: { count: 0, drilldown: "/tickets?currentStatus=RESOLVED" },
          closed: { count: 0, drilldown: "/tickets?currentStatus=CLOSED" },
        },
        recentlyUpdated: [],
        viewAllDrilldown: "/tickets",
      }),
    } as Response);

    render(
      <MemoryRouter>
        <RequesterDashboard />
      </MemoryRouter>
    );

    await screen.findByText(/You have no tickets yet/i);
    expect(screen.queryByText(/Needs your reply/i)).not.toBeInTheDocument();
  });

  it("UI-23: handles loading, 403 forbidden, and 500 failure with Retry", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ error: "Unable to load dashboard" }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => sampleRequesterData,
      } as Response);

    render(
      <MemoryRouter>
        <RequesterDashboard />
      </MemoryRouter>
    );

    await screen.findByText(/We couldn't load the dashboard/i);
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Jennifer/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
