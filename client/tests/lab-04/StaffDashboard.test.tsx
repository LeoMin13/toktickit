import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import StaffDashboard from "../../src/pages/StaffDashboard.js";
import * as AuthContext from "../../src/context/AuthContext.js";

const sampleStaffData = {
  generatedAt: "2026-12-06T09:10:00.000Z",
  metrics: {
    unassigned: { count: 4, drilldown: "/queue?ownerId=unassigned&statusGroup=active" },
    myAssigned: { count: 6, drilldown: "/queue?ownerId=7&statusGroup=active" },
    byStatus: {
      NEW: { count: 2, drilldown: "/queue?currentStatus=NEW" },
      OPEN: { count: 3, drilldown: "/queue?currentStatus=OPEN" },
      IN_PROGRESS: { count: 4, drilldown: "/queue?currentStatus=IN_PROGRESS" },
      WAITING_FOR_REQUESTER: { count: 2, drilldown: "/queue?currentStatus=WAITING_FOR_REQUESTER" },
      REOPENED: { count: 1, drilldown: "/queue?currentStatus=REOPENED" },
    },
    byItPriority: {
      HIGH: { count: 3, drilldown: "/queue?itPriority=HIGH&statusGroup=active" },
      MEDIUM: { count: 5, drilldown: "/queue?itPriority=MEDIUM&statusGroup=active" },
      LOW: { count: 4, drilldown: "/queue?itPriority=LOW&statusGroup=active" },
    },
  },
  urgentTickets: [
    {
      id: 9,
      ticketNumber: "TKT-2026-900001",
      summary: "VPN disconnects every 10 minutes",
      currentStatus: "NEW",
      itPriority: "HIGH",
      ticketOwnerName: null,
      updatedAt: "2026-12-04T02:00:00.000Z",
      drilldown: "/queue/9",
    },
  ],
  recentlyUpdated: [
    {
      id: 5,
      ticketNumber: "TKT-2026-900006",
      summary: "Laptop docking station drops display",
      currentStatus: "IN_PROGRESS",
      itPriority: "HIGH",
      ticketOwnerName: "Alex Thompson",
      updatedAt: "2026-12-06T08:55:00.000Z",
      drilldown: "/queue/5",
    },
  ],
  myRecentActions: [
    {
      id: 12,
      ticketId: 5,
      ticketNumber: "TKT-2026-900006",
      actionAt: "2026-12-05T03:15:00.000Z",
      descriptionPreview: "Replaced faulty cable at desk 4B.",
      followUpRequired: true,
      drilldown: "/queue/5",
    },
  ],
};

