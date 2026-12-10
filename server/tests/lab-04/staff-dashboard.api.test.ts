import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import type { RequestedPriority, TicketStatus } from "@prisma/client";
import { app } from "../../src/app.js";
import { getPrisma } from "../../src/prisma.js";
import {
  isActiveStatus,
  getEffectiveItPriority,
  truncateDescriptionPreview,
} from "../../src/services/dashboards.js";

const ACTIVE_STATUSES: TicketStatus[] = [
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_REQUESTER",
  "REOPENED",
];

let alexAgent: ReturnType<typeof request.agent>;
let chrisAgent: ReturnType<typeof request.agent>;
let adminAgent: ReturnType<typeof request.agent>;
let requesterAgent: ReturnType<typeof request.agent>;
let alexId: number;
let chrisId: number;

beforeAll(async () => {
  const prisma = getPrisma();

  alexAgent = request.agent(app);
  await alexAgent.post("/api/auth/login").send({
    email: "alex.thompson@tiktockit.com",
    password: "Staff123!",
  });

  chrisAgent = request.agent(app);
  await chrisAgent.post("/api/auth/login").send({
    email: "chris.nguyen@tiktockit.com",
    password: "Staff123!",
  });

  adminAgent = request.agent(app);
  await adminAgent.post("/api/auth/login").send({
    email: "admin@tiktockit.com",
    password: "Admin123!",
  });

  requesterAgent = request.agent(app);
  await requesterAgent.post("/api/auth/login").send({
    email: "jennifer.anderson@example.com",
    password: "Requester123!",
  });

  const [alex, chris] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "alex.thompson@tiktockit.com" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "chris.nguyen@tiktockit.com" } }),
  ]);
  alexId = alex.id;
  chrisId = chris.id;
});

describe("Dashboard Helpers Unit Tests (UNIT-04, UNIT-06)", () => {
  it("UNIT-04: effective IT priority falls back to requestedPriority; active excludes Resolved/Closed/Cancelled", () => {
    expect(getEffectiveItPriority({ itPriority: "HIGH", requestedPriority: "LOW" })).toBe("HIGH");
    expect(getEffectiveItPriority({ itPriority: null, requestedPriority: "HIGH" })).toBe("HIGH");

    for (const s of ACTIVE_STATUSES) {
      expect(isActiveStatus(s)).toBe(true);
    }
    expect(isActiveStatus("RESOLVED")).toBe(false);
    expect(isActiveStatus("CLOSED")).toBe(false);
    expect(isActiveStatus("CANCELLED")).toBe(false);
  });

  it("UNIT-06: truncateDescriptionPreview keeps short text and cuts >120 chars to 120", () => {
    expect(truncateDescriptionPreview("Short text")).toBe("Short text");
    expect(truncateDescriptionPreview("a".repeat(120))).toHaveLength(120);
    expect(truncateDescriptionPreview("b".repeat(200))).toBe("b".repeat(120));
  });
});

