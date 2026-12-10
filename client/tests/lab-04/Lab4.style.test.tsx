import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ActionsTakenSection from "../../src/components/ActionsTakenSection.js";
import StaffDashboard from "../../src/pages/StaffDashboard.js";
import * as AuthContext from "../../src/context/AuthContext.js";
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

  it("STYLE-01 & STYLE-02: Dashboards use shared .metric-card class and non-color text cues in badges", async () => {
    vi.spyOn(AuthContext, "useAuth").mockReturnValue({
      user: { id: 7, name: "Alex Thompson", role: "IT_STAFF", mustChangePassword: false },
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
      refresh: vi.fn(),
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        generatedAt: "2026-12-06T09:10:00.000Z",
        metrics: {
          unassigned: { count: 2, drilldown: "/queue?ownerId=unassigned&statusGroup=active" },
          myAssigned: { count: 1, drilldown: "/queue?ownerId=7&statusGroup=active" },
          byStatus: {
            NEW: { count: 1, drilldown: "/queue?currentStatus=NEW" },
            OPEN: { count: 1, drilldown: "/queue?currentStatus=OPEN" },
            IN_PROGRESS: { count: 0, drilldown: "/queue?currentStatus=IN_PROGRESS" },
            WAITING_FOR_REQUESTER: { count: 0, drilldown: "/queue?currentStatus=WAITING_FOR_REQUESTER" },
            REOPENED: { count: 0, drilldown: "/queue?currentStatus=REOPENED" },
          },
          byItPriority: {
            HIGH: { count: 1, drilldown: "/queue?itPriority=HIGH&statusGroup=active" },
            MEDIUM: { count: 1, drilldown: "/queue?itPriority=MEDIUM&statusGroup=active" },
            LOW: { count: 0, drilldown: "/queue?itPriority=LOW&statusGroup=active" },
          },
        },
        urgentTickets: [
          {
            id: 9,
            ticketNumber: "TKT-2026-900001",
            summary: "VPN down",
            currentStatus: "OPEN",
            itPriority: "HIGH",
            ticketOwnerName: null,
            updatedAt: "2026-12-04T02:00:00.000Z",
            drilldown: "/queue/9",
          },
        ],
        recentlyUpdated: [],
        myRecentActions: [
          {
            id: 12,
            ticketId: 9,
            ticketNumber: "TKT-2026-900001",
            actionAt: "2026-12-05T03:15:00.000Z",
            descriptionPreview: "Checked router",
            followUpRequired: true,
            drilldown: "/queue/9",
          },
        ],
      }),
    } as Response);

    const { container } = render(
      <MemoryRouter>
        <StaffDashboard />
      </MemoryRouter>
    );

    await screen.findByText(/Welcome back, Alex/i);
    expect(container.querySelectorAll(".metric-card").length).toBeGreaterThanOrEqual(7);
    expect(container.querySelector(".badge-followup")).toHaveTextContent(/Follow-up/i);
    expect(container.querySelector(".badge-status-open")).toHaveTextContent(/OPEN/i);
  });
});