function mockUser(role: "IT_STAFF" | "ADMIN" = "IT_STAFF") {
  vi.spyOn(AuthContext, "useAuth").mockReturnValue({
    user: {
      id: role === "ADMIN" ? 1 : 7,
      name: role === "ADMIN" ? "System Administrator" : "Alex Thompson",
      role,
      mustChangePassword: false,
    },
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("StaffDashboard UI (UI-15..UI-20)", () => {
  it("UI-15 & UI-16: renders status cards, Unassigned, priority links, and lists with drilldown links", async () => {
    mockUser("IT_STAFF");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => sampleStaffData,
    } as Response);

    render(
      <MemoryRouter>
        <StaffDashboard />
      </MemoryRouter>
    );

    await screen.findByText(/Welcome back, Alex/i);

    // Status + Unassigned + Priority links with accessible names
    expect(screen.getByRole("link", { name: /Unassigned.*4/i })).toHaveAttribute(
      "href",
      "/queue?ownerId=unassigned&statusGroup=active"
    );
    expect(screen.getByRole("link", { name: /My Assigned.*6/i })).toHaveAttribute(
      "href",
      "/queue?ownerId=7&statusGroup=active"
    );
    expect(screen.getByRole("link", { name: /Reopened.*1/i })).toHaveAttribute(
      "href",
      "/queue?currentStatus=REOPENED"
    );
    expect(screen.getByRole("link", { name: /High.*3/i })).toHaveAttribute(
      "href",
      "/queue?itPriority=HIGH&statusGroup=active"
    );

    // Lists
    expect(screen.getByText(/VPN disconnects every 10 minutes/i)).toBeInTheDocument();
    expect(screen.getByText(/Laptop docking station drops display/i)).toBeInTheDocument();
    expect(screen.getByText(/Replaced faulty cable at desk 4B/i)).toBeInTheDocument();
    expect(screen.getByText(/Follow-up/i)).toBeInTheDocument();
  });

  it("UI-17: shows loading status text while fetching", () => {
    mockUser("IT_STAFF");
    vi.spyOn(globalThis, "fetch").mockReturnValueOnce(new Promise(() => {}) as never);

    render(
      <MemoryRouter>
        <StaffDashboard />
      </MemoryRouter>
    );
    expect(screen.getByRole("status")).toHaveTextContent(/Loading dashboard/i);
  });

  it("UI-18: renders all-zero empty state gracefully with empty-list messages", async () => {
    mockUser("IT_STAFF");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        generatedAt: "2026-12-06T09:10:00.000Z",
        metrics: {
          unassigned: { count: 0, drilldown: "/queue?ownerId=unassigned&statusGroup=active" },
          myAssigned: { count: 0, drilldown: "/queue?ownerId=7&statusGroup=active" },
          byStatus: {
            NEW: { count: 0, drilldown: "/queue?currentStatus=NEW" },
            OPEN: { count: 0, drilldown: "/queue?currentStatus=OPEN" },
            IN_PROGRESS: { count: 0, drilldown: "/queue?currentStatus=IN_PROGRESS" },
            WAITING_FOR_REQUESTER: { count: 0, drilldown: "/queue?currentStatus=WAITING_FOR_REQUESTER" },
            REOPENED: { count: 0, drilldown: "/queue?currentStatus=REOPENED" },
          },
          byItPriority: {
            HIGH: { count: 0, drilldown: "/queue?itPriority=HIGH&statusGroup=active" },
            MEDIUM: { count: 0, drilldown: "/queue?itPriority=MEDIUM&statusGroup=active" },
            LOW: { count: 0, drilldown: "/queue?itPriority=LOW&statusGroup=active" },
          },
        },
        urgentTickets: [],
        recentlyUpdated: [],
        myRecentActions: [],
      }),
    } as Response);

    render(
      <MemoryRouter>
        <StaffDashboard />
      </MemoryRouter>
    );

    const emptyMsgs = await screen.findAllByText(/No tickets need attention right now/i);
    expect(emptyMsgs.length).toBeGreaterThan(0);
    expect(screen.getByText(/You have not recorded any actions yet/i)).toBeInTheDocument();
  });

  it("UI-19: handles 403 forbidden and 500 failure with working Retry button", async () => {
    mockUser("IT_STAFF");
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
        json: async () => sampleStaffData,
      } as Response);

    render(
      <MemoryRouter>
        <StaffDashboard />
      </MemoryRouter>
    );

    await screen.findByText(/We couldn't load the dashboard/i);
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Alex/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("UI-19b: shows forbidden state on 403", async () => {
    mockUser("IT_STAFF");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ error: "Forbidden" }),
    } as Response);

    render(
      <MemoryRouter>
        <StaffDashboard />
      </MemoryRouter>
    );

    await screen.findByText(/You do not have access to this dashboard/i);
  });

  it("UI-20: renders User accounts card only for Admin, not for IT Staff", async () => {
    mockUser("IT_STAFF");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => sampleStaffData,
    } as Response);

    const { unmount } = render(
      <MemoryRouter>
        <StaffDashboard />
      </MemoryRouter>
    );
    await screen.findByText(/Welcome back, Alex/i);
    expect(screen.queryByText(/User accounts/i)).not.toBeInTheDocument();
    unmount();

    mockUser("ADMIN");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        ...sampleStaffData,
        userCounts: {
          REQUESTER: 4,
          IT_STAFF: 3,
          ADMIN: 1,
          inactive: 2,
          drilldown: "/admin/users",
        },
      }),
    } as Response);

    render(
      <MemoryRouter>
        <StaffDashboard />
      </MemoryRouter>
    );
    await screen.findByText(/User accounts/i);
    expect(screen.getByRole("link", { name: /User accounts/i })).toHaveAttribute(
      "href",
      "/admin/users"
    );
  });
});
