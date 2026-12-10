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
});
