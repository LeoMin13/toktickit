import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import type { TicketStatus } from "@prisma/client";
import { app } from "../../src/app.js";
import { getPrisma } from "../../src/prisma.js";

const ALL_STATUSES: TicketStatus[] = [
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_REQUESTER",
  "RESOLVED",
  "CLOSED",
  "REOPENED",
  "CANCELLED",
];

const ALLOWED_MATRIX: Record<TicketStatus, TicketStatus[]> = {
  NEW: ["OPEN", "IN_PROGRESS", "CANCELLED"],
  OPEN: ["IN_PROGRESS", "WAITING_FOR_REQUESTER", "CANCELLED"],
  IN_PROGRESS: ["OPEN", "WAITING_FOR_REQUESTER", "RESOLVED", "CANCELLED"],
  WAITING_FOR_REQUESTER: ["OPEN", "IN_PROGRESS", "RESOLVED", "CANCELLED"],
  RESOLVED: ["CLOSED", "REOPENED"],
  CLOSED: ["REOPENED"],
  REOPENED: ["OPEN", "IN_PROGRESS", "WAITING_FOR_REQUESTER", "CANCELLED"],
  CANCELLED: ["REOPENED"],
};

let staffAgent: ReturnType<typeof request.agent>;
let requesterAgent: ReturnType<typeof request.agent>;
let staffId: number;
let inactiveStaffId: number;
let requesterId: number;
let categoryId: number;
let systemId: number;
const createdTicketIds: number[] = [];
let ticketSeq = 0;

async function createTestTicket(opts: {
  status?: TicketStatus;
  ownerId?: number | null;
  withAction?: boolean;
  problemAppearsResolved?: boolean;
}) {
  const prisma = getPrisma();
  ticketSeq += 1;
  const ticketNumber = `TKT-2026-8${String(Date.now() % 1000).padStart(3, "0")}${String(ticketSeq).padStart(2, "0")}`;
  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber,
      requesterId,
      ticketOwnerId: opts.ownerId === undefined ? staffId : opts.ownerId,
      categoryId,
      relatedSystemId: systemId,
      summary: `Workflow test ${ticketNumber}`,
      description: "Automated workflow API test ticket",
      requestedPriority: "MEDIUM",
      itPriority: "MEDIUM",
      currentStatus: opts.status ?? "NEW",
      problemAppearsResolved: opts.problemAppearsResolved ?? false,
    },
  });
  createdTicketIds.push(ticket.id);

  if (opts.withAction) {
    await prisma.actionTaken.create({
      data: {
        ticketId: ticket.id,
        performedById: staffId,
        actionAt: new Date("2026-12-05T03:00:00.000Z"),
        description: "Investigated issue",
        result: "Root cause fixed",
      },
    });
  }
  return ticket;
}

beforeAll(async () => {
  const prisma = getPrisma();
  staffAgent = request.agent(app);
  await staffAgent.post("/api/auth/login").send({
    email: "alex.thompson@tiktockit.com",
    password: "Staff123!",
  });

  requesterAgent = request.agent(app);
  await requesterAgent.post("/api/auth/login").send({
    email: "jennifer.anderson@example.com",
    password: "Requester123!",
  });

  const [staff, inactiveStaff, requester, cat, sys] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "alex.thompson@tiktockit.com" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "inactive.staff@tiktockit.com" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "jennifer.anderson@example.com" } }),
    prisma.category.findFirstOrThrow(),
    prisma.relatedSystem.findFirstOrThrow({ where: { isActive: true } }),
  ]);

  staffId = staff.id;
  inactiveStaffId = inactiveStaff.id;
  requesterId = requester.id;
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

