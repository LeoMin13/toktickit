import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import type { TicketStatus } from "@prisma/client";
import { app } from "../../src/app.js";
import { getPrisma } from "../../src/prisma.js";

let staffAAgent: ReturnType<typeof request.agent>;
let staffBAgent: ReturnType<typeof request.agent>;
let adminAgent: ReturnType<typeof request.agent>;
let requesterAAgent: ReturnType<typeof request.agent>;
let requesterBAgent: ReturnType<typeof request.agent>;

let staffAId: number;
let staffBId: number;
let requesterAId: number;
let requesterBId: number;
let categoryId: number;
let systemId: number;
const createdTicketIds: number[] = [];

async function createTicket(opts: {
  requesterId?: number;
  ownerId?: number | null;
  status?: TicketStatus;
}) {
  const prisma = getPrisma();
  const ticketNumber = `TKT-2026-7${String(Math.floor(10000 + Math.random() * 89999))}`;
  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber,
      requesterId: opts.requesterId ?? requesterAId,
      ticketOwnerId: opts.ownerId === undefined ? staffAId : opts.ownerId,
      categoryId,
      relatedSystemId: systemId,
      summary: `Actions API test ${ticketNumber}`,
      description: "Automated test ticket for Actions Taken API",
      requestedPriority: "MEDIUM",
      itPriority: "MEDIUM",
      currentStatus: opts.status ?? "IN_PROGRESS",
    },
  });
  createdTicketIds.push(ticket.id);
  return ticket;
}

beforeAll(async () => {
  const prisma = getPrisma();

  staffAAgent = request.agent(app);
  await staffAAgent.post("/api/auth/login").send({
    email: "alex.thompson@tiktockit.com",
    password: "Staff123!",
  });

  staffBAgent = request.agent(app);
  await staffBAgent.post("/api/auth/login").send({
    email: "priya.patel@tiktockit.com",
    password: "Staff123!",
  });

  adminAgent = request.agent(app);
  await adminAgent.post("/api/auth/login").send({
    email: "admin@tiktockit.com",
    password: "Admin123!",
  });

  requesterAAgent = request.agent(app);
  await requesterAAgent.post("/api/auth/login").send({
    email: "jennifer.anderson@example.com",
    password: "Requester123!",
  });

  requesterBAgent = request.agent(app);
  await requesterBAgent.post("/api/auth/login").send({
    email: "michael.brown@example.com",
    password: "Requester123!",
  });

  const [staffA, staffB, reqA, reqB, cat, sys] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "alex.thompson@tiktockit.com" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "priya.patel@tiktockit.com" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "jennifer.anderson@example.com" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "michael.brown@example.com" } }),
    prisma.category.findFirstOrThrow(),
    prisma.relatedSystem.findFirstOrThrow({ where: { isActive: true } }),
  ]);

  staffAId = staffA.id;
  staffBId = staffB.id;
  requesterAId = reqA.id;
  requesterBId = reqB.id;
  categoryId = cat.id;
  systemId = sys.id;
});

afterAll(async () => {
  const prisma = getPrisma();
  if (createdTicketIds.length > 0) {
    await prisma.actionTaken.deleteMany({ where: { ticketId: { in: createdTicketIds } } });
    await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
  }
});