describe("Staff & Admin Dashboard API (API-25..API-31)", () => {
  it("API-25: metrics SD-01..SD-04 equal independent DB queries", async () => {
    const prisma = getPrisma();
    const res = await alexAgent.get("/api/dashboard/staff");
    expect(res.status).toBe(200);

    const [
      unassigned,
      myAssigned,
      newCount,
      openCount,
      inProgressCount,
      waitingCount,
      reopenedCount,
      highCount,
      mediumCount,
      lowCount,
    ] = await Promise.all([
      prisma.ticket.count({
        where: { ticketOwnerId: null, currentStatus: { in: ACTIVE_STATUSES } },
      }),
      prisma.ticket.count({
        where: { ticketOwnerId: alexId, currentStatus: { in: ACTIVE_STATUSES } },
      }),
      prisma.ticket.count({ where: { currentStatus: "NEW" } }),
      prisma.ticket.count({ where: { currentStatus: "OPEN" } }),
      prisma.ticket.count({ where: { currentStatus: "IN_PROGRESS" } }),
      prisma.ticket.count({ where: { currentStatus: "WAITING_FOR_REQUESTER" } }),
      prisma.ticket.count({ where: { currentStatus: "REOPENED" } }),
      ...(["HIGH", "MEDIUM", "LOW"] as RequestedPriority[]).map((p) =>
        prisma.ticket.count({
          where: {
            currentStatus: { in: ACTIVE_STATUSES },
            OR: [{ itPriority: p }, { AND: [{ itPriority: null }, { requestedPriority: p }] }],
          },
        })
      ),
    ]);

    expect(res.body.metrics.unassigned.count).toBe(unassigned);
    expect(res.body.metrics.myAssigned.count).toBe(myAssigned);
    expect(res.body.metrics.myAssigned.drilldown).toBe(
      `/queue?ownerId=${alexId}&statusGroup=active`
    );
    expect(res.body.metrics.byStatus.NEW.count).toBe(newCount);
    expect(res.body.metrics.byStatus.OPEN.count).toBe(openCount);
    expect(res.body.metrics.byStatus.IN_PROGRESS.count).toBe(inProgressCount);
    expect(res.body.metrics.byStatus.WAITING_FOR_REQUESTER.count).toBe(waitingCount);
    expect(res.body.metrics.byStatus.REOPENED.count).toBe(reopenedCount);
    expect(res.body.metrics.byItPriority.HIGH.count).toBe(highCount);
    expect(res.body.metrics.byItPriority.MEDIUM.count).toBe(mediumCount);
    expect(res.body.metrics.byItPriority.LOW.count).toBe(lowCount);
  });

  it("API-26: urgentTickets returns <= 5 active effective-HIGH tickets ordered by updatedAt ASC", async () => {
    const prisma = getPrisma();
    const res = await alexAgent.get("/api/dashboard/staff");
    expect(res.status).toBe(200);

    const expected = await prisma.ticket.findMany({
      where: {
        currentStatus: { in: ACTIVE_STATUSES },
        OR: [{ itPriority: "HIGH" }, { AND: [{ itPriority: null }, { requestedPriority: "HIGH" }] }],
      },
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: 5,
      select: { id: true },
    });

    expect(res.body.urgentTickets.length).toBeLessThanOrEqual(5);
    expect(res.body.urgentTickets.map((t: any) => t.id)).toEqual(expected.map((t) => t.id));
    for (const item of res.body.urgentTickets) {
      expect(item.itPriority).toBe("HIGH");
      expect(item.drilldown).toBe(`/queue/${item.id}`);
    }
  });

  it("API-27: recentlyUpdated and myRecentActions (own actions only, actionAt DESC, <= 5)", async () => {
    const prisma = getPrisma();
    const res = await alexAgent.get("/api/dashboard/staff");
    expect(res.status).toBe(200);

    const expectedRecent = await prisma.ticket.findMany({
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 5,
      select: { id: true },
    });
    expect(res.body.recentlyUpdated.map((t: any) => t.id)).toEqual(
      expectedRecent.map((t) => t.id)
    );

    const expectedActions = await prisma.actionTaken.findMany({
      where: { performedById: alexId },
      orderBy: [{ actionAt: "desc" }, { id: "desc" }],
      take: 5,
      select: { id: true, ticketId: true },
    });
    expect(res.body.myRecentActions.length).toBeLessThanOrEqual(5);
    expect(res.body.myRecentActions.map((a: any) => a.id)).toEqual(
      expectedActions.map((a) => a.id)
    );
    for (const a of res.body.myRecentActions) {
      expect(a.descriptionPreview.length).toBeLessThanOrEqual(120);
      expect(a.drilldown).toBe(`/queue/${a.ticketId}`);
    }
  });

  it("API-28: Requester receives 403 and unauthenticated receives 401", async () => {
    const rUnauth = await request(app).get("/api/dashboard/staff");
    expect(rUnauth.status).toBe(401);

    const rReq = await requesterAgent.get("/api/dashboard/staff");
    expect(rReq.status).toBe(403);
  });

  it("API-29: Admin response includes accurate userCounts; IT Staff omits userCounts", async () => {
    const prisma = getPrisma();
    const staffRes = await alexAgent.get("/api/dashboard/staff");
    expect(staffRes.status).toBe(200);
    expect(staffRes.body.userCounts).toBeUndefined();

    const adminRes = await adminAgent.get("/api/dashboard/staff");
    expect(adminRes.status).toBe(200);

    const [reqCount, staffCount, adminCount, inactiveCount] = await Promise.all([
      prisma.user.count({ where: { role: "REQUESTER", isActive: true } }),
      prisma.user.count({ where: { role: "IT_STAFF", isActive: true } }),
      prisma.user.count({ where: { role: "ADMIN", isActive: true } }),
      prisma.user.count({ where: { isActive: false } }),
    ]);

    expect(adminRes.body.userCounts).toEqual({
      REQUESTER: reqCount,
      IT_STAFF: staffCount,
      ADMIN: adminCount,
      inactive: inactiveCount,
      drilldown: "/admin/users",
    });
  });

  it("API-30: Staff user with no owned tickets (Chris Nguyen) gets 200 with myAssigned = 0 and all keys present", async () => {
    const res = await chrisAgent.get("/api/dashboard/staff");
    expect(res.status).toBe(200);
    expect(res.body.metrics.myAssigned.count).toBe(0);
    expect(res.body.metrics.myAssigned.drilldown).toBe(
      `/queue?ownerId=${chrisId}&statusGroup=active`
    );
    expect(Object.keys(res.body.metrics.byStatus).sort()).toEqual([
      "IN_PROGRESS",
      "NEW",
      "OPEN",
      "REOPENED",
      "WAITING_FOR_REQUESTER",
    ]);
    expect(Object.keys(res.body.metrics.byItPriority).sort()).toEqual(["HIGH", "LOW", "MEDIUM"]);
  });

  it("API-31: response shape has only documented keys, <= 5 rows per list, and Cache-Control: no-store", async () => {
    const res = await alexAgent.get("/api/dashboard/staff");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toContain("no-store");
    expect(Object.keys(res.body).sort()).toEqual([
      "generatedAt",
      "metrics",
      "myRecentActions",
      "recentlyUpdated",
      "urgentTickets",
    ]);
    expect(res.body.urgentTickets.length).toBeLessThanOrEqual(5);
    expect(res.body.recentlyUpdated.length).toBeLessThanOrEqual(5);
    expect(res.body.myRecentActions.length).toBeLessThanOrEqual(5);
  });
});
