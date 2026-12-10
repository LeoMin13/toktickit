import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { getPrisma } from "../../src/prisma.js";

let reqAAgent: ReturnType<typeof request.agent>;
let reqBAgent: ReturnType<typeof request.agent>;
let staffAgent: ReturnType<typeof request.agent>;
let adminAgent: ReturnType<typeof request.agent>;

let ticketAId: number;
let actionAId: number;
let reqAId: number;

beforeAll(async () => {
  const prisma = getPrisma();

  reqAAgent = request.agent(app);
  await reqAAgent.post("/api/auth/login").send({
    email: "jennifer.anderson@example.com",
    password: "Requester123!",
  });

  reqBAgent = request.agent(app);
  await reqBAgent.post("/api/auth/login").send({
    email: "michael.brown@example.com",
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

  const [reqA, staff, cat, sys] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "jennifer.anderson@example.com" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "alex.thompson@tiktockit.com" } }),
    prisma.category.findFirstOrThrow(),
    prisma.relatedSystem.findFirstOrThrow({ where: { isActive: true } }),
  ]);
  reqAId = reqA.id;

  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber: `TKT-2026-6${String(Math.floor(10000 + Math.random() * 89999))}`,
      requesterId: reqA.id,
      ticketOwnerId: staff.id,
      categoryId: cat.id,
      relatedSystemId: sys.id,
      summary: "Authz matrix test ticket",
      description: "Verifies Lab 4 authorization matrix and IDOR protection.",
      requestedPriority: "MEDIUM",
      itPriority: "MEDIUM",
      currentStatus: "OPEN",
    },
  });
  ticketAId = ticket.id;

  const action = await prisma.actionTaken.create({
    data: {
      ticketId: ticket.id,
      performedById: staff.id,
      actionAt: new Date("2026-12-05T03:00:00.000Z"),
      description: "Initial check",
      result: "Verified",
    },
  });
  actionAId = action.id;
});

afterAll(async () => {
  const prisma = getPrisma();
  await prisma.actionTaken.deleteMany({ where: { ticketId: ticketAId } });
  await prisma.ticket.deleteMany({ where: { id: ticketAId } });
});

describe("Lab 4 Authorization Matrix & IDOR (AUTHZ-01, AUTHZ-02)", () => {
  it("AUTHZ-01: enforces role matrix across all new Lab 4 endpoints (unauth, Requester, IT Staff, Admin)", async () => {
    // 1. GET /api/tickets/:id/actions
    expect((await request(app).get(`/api/tickets/${ticketAId}/actions`)).status).toBe(401);
    expect((await reqAAgent.get(`/api/tickets/${ticketAId}/actions`)).status).toBe(200);
    expect((await staffAgent.get(`/api/tickets/${ticketAId}/actions`)).status).toBe(200);
    expect((await adminAgent.get(`/api/tickets/${ticketAId}/actions`)).status).toBe(200);

    // 2. POST /api/staff/tickets/:id/actions
    const payload = { description: "Authz check", result: "OK" };
    expect((await request(app).post(`/api/staff/tickets/${ticketAId}/actions`).send(payload)).status).toBe(401);
    expect((await reqAAgent.post(`/api/staff/tickets/${ticketAId}/actions`).send(payload)).status).toBe(403);
    expect((await staffAgent.post(`/api/staff/tickets/${ticketAId}/actions`).send(payload)).status).toBe(201);
    expect((await adminAgent.post(`/api/staff/tickets/${ticketAId}/actions`).send(payload)).status).toBe(201);

    // 3. PATCH /api/staff/tickets/:id/actions/:actionId
    expect(
      (await request(app).patch(`/api/staff/tickets/${ticketAId}/actions/${actionAId}`).send({ expectedVersion: 1, result: "X" })).status
    ).toBe(401);
    expect(
      (await reqAAgent.patch(`/api/staff/tickets/${ticketAId}/actions/${actionAId}`).send({ expectedVersion: 1, result: "X" })).status
    ).toBe(403);
    expect(
      (await staffAgent.patch(`/api/staff/tickets/${ticketAId}/actions/${actionAId}`).send({ expectedVersion: 1, result: "Updated by staff" })).status
    ).toBe(200);
    expect(
      (await adminAgent.patch(`/api/staff/tickets/${ticketAId}/actions/${actionAId}`).send({ expectedVersion: 2, result: "Updated by admin" })).status
    ).toBe(200);

    // 4. PATCH /api/staff/tickets/:id/status
    expect(
      (await request(app).patch(`/api/staff/tickets/${ticketAId}/status`).send({ status: "IN_PROGRESS", expectedVersion: 1 })).status
    ).toBe(401);
    expect(
      (await reqAAgent.patch(`/api/staff/tickets/${ticketAId}/status`).send({ status: "IN_PROGRESS", expectedVersion: 1 })).status
    ).toBe(403);

    // 5. GET /api/dashboard/requester
    expect((await request(app).get("/api/dashboard/requester")).status).toBe(401);
    expect((await reqAAgent.get("/api/dashboard/requester")).status).toBe(200);
    expect((await staffAgent.get("/api/dashboard/requester")).status).toBe(403);
    expect((await adminAgent.get("/api/dashboard/requester")).status).toBe(403);

    // 6. GET /api/dashboard/staff
    expect((await request(app).get("/api/dashboard/staff")).status).toBe(401);
    expect((await reqAAgent.get("/api/dashboard/staff")).status).toBe(403);
    expect((await staffAgent.get("/api/dashboard/staff")).status).toBe(200);
    expect((await adminAgent.get("/api/dashboard/staff")).status).toBe(200);
  });

  it("AUTHZ-02: prevents IDOR — Requester B gets 404 on Requester A ticket/actions and cannot query A's dashboard", async () => {
    const rDetail = await reqBAgent.get(`/api/tickets/${ticketAId}`);
    expect(rDetail.status).toBe(404);

    const rActions = await reqBAgent.get(`/api/tickets/${ticketAId}/actions`);
    expect(rActions.status).toBe(404);

    const rDash = await reqBAgent.get(`/api/dashboard/requester?userId=${reqAId}`);
    expect(rDash.status).toBe(200);
    const ids = rDash.body.recentlyUpdated.map((t: any) => t.id);
    expect(ids).not.toContain(ticketAId);
  });
});
