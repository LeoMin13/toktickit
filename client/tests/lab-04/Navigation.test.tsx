import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../../src/App.js";
import * as AuthContext from "../../src/context/AuthContext.js";

function mockRole(role: "REQUESTER" | "IT_STAFF" | "ADMIN") {
  vi.spyOn(AuthContext, "useAuth").mockReturnValue({
    user: { id: 1, name: "Test User", role, mustChangePassword: false },
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(globalThis, "fetch").mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({
      generatedAt: "2026-12-06T09:10:00.000Z",
      metrics: {
        active: { count: 0, drilldown: "/tickets?statusGroup=active" },
        waitingForRequester: { count: 0, drilldown: "/tickets?currentStatus=WAITING_FOR_REQUESTER" },
        resolved: { count: 0, drilldown: "/tickets?currentStatus=RESOLVED" },
        closed: { count: 0, drilldown: "/tickets?currentStatus=CLOSED" },
        unassigned: { count: 0, drilldown: "/queue?ownerId=unassigned&statusGroup=active" },
        myAssigned: { count: 0, drilldown: "/queue?ownerId=1&statusGroup=active" },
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
      viewAllDrilldown: "/tickets",
    }),
  } as Response);
});

describe("Role-Aware Navigation & Home Redirect (UI-24)", () => {
  it("Requester sees Dashboard, My Tickets, Create Ticket; / redirects to /dashboard with aria-current=page", async () => {
    mockRole("REQUESTER");
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    const nav = await screen.findByRole("navigation", { name: /main navigation/i });
    const dashLink = within(nav).getByRole("link", { name: /^Dashboard$/i });
    expect(dashLink).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: /^My Tickets$/i })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: /^Create Ticket$/i })).toBeInTheDocument();
    expect(within(nav).queryByRole("link", { name: /^My Queue$/i })).not.toBeInTheDocument();
    expect(within(nav).queryByRole("link", { name: /^Users$/i })).not.toBeInTheDocument();
  });

  it("IT Staff sees Dashboard and My Queue only", async () => {
    mockRole("IT_STAFF");
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    const dashLink = await screen.findByRole("link", { name: /^Dashboard$/i });
    expect(dashLink).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /^My Queue$/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Users$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^My Tickets$/i })).not.toBeInTheDocument();
  });

  it("Admin sees Dashboard, My Queue, and Users", async () => {
    mockRole("ADMIN");
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    const dashLink = await screen.findByRole("link", { name: /^Dashboard$/i });
    expect(dashLink).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /^My Queue$/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Users$/i })).toBeInTheDocument();
  });
});
