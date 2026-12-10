import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { getPrisma } from "../../src/prisma.js";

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

function p95(samples: number[]): number {
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.ceil(sorted.length * 0.95) - 1;
  return sorted[Math.max(0, idx)];
}

describe("Dashboard Performance Smoke (PERF-01)", () => {
  it("PERF-01: both dashboard endpoints respond with p95 < 500 ms over 20 sequential calls", async () => {
    const reqTimes: number[] = [];
    const staffTimes: number[] = [];

    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      const r1 = await requesterAgent.get("/api/dashboard/requester");
      reqTimes.push(performance.now() - t0);
      expect(r1.status).toBe(200);

      const t1 = performance.now();
      const r2 = await staffAgent.get("/api/dashboard/staff");
      staffTimes.push(performance.now() - t1);
      expect(r2.status).toBe(200);
    }

    expect(p95(reqTimes)).toBeLessThan(500);
    expect(p95(staffTimes)).toBeLessThan(500);
  }, 30000);

  it("PERF-02: ticket detail with 50 actions responds in < 500 ms with stable ordering", async () => {
    const prisma = getPrisma();
    const [reqUser, staffUser, cat, sys] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { email: "jennifer.anderson@example.com" } }),
      prisma.user.findUniqueOrThrow({ where: { email: "alex.thompson@tiktockit.com" } }),
      prisma.category.findFirstOrThrow(),
      prisma.relatedSystem.findFirstOrThrow({ where: { isActive: true } }),
    ]);

    const ticket = await prisma.ticket.create({
      data: {
        ticketNumber: `TKT-2026-5${String(Math.floor(10000 + Math.random() * 89999))}`,
        requesterId: reqUser.id,
        ticketOwnerId: staffUser.id,
        categoryId: cat.id,
        relatedSystemId: sys.id,
        summary: "Perf 50 actions ticket",
        description: "Performance smoke test with 50 actions.",
        requestedPriority: "MEDIUM",
        itPriority: "MEDIUM",
        currentStatus: "IN_PROGRESS",
      },
    });

    try {
      const baseTime = new Date("2026-12-01T00:00:00.000Z").getTime();
      await prisma.actionTaken.createMany({
        data: Array.from({ length: 50 }, (_, i) => ({
          ticketId: ticket.id,
          performedById: staffUser.id,
          actionAt: new Date(baseTime + i * 60_000),
          description: `Step ${i + 1}: performed diagnostics`,
          result: `Step ${i + 1}: verified OK`,
        })),
      });

      const t0 = performance.now();
      const res = await staffAgent.get(`/api/staff/tickets/${ticket.id}`);
      const elapsed = performance.now() - t0;

      expect(res.status).toBe(200);
      expect(res.body.actions).toHaveLength(50);
      expect(elapsed).toBeLessThan(500);

      for (let i = 1; i < res.body.actions.length; i++) {
        const prev = new Date(res.body.actions[i - 1].actionAt).getTime();
        const curr = new Date(res.body.actions[i].actionAt).getTime();
        expect(curr).toBeGreaterThanOrEqual(prev);
      }
    } finally {
      await prisma.actionTaken.deleteMany({ where: { ticketId: ticket.id } });
      await prisma.ticket.deleteMany({ where: { id: ticket.id } });
    }
  }, 30000);
});