describe("Actions Taken API (API-01..API-17)", () => {
  it("API-01: Staff creates a valid Action Taken; performer = session user, ticket owner unchanged", async () => {
    const ticket = await createTicket({ ownerId: staffAId });
    const res = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "Replaced network patch cable at desk 4B.",
      result: "Link restored at 940 Mbps.",
      followUpRequired: true,
      followUpNote: "Check again Monday morning.",
      attachmentNotes: "See cable-4B.jpg",
    });

    expect(res.status).toBe(201);
    expect(res.body.ticketId).toBe(ticket.id);
    expect(res.body.performedById).toBe(staffAId);
    expect(res.body.performedByName).toBe("Alex Thompson");
    expect(res.body.performedByRole).toBe("IT_STAFF");
    expect(res.body.followUpRequired).toBe(true);
    expect(res.body.followUpNote).toBe("Check again Monday morning.");
    expect(res.body.attachmentNotes).toBe("See cable-4B.jpg");
    expect(res.body.version).toBe(1);

    const freshTicket = await getPrisma().ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(freshTicket.ticketOwnerId).toBe(staffAId);
  });

  it("API-02: ignores client-supplied performedById", async () => {
    const ticket = await createTicket({});
    const res = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "Cleared browser cache.",
      result: "App loads normally.",
      performedById: staffBId,
    });

    expect(res.status).toBe(201);
    expect(res.body.performedById).toBe(staffAId);
  });

  it("API-03 & API-04: followUpRequired=true needs note (400); followUpRequired=false stores null", async () => {
    const ticket = await createTicket({});

    const bad = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "Diagnosed DNS",
      result: "Flushed resolver",
      followUpRequired: true,
      followUpNote: "   ",
    });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("VALIDATION_FAILED");
    expect(bad.body.fields.followUpNote).toBeDefined();

    const good = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "Diagnosed DNS",
      result: "Flushed resolver",
      followUpRequired: false,
      followUpNote: "Ignored note",
    });
    expect(good.status).toBe(201);
    expect(good.body.followUpNote).toBeNull();
  });

  it("API-05: rejects missing/blank description or result, future actionAt (> +5 min), or oversized text", async () => {
    const ticket = await createTicket({});

    const r1 = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: " ",
      result: "",
      actionAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    expect(r1.status).toBe(400);
    expect(r1.body.code).toBe("VALIDATION_FAILED");
    expect(r1.body.fields.description).toBeDefined();
    expect(r1.body.fields.result).toBeDefined();
    expect(r1.body.fields.actionAt).toBeDefined();

    const r2 = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "x".repeat(2001),
      result: "y".repeat(2001),
    });
    expect(r2.status).toBe(400);
    expect(r2.body.fields.description).toBeDefined();
    expect(r2.body.fields.result).toBeDefined();
  });

  it("API-06: Staff B creates actions on a ticket owned by A and on an unassigned ticket", async () => {
    const ownedByA = await createTicket({ ownerId: staffAId });
    const unassigned = await createTicket({ ownerId: null });

    const r1 = await staffBAgent.post(`/api/staff/tickets/${ownedByA.id}/actions`).send({
      description: "Assisted with printer driver",
      result: "Installed updated driver",
    });
    expect(r1.status).toBe(201);
    expect(r1.body.performedById).toBe(staffBId);

    const r2 = await staffBAgent.post(`/api/staff/tickets/${unassigned.id}/actions`).send({
      description: "Initial triage",
      result: "Reproduced issue",
    });
    expect(r2.status).toBe(201);
    expect(r2.body.performedById).toBe(staffBId);

    const t1 = await getPrisma().ticket.findUniqueOrThrow({ where: { id: ownedByA.id } });
    const t2 = await getPrisma().ticket.findUniqueOrThrow({ where: { id: unassigned.id } });
    expect(t1.ticketOwnerId).toBe(staffAId);
    expect(t2.ticketOwnerId).toBeNull();
  });

  it("API-07, API-08, API-09: another staff edits action with expectedVersion; stale -> 409; missing -> 400", async () => {
    const ticket = await createTicket({});
    const created = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "Initial description",
      result: "Initial result",
    });
    const actionId = created.body.id;

    // API-09: missing expectedVersion -> 400
    const missingVer = await staffBAgent
      .patch(`/api/staff/tickets/${ticket.id}/actions/${actionId}`)
      .send({ description: "Edited without version" });
    expect(missingVer.status).toBe(400);
    expect(missingVer.body.code).toBe("VALIDATION_FAILED");
    expect(missingVer.body.fields.expectedVersion).toBeDefined();

    // API-07: valid edit by Staff B preserves performedById = Staff A and increments version
    const edited = await staffBAgent
      .patch(`/api/staff/tickets/${ticket.id}/actions/${actionId}`)
      .send({
        description: "Updated description by Priya",
        performedById: staffBId, // must be ignored
        expectedVersion: 1,
      });
    expect(edited.status).toBe(200);
    expect(edited.body.description).toBe("Updated description by Priya");
    expect(edited.body.performedById).toBe(staffAId);
    expect(edited.body.version).toBe(2);

    // API-08: stale expectedVersion -> 409 STALE_VERSION with current
    const stale = await staffAAgent
      .patch(`/api/staff/tickets/${ticket.id}/actions/${actionId}`)
      .send({ description: "Stale overwrite attempt", expectedVersion: 1 });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe("STALE_VERSION");
    expect(stale.body.current.version).toBe(2);
    expect(stale.body.current.description).toBe("Updated description by Priya");
  });

  it("API-10 & API-11: Requester cannot POST/PATCH (403); can GET own actions; other Requester gets 404", async () => {
    const ticket = await createTicket({ requesterId: requesterAId });
    const created = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "Reset VPN profile",
      result: "Profile re-provisioned",
      followUpRequired: true,
      followUpNote: "Confirm next login",
    });
    const actionId = created.body.id;

    // Unauthenticated -> 401
    const unauth = await request(app).get(`/api/tickets/${ticket.id}/actions`);
    expect(unauth.status).toBe(401);

    // API-10: Requester POST and PATCH -> 403
    const postRes = await requesterAAgent
      .post(`/api/staff/tickets/${ticket.id}/actions`)
      .send({ description: "Hack", result: "Hack" });
    expect(postRes.status).toBe(403);

    const patchRes = await requesterAAgent
      .patch(`/api/staff/tickets/${ticket.id}/actions/${actionId}`)
      .send({ description: "Hack", expectedVersion: 1 });
    expect(patchRes.status).toBe(403);

    // API-11: Owner Requester reads all actions and all fields
    const ownGet = await requesterAAgent.get(`/api/tickets/${ticket.id}/actions`);
    expect(ownGet.status).toBe(200);
    expect(ownGet.body).toHaveLength(1);
    expect(ownGet.body[0].followUpNote).toBe("Confirm next login");

    // Detail also includes actions
    const detailGet = await requesterAAgent.get(`/api/tickets/${ticket.id}`);
    expect(detailGet.status).toBe(200);
    expect(detailGet.body.actions).toHaveLength(1);

    // Other Requester -> 404 (no disclosure)
    const otherGet = await requesterBAgent.get(`/api/tickets/${ticket.id}/actions`);
    expect(otherGet.status).toBe(404);
  });

  it("API-12: Closed and Cancelled tickets reject create/edit with 409 TICKET_NOT_EDITABLE; GET stays 200", async () => {
    for (const status of ["CLOSED", "CANCELLED"] as TicketStatus[]) {
      const ticket = await createTicket({ status });
      const existing = await getPrisma().actionTaken.create({
        data: {
          ticketId: ticket.id,
          performedById: staffAId,
          actionAt: new Date("2026-12-05T02:00:00.000Z"),
          description: "Earlier work",
          result: "Done",
        },
      });

      const postRes = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
        description: "Late action",
        result: "Should fail",
      });
      expect(postRes.status).toBe(409);
      expect(postRes.body.code).toBe("TICKET_NOT_EDITABLE");

      const patchRes = await staffAAgent
        .patch(`/api/staff/tickets/${ticket.id}/actions/${existing.id}`)
        .send({ description: "Late edit", expectedVersion: 1 });
      expect(patchRes.status).toBe(409);
      expect(patchRes.body.code).toBe("TICKET_NOT_EDITABLE");

      const getRes = await staffAAgent.get(`/api/tickets/${ticket.id}/actions`);
      expect(getRes.status).toBe(200);
      expect(getRes.body).toHaveLength(1);
    }
  });

  it("API-13: idempotent create with same clientRequestId sequentially and in parallel (Promise.all)", async () => {
    const ticket = await createTicket({});
    const keySeq = `idemp_seq_${Date.now()}`;

    const first = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "First payload",
      result: "First result",
      clientRequestId: keySeq,
    });
    expect(first.status).toBe(201);

    const replay = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "Different payload on retry",
      result: "Different result",
      clientRequestId: keySeq,
    });
    expect(replay.status).toBe(200);
    expect(replay.body.id).toBe(first.body.id);
    expect(replay.body.description).toBe("First payload");

    // Parallel Promise.all
    const keyPar = `idemp_par_${Date.now()}`;
    const [p1, p2] = await Promise.all([
      staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
        description: "Concurrent create",
        result: "OK",
        clientRequestId: keyPar,
      }),
      staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
        description: "Concurrent create",
        result: "OK",
        clientRequestId: keyPar,
      }),
    ]);
    expect([p1.status, p2.status].sort()).toEqual([200, 201]);
    expect(p1.body.id).toBe(p2.body.id);

    const rows = await getPrisma().actionTaken.findMany({
      where: { ticketId: ticket.id, clientRequestId: keyPar },
    });
    expect(rows).toHaveLength(1);
  });

  it("API-14: actions are ordered by actionAt ASC then id ASC", async () => {
    const ticket = await createTicket({});
    const aLater = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "Later action",
      result: "OK",
      actionAt: "2026-12-05T10:00:00.000Z",
    });
    const aTie1 = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "Earlier tie 1",
      result: "OK",
      actionAt: "2026-12-05T08:00:00.000Z",
    });
    const aTie2 = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "Earlier tie 2",
      result: "OK",
      actionAt: "2026-12-05T08:00:00.000Z",
    });

    const listRes = await staffAAgent.get(`/api/tickets/${ticket.id}/actions`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.map((a: any) => a.id)).toEqual([
      aTie1.body.id,
      aTie2.body.id,
      aLater.body.id,
    ]);

    const staffDetail = await staffAAgent.get(`/api/staff/tickets/${ticket.id}`);
    expect(staffDetail.status).toBe(200);
    expect(staffDetail.body.actions.map((a: any) => a.id)).toEqual([
      aTie1.body.id,
      aTie2.body.id,
      aLater.body.id,
    ]);
  });

  it("API-15: ticket without actions returns [] on list and detail", async () => {
    const ticket = await createTicket({});
    const listRes = await adminAgent.get(`/api/tickets/${ticket.id}/actions`);
    expect(listRes.status).toBe(200);
    expect(listRes.body).toEqual([]);

    const detailRes = await staffAAgent.get(`/api/staff/tickets/${ticket.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.actions).toEqual([]);
  });

  it("API-16: actionId belonging to another ticket returns 404, and DELETE returns 404", async () => {
    const t1 = await createTicket({});
    const t2 = await createTicket({});
    const created = await staffAAgent.post(`/api/staff/tickets/${t1.id}/actions`).send({
      description: "Work on t1",
      result: "OK",
    });

    const crossPatch = await staffAAgent
      .patch(`/api/staff/tickets/${t2.id}/actions/${created.body.id}`)
      .send({ description: "Wrong ticket", expectedVersion: 1 });
    expect(crossPatch.status).toBe(404);

    const delRes = await staffAAgent.delete(
      `/api/staff/tickets/${t1.id}/actions/${created.body.id}`
    );
    expect(delRes.status).toBe(404);
  });

  it("API-17: creating/editing an action refreshes parent Ticket updatedAt without changing Ticket version", async () => {
    const ticket = await createTicket({});
    const before = await getPrisma().ticket.findUniqueOrThrow({ where: { id: ticket.id } });

    await new Promise((r) => setTimeout(r, 25));
    const created = await staffAAgent.post(`/api/staff/tickets/${ticket.id}/actions`).send({
      description: "Checked logs",
      result: "Found timeout",
    });
    expect(created.status).toBe(201);

    const afterCreate = await getPrisma().ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(afterCreate.version).toBe(before.version);
    expect(afterCreate.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());

    await new Promise((r) => setTimeout(r, 25));
    const edited = await staffAAgent
      .patch(`/api/staff/tickets/${ticket.id}/actions/${created.body.id}`)
      .send({ result: "Resolved timeout", expectedVersion: 1 });
    expect(edited.status).toBe(200);

    const afterEdit = await getPrisma().ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(afterEdit.version).toBe(before.version);
    expect(afterEdit.updatedAt.getTime()).toBeGreaterThan(afterCreate.updatedAt.getTime());
  });
});