describe("Ticket Workflow API (WF-01..WF-14)", () => {
  it("WF-01: allows every permitted transition in the matrix with version increment", async () => {
    for (const from of ALL_STATUSES) {
      for (const to of ALLOWED_MATRIX[from]) {
        const ticket = await createTestTicket({
          status: from,
          ownerId: staffId,
          withAction: to === "RESOLVED",
        });

        const res = await staffAgent
          .patch(`/api/staff/tickets/${ticket.id}/status`)
          .send({ status: to, expectedVersion: ticket.version });

        expect(res.status).toBe(200);
        expect(res.body.currentStatus).toBe(to);
        expect(res.body.version).toBe(ticket.version + 1);
        expect(res.body.allowedTransitions).toEqual(ALLOWED_MATRIX[to]);
      }
    }
  }, 30000);

  it("WF-02: rejects every disallowed pair including same-status and anything -> NEW", async () => {
    for (const from of ALL_STATUSES) {
      const ticket = await createTestTicket({ status: from, ownerId: staffId, withAction: true });
      const disallowed = ALL_STATUSES.filter((to) => !ALLOWED_MATRIX[from].includes(to));

      for (const to of disallowed) {
        const res = await staffAgent
          .patch(`/api/staff/tickets/${ticket.id}/status`)
          .send({ status: to, expectedVersion: ticket.version });

        expect(res.status).toBe(400);
        expect(res.body.code).toBe("TRANSITION_NOT_ALLOWED");
        expect(res.body.from).toBe(from);
        expect(res.body.to).toBe(to);
        expect(res.body.allowed).toEqual(ALLOWED_MATRIX[from]);
      }
    }
  }, 30000);

  it("WF-03: rejects Requester calling the status endpoint directly (403)", async () => {
    const ticket = await createTestTicket({ status: "NEW" });
    const res = await requesterAgent
      .patch(`/api/staff/tickets/${ticket.id}/status`)
      .send({ status: "OPEN", expectedVersion: ticket.version });

    expect(res.status).toBe(403);
    const fresh = await getPrisma().ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(fresh.currentStatus).toBe("NEW");
    expect(fresh.version).toBe(1);
  });

  it("WF-04: blocks IN_PROGRESS -> RESOLVED when no Action Taken exists", async () => {
    const ticket = await createTestTicket({ status: "IN_PROGRESS", ownerId: staffId, withAction: false });
    const res = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/status`)
      .send({ status: "RESOLVED", expectedVersion: ticket.version });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("RESOLUTION_REQUIREMENTS_NOT_MET");
    expect(res.body.failed).toEqual(["NO_ACTIONS_TAKEN"]);
  });

  it("WF-05: blocks RESOLVED when owner is null or inactive", async () => {
    const unassigned = await createTestTicket({ status: "IN_PROGRESS", ownerId: null, withAction: true });
    const res1 = await staffAgent
      .patch(`/api/staff/tickets/${unassigned.id}/status`)
      .send({ status: "RESOLVED", expectedVersion: unassigned.version });
    expect(res1.status).toBe(400);
    expect(res1.body.code).toBe("RESOLUTION_REQUIREMENTS_NOT_MET");
    expect(res1.body.failed).toEqual(["NO_ACTIVE_OWNER"]);

    const inactiveOwned = await createTestTicket({
      status: "IN_PROGRESS",
      ownerId: inactiveStaffId,
      withAction: true,
    });
    const res2 = await staffAgent
      .patch(`/api/staff/tickets/${inactiveOwned.id}/status`)
      .send({ status: "RESOLVED", expectedVersion: inactiveOwned.version });
    expect(res2.status).toBe(400);
    expect(res2.body.code).toBe("RESOLUTION_REQUIREMENTS_NOT_MET");
    expect(res2.body.failed).toEqual(["NO_ACTIVE_OWNER"]);
  });

  it("WF-06: allows RESOLVED from IN_PROGRESS and WAITING_FOR_REQUESTER when gate is met", async () => {
    for (const start of ["IN_PROGRESS", "WAITING_FOR_REQUESTER"] as TicketStatus[]) {
      const ticket = await createTestTicket({ status: start, ownerId: staffId, withAction: true });
      const res = await staffAgent
        .patch(`/api/staff/tickets/${ticket.id}/status`)
        .send({ status: "RESOLVED", expectedVersion: ticket.version });
      expect(res.status).toBe(200);
      expect(res.body.currentStatus).toBe("RESOLVED");
    }
  });

  it("WF-07: legacy RESOLVED ticket without actions can still be CLOSED or REOPENED", async () => {
    const legacy1 = await createTestTicket({ status: "RESOLVED", ownerId: staffId, withAction: false });
    const resClose = await staffAgent
      .patch(`/api/staff/tickets/${legacy1.id}/status`)
      .send({ status: "CLOSED", expectedVersion: legacy1.version });
    expect(resClose.status).toBe(200);
    expect(resClose.body.currentStatus).toBe("CLOSED");

    const legacy2 = await createTestTicket({ status: "RESOLVED", ownerId: staffId, withAction: false });
    const resReopen = await staffAgent
      .patch(`/api/staff/tickets/${legacy2.id}/status`)
      .send({ status: "REOPENED", expectedVersion: legacy2.version });
    expect(resReopen.status).toBe(200);
    expect(resReopen.body.currentStatus).toBe("REOPENED");
  });

  it("WF-08: Requester advisory flag does not change status, and REOPENED resets it to false", async () => {
    const ticket = await createTestTicket({ status: "RESOLVED", ownerId: staffId, withAction: true });
    const flagRes = await requesterAgent.patch(`/api/tickets/${ticket.id}/resolved`).send({});
    expect(flagRes.status).toBe(200);
    expect(flagRes.body.problemAppearsResolved).toBe(true);

    const reopenRes = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/status`)
      .send({ status: "REOPENED", expectedVersion: ticket.version });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.currentStatus).toBe("REOPENED");
    expect(reopenRes.body.problemAppearsResolved).toBe(false);
  });

  it("WF-09: stale expectedVersion returns 409 STALE_VERSION and concurrent PATCHes allow only one winner", async () => {
    const ticket = await createTestTicket({ status: "NEW", ownerId: staffId });
    const staleRes = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/status`)
      .send({ status: "OPEN", expectedVersion: 99 });
    expect(staleRes.status).toBe(409);
    expect(staleRes.body.code).toBe("STALE_VERSION");
    expect(staleRes.body.current.version).toBe(1);
    expect(staleRes.body.current.currentStatus).toBe("NEW");

    const [r1, r2] = await Promise.all([
      staffAgent
        .patch(`/api/staff/tickets/${ticket.id}/status`)
        .send({ status: "OPEN", expectedVersion: 1 }),
      staffAgent
        .patch(`/api/staff/tickets/${ticket.id}/status`)
        .send({ status: "IN_PROGRESS", expectedVersion: 1 }),
    ]);
    const codes = [r1.status, r2.status].sort();
    expect(codes).toEqual([200, 409]);
  });

  it("WF-10: status change without expectedVersion returns 400 VALIDATION_FAILED", async () => {
    const ticket = await createTestTicket({ status: "NEW" });
    const res = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/status`)
      .send({ status: "OPEN" });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_FAILED");
    expect(res.body.fields.expectedVersion).toBeDefined();
  });

  it("WF-11: owner validation rejects inactive, non-staff, or unknown user; allows null unassign", async () => {
    const ticket = await createTestTicket({ status: "OPEN", ownerId: staffId });

    const rInactive = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/owner`)
      .send({ ownerId: inactiveStaffId });
    expect(rInactive.status).toBe(400);

    const rRequester = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/owner`)
      .send({ ownerId: requesterId });
    expect(rRequester.status).toBe(400);

    const rUnknown = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/owner`)
      .send({ ownerId: 999999 });
    expect(rUnknown.status).toBe(400);

    const rUnassign = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/owner`)
      .send({ ownerId: null });
    expect(rUnassign.status).toBe(200);
    expect(rUnassign.body.ticketOwnerId).toBeNull();
  });

  it("WF-12: owner and priority bump version, reject stale expectedVersion, and accept absent expectedVersion", async () => {
    const ticket = await createTestTicket({ status: "OPEN", ownerId: null });

    // Without expectedVersion (Lab 3 caller compatibility)
    const rOwner = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/owner`)
      .send({ ownerId: staffId });
    expect(rOwner.status).toBe(200);
    expect(rOwner.body.version).toBe(2);

    // Stale expectedVersion on priority
    const rStalePrio = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/priority`)
      .send({ itPriority: "HIGH", expectedVersion: 1 });
    expect(rStalePrio.status).toBe(409);
    expect(rStalePrio.body.code).toBe("STALE_VERSION");

    // Current expectedVersion on priority
    const rPrio = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/priority`)
      .send({ itPriority: "HIGH", expectedVersion: 2 });
    expect(rPrio.status).toBe(200);
    expect(rPrio.body.version).toBe(3);
  });

  it("WF-13: staff detail exposes version, allowedTransitions, resolutionGate, isEditable; requester detail omits them", async () => {
    const ticket = await createTestTicket({ status: "IN_PROGRESS", ownerId: staffId, withAction: false });

    const staffRes = await staffAgent.get(`/api/staff/tickets/${ticket.id}`);
    expect(staffRes.status).toBe(200);
    expect(staffRes.body.version).toBe(1);
    expect(staffRes.body.allowedTransitions).toEqual(ALLOWED_MATRIX.IN_PROGRESS);
    expect(staffRes.body.resolutionGate).toEqual({ met: false, failed: ["NO_ACTIONS_TAKEN"] });
    expect(staffRes.body.isEditable).toBe(true);

    const reqRes = await requesterAgent.get(`/api/tickets/${ticket.id}`);
    expect(reqRes.status).toBe(200);
    expect(reqRes.body.version).toBeUndefined();
    expect(reqRes.body.allowedTransitions).toBeUndefined();
    expect(reqRes.body.resolutionGate).toBeUndefined();
    expect(reqRes.body.isEditable).toBeUndefined();
  });

  it("WF-14: check order — stale version beats invalid transition, invalid transition beats gate", async () => {
    const ticket = await createTestTicket({ status: "NEW", ownerId: null, withAction: false });

    // Stale + invalid transition -> 409 STALE_VERSION
    const r1 = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/status`)
      .send({ status: "RESOLVED", expectedVersion: 99 });
    expect(r1.status).toBe(409);
    expect(r1.body.code).toBe("STALE_VERSION");

    // Current version + invalid transition to RESOLVED (also fails gate) -> 400 TRANSITION_NOT_ALLOWED
    const r2 = await staffAgent
      .patch(`/api/staff/tickets/${ticket.id}/status`)
      .send({ status: "RESOLVED", expectedVersion: 1 });
    expect(r2.status).toBe(400);
    expect(r2.body.code).toBe("TRANSITION_NOT_ALLOWED");
  });
});
