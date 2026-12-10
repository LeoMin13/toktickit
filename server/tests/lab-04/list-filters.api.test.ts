import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";

let requesterAgent: ReturnType<typeof request.agent>;
let staffAgent: ReturnType<typeof request.agent>;

beforeAll(async () => {
  requesterAgent = request.agent(app);
  await requesterAgent.post("/api/auth/login").send({
    email: "jennifer.anderson@example.com",
    password: "Requester123!",
  });

  staffAgent = request.agent(app);
  await staffAgent.post("/api/auth/login").send({
    email: "alex.thompson@tiktockit.com",
    password: "Staff123!",
  });
});

function drilldownToApiPath(drilldown: string): string {
  if (drilldown.startsWith("/tickets")) {
    return `/api${drilldown}`;
  }
  if (drilldown.startsWith("/queue")) {
    return `/api/staff/tickets${drilldown.slice("/queue".length)}`;
  }
  throw new Error(`Unexpected drilldown route: ${drilldown}`);
}

describe("List Filters & Drill-Down Parity (API-32, API-33)", () => {
  it("API-32: every Requester and Staff dashboard card count equals its drill-down pagination.totalItems", async () => {
    const reqDash = await requesterAgent.get("/api/dashboard/requester");
    expect(reqDash.status).toBe(200);

    for (const card of Object.values(reqDash.body.metrics) as Array<{
      count: number;
      drilldown: string;
    }>) {
      const listRes = await requesterAgent.get(drilldownToApiPath(card.drilldown));
      expect(listRes.status).toBe(200);
      expect(listRes.body.pagination.totalItems).toBe(card.count);
    }

    const staffDash = await staffAgent.get("/api/dashboard/staff");
    expect(staffDash.status).toBe(200);

    const staffCards: Array<{ count: number; drilldown: string }> = [
      staffDash.body.metrics.unassigned,
      staffDash.body.metrics.myAssigned,
      ...Object.values(staffDash.body.metrics.byStatus as Record<string, any>),
      ...Object.values(staffDash.body.metrics.byItPriority as Record<string, any>),
    ];

    for (const card of staffCards) {
      const listRes = await staffAgent.get(drilldownToApiPath(card.drilldown));
      expect(listRes.status).toBe(200);
      expect(listRes.body.pagination.totalItems).toBe(card.count);
    }
  });

  it("API-33: validates statusGroup and itPriority, applies effective priority and AND combinations", async () => {
    // Invalid statusGroup -> 400
    const badReqGroup = await requesterAgent.get("/api/tickets?statusGroup=closed");
    expect(badReqGroup.status).toBe(400);
    expect(badReqGroup.body.code).toBe("VALIDATION_FAILED");
    expect(badReqGroup.body.field).toBe("statusGroup");

    const badStaffGroup = await staffAgent.get("/api/staff/tickets?statusGroup=invalid");
    expect(badStaffGroup.status).toBe(400);
    expect(badStaffGroup.body.field).toBe("statusGroup");

    // Invalid itPriority -> 400
    const badPrio = await staffAgent.get("/api/staff/tickets?itPriority=CRITICAL");
    expect(badPrio.status).toBe(400);
    expect(badPrio.body.field).toBe("itPriority");

    // Combination: statusGroup=active AND currentStatus=CLOSED -> 0 items
    const impossible = await staffAgent.get(
      "/api/staff/tickets?statusGroup=active&currentStatus=CLOSED"
    );
    expect(impossible.status).toBe(200);
    expect(impossible.body.pagination.totalItems).toBe(0);

    // Effective IT priority includes legacy ticket TKT-2026-900003 (itPriority=null, requestedPriority=HIGH)
    const highList = await staffAgent.get(
      "/api/staff/tickets?itPriority=HIGH&statusGroup=active&pageSize=50"
    );
    expect(highList.status).toBe(200);
    const numbers = highList.body.data.map((t: any) => t.ticketNumber);
    expect(numbers).toContain("TKT-2026-900003");
  });
});
