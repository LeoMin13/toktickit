import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { getPrisma } from "../../src/prisma.js";
import { hashPassword } from "../../src/services/password.js";

let pendingEmail: string;
let pendingUserId: number;

beforeAll(async () => {
  const prisma = getPrisma();
  pendingEmail = `pending.pwd.${Date.now()}@example.com`;
  const user = await prisma.user.create({
    data: {
      name: "Pending Password User",
      email: pendingEmail,
      role: "REQUESTER",
      isActive: true,
      mustChangePassword: true,
      passwordHash: await hashPassword("TempPass123!"),
    },
  });
  pendingUserId = user.id;
});

afterAll(async () => {
  const prisma = getPrisma();
  await prisma.user.deleteMany({ where: { id: pendingUserId } });
});

describe("Lab 4 Hardening & Error Contract (API-34..API-36)", () => {
  it("API-34: blocks protected endpoints with 403 PASSWORD_CHANGE_REQUIRED while mustChangePassword is true, but allows /api/auth/*", async () => {
    const agent = request.agent(app);
    const loginRes = await agent.post("/api/auth/login").send({
      email: pendingEmail,
      password: "TempPass123!",
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.mustChangePassword).toBe(true);

    // /api/auth/me stays accessible
    const meRes = await agent.get("/api/auth/me");
    expect(meRes.status).toBe(200);

    // Protected endpoints reject with 403 PASSWORD_CHANGE_REQUIRED
    const ticketsRes = await agent.get("/api/tickets");
    expect(ticketsRes.status).toBe(403);
    expect(ticketsRes.body.code).toBe("PASSWORD_CHANGE_REQUIRED");

    const staffQueueRes = await agent.get("/api/staff/tickets");
    expect(staffQueueRes.status).toBe(403);
    expect(staffQueueRes.body.code).toBe("PASSWORD_CHANGE_REQUIRED");

    const adminUsersRes = await agent.get("/api/admin/users");
    expect(adminUsersRes.status).toBe(403);
    expect(adminUsersRes.body.code).toBe("PASSWORD_CHANGE_REQUIRED");

    // Changing password via /api/auth/change-password succeeds and unlocks access
    const changeRes = await agent.post("/api/auth/change-password").send({
      currentPassword: "TempPass123!",
      newPassword: "NewStrong123!",
    });
    expect(changeRes.status).toBe(200);

    const unlockedRes = await agent.get("/api/tickets");
    expect(unlockedRes.status).toBe(200);
  });

  it("API-35: internal DB failure returns generic 500 without stack trace or SQL", async () => {
    const prisma = getPrisma();
    const spy = vi
      .spyOn(prisma.category, "findMany")
      .mockRejectedValueOnce(new Error("SELECT * FROM \"Category\" failed at /server/src/app.ts:110"));

    try {
      const res = await request(app).get("/api/categories");
      expect(res.status).toBe(500);
      expect(typeof res.body.error).toBe("string");
      const raw = JSON.stringify(res.body);
      expect(raw).not.toContain("SELECT");
      expect(raw).not.toContain("app.ts");
      expect(raw).not.toContain("at ");
    } finally {
      spy.mockRestore();
    }
  });

  it("API-36: error responses follow { error: string, code } contract across 400/401/403/404/409", async () => {
    // 401
    const r401 = await request(app).get("/api/tickets");
    expect(r401.status).toBe(401);
    expect(typeof r401.body.error).toBe("string");
    expect(typeof r401.body.code).toBe("string");

    const staffAgent = request.agent(app);
    await staffAgent.post("/api/auth/login").send({
      email: "alex.thompson@tiktockit.com",
      password: "Staff123!",
    });

    // 403
    const r403 = await staffAgent.get("/api/admin/users");
    expect(r403.status).toBe(403);
    expect(typeof r403.body.error).toBe("string");
    expect(typeof r403.body.code).toBe("string");

    // 404
    const r404 = await staffAgent.get("/api/staff/tickets/999999");
    expect(r404.status).toBe(404);
    expect(typeof r404.body.error).toBe("string");
    expect(typeof r404.body.code).toBe("string");

    // 400 VALIDATION_FAILED with fields
    const seeded = await getPrisma().ticket.findFirstOrThrow({
      where: { ticketNumber: "TKT-2026-900001" },
    });
    const r400 = await staffAgent
      .patch(`/api/staff/tickets/${seeded.id}/status`)
      .send({ status: "OPEN" });
    expect(r400.status).toBe(400);
    expect(typeof r400.body.error).toBe("string");
    expect(r400.body.code).toBe("VALIDATION_FAILED");
    expect(r400.body.fields).toBeDefined();

    // 409 STALE_VERSION
    const r409 = await staffAgent
      .patch(`/api/staff/tickets/${seeded.id}/status`)
      .send({ status: "OPEN", expectedVersion: 9999 });
    expect(r409.status).toBe(409);
    expect(typeof r409.body.error).toBe("string");
    expect(r409.body.code).toBe("STALE_VERSION");
  });
});
