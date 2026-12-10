import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import type { TicketStatus } from "@prisma/client";
import { app } from "../../src/app.js";
import { getPrisma } from "../../src/prisma.js";

const ACTIVE_STATUSES: TicketStatus[] = [
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_REQUESTER",
  "REOPENED",
];

let jenniferAgent: ReturnType<typeof request.agent>;
let davidAgent: ReturnType<typeof request.agent>;
let staffAgent: ReturnType<typeof request.agent>;
let adminAgent: ReturnType<typeof request.agent>;
let jenniferId: number;
let michaelId: number;

beforeAll(async () => {
  const prisma = getPrisma();

  jenniferAgent = request.agent(app);
  await jenniferAgent.post("/api/auth/login").send({
    email: "jennifer.anderson@example.com",
    password: "Requester123!",
  });

  davidAgent = request.agent(app);
  await davidAgent.post("/api/auth/login").send({
    email: "david.lee@example.com",
    password: "Requester123!",
  });

  staffAgent = request.agent(app);
  await staffAgent.post("/api/auth/login").send({
    email: "alex.thompson@tiktockit.com",
    password: "Staff123!",
  });

  adminAgent = request.agent(app);
  await adminAgent.post("/api/auth/login").send({
    email: "admin@tiktockit.com",
    password: "Admin123!",
  });

  const [jennifer, michael] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "jennifer.anderson@example.com" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "michael.brown@example.com" } }),
  ]);
  jenniferId = jennifer.id;
  michaelId = michael.id;
});

describe("Requester Dashboard API (API-20..API-24)", () => {
  it("API-20 & API-21: metrics RD-01..RD-04 match independent Prisma queries and ignore foreign userId", async () => {
    const prisma = getPrisma();
    const res = await jenniferAgent.get(`/api/dashboard/requester?userId=${michaelId}`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toContain("no-store");
    expect(typeof res.body.generatedAt).toBe("string");

    const [activeCount, waitingCount, resolvedCount, closedCount] = await Promise.all([
      prisma.ticket.count({
        where: { requesterId: jenniferId, currentStatus: { in: ACTIVE_STATUSES } },
      }),
      prisma.ticket.count({
        where: { requesterId: jenniferId, currentStatus: "WAITING_FOR_REQUESTER" },
      }),
      prisma.ticket.count({
        where: { requesterId: jenniferId, currentStatus: "RESOLVED" },
      }),
      prisma.ticket.count({
        where: { requesterId: jenniferId, currentStatus: "CLOSED" },
      }),
    ]);

    expect(res.body.metrics.active.count).toBe(activeCount);
    expect(res.body.metrics.active.drilldown).toBe("/tickets?statusGroup=active");
    expect(res.body.metrics.waitingForRequester.count).toBe(waitingCount);
    expect(res.body.metrics.waitingForRequester.drilldown).toBe(
      "/tickets?currentStatus=WAITING_FOR_REQUESTER"
    );
    expect(res.body.metrics.resolved.count).toBe(resolvedCount);
    expect(res.body.metrics.resolved.drilldown).toBe("/tickets?currentStatus=RESOLVED");
    expect(res.body.metrics.closed.count).toBe(closedCount);
    expect(res.body.metrics.closed.drilldown).toBe("/tickets?currentStatus=CLOSED");
    expect(res.body.viewAllDrilldown).toBe("/tickets");
  });

  it("API-22: recentlyUpdated returns <= 5 own tickets ordered by updatedAt DESC then id DESC", async () => {
    const prisma = getPrisma();
    const res = await jenniferAgent.get("/api/dashboard/requester");
    expect(res.status).toBe(200);

    const expected = await prisma.ticket.findMany({
      where: { requesterId: jenniferId },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 5,
      select: { id: true },
    });

    expect(res.body.recentlyUpdated.length).toBeLessThanOrEqual(5);
    expect(res.body.recentlyUpdated.map((t: any) => t.id)).toEqual(expected.map((t) => t.id));
    for (const row of res.body.recentlyUpdated) {
      expect(row.drilldown).toBe(`/tickets/${row.id}`);
    }
  });

  it("API-23: Requester with no tickets (David Lee) gets 200 with all zeros and empty list", async () => {
    const res = await davidAgent.get("/api/dashboard/requester");
    expect(res.status).toBe(200);
    expect(res.body.metrics.active.count).toBe(0);
    expect(res.body.metrics.waitingForRequester.count).toBe(0);
    expect(res.body.metrics.resolved.count).toBe(0);
    expect(res.body.metrics.closed.count).toBe(0);
    expect(res.body.recentlyUpdated).toEqual([]);
  });

  it("API-24: IT Staff and Admin receive 403; unauthenticated receives 401", async () => {
    const rUnauth = await request(app).get("/api/dashboard/requester");
    expect(rUnauth.status).toBe(401);

    const rStaff = await staffAgent.get("/api/dashboard/requester");
    expect(rStaff.status).toBe(403);

    const rAdmin = await adminAgent.get("/api/dashboard/requester");
    expect(rAdmin.status).toBe(403);
  });
});
