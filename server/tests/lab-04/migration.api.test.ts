import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import request from "supertest";
import { getPrisma } from "../../src/prisma.js";
import { app } from "../../src/app.js";

const SERVER_ROOT = path.resolve(import.meta.dirname, "..", "..");
const MIGRATIONS_DIR = path.join(SERVER_ROOT, "prisma", "migrations");

function findLab4MigrationDir(): string {
  const entries = fs.readdirSync(MIGRATIONS_DIR, { withFileTypes: true });
  const match = entries.find(
    (e) => e.isDirectory() && e.name.includes("add_actions_taken_and_ticket_version")
  );
  if (!match) {
    throw new Error("Lab 4 migration directory add_actions_taken_and_ticket_version not found");
  }
  return path.join(MIGRATIONS_DIR, match.name);
}

function listLab1To3MigrationSqlFiles(): string[] {
  const entries = fs
    .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.includes("add_actions_taken_and_ticket_version"))
    .map((e) => e.name)
    .sort();
  return entries.map((name) => path.join(MIGRATIONS_DIR, name, "migration.sql"));
}

async function execSqlStatementsInSchema(schemaName: string, sql: string) {
  const prisma = getPrisma();
  // Strip single-line comments and split on semicolons
  const cleaned = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  const statements = cleaned
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schemaName}"`);
    for (const stmt of statements) {
      await tx.$executeRawUnsafe(stmt);
    }
  });
}

describe("Lab 4 Database Migration, Rollback & Seed (MIG-01..MIG-06)", () => {
  it("MIG-01 & MIG-02: migration preserves all Lab 3 data and rollback restores Lab 3 schema", async () => {
    const prisma = getPrisma();
    const schemaName = `mig_scratch_${Date.now()}`;
    const lab4Dir = findLab4MigrationDir();
    const lab4MigrationSql = fs.readFileSync(path.join(lab4Dir, "migration.sql"), "utf8");
    const lab4RollbackSql = fs.readFileSync(path.join(lab4Dir, "rollback.sql"), "utf8");

    await prisma.$executeRawUnsafe(`CREATE SCHEMA "${schemaName}"`);
    try {
      // 1. Build Lab 3 schema in scratch
      for (const sqlFile of listLab1To3MigrationSqlFiles()) {
        const sql = fs.readFileSync(sqlFile, "utf8");
        await execSqlStatementsInSchema(schemaName, sql);
      }

      // 2. Insert representative Lab 3 data across all pre-existing tables
      await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schemaName}"`);
        await tx.$executeRawUnsafe(`INSERT INTO "Category" ("name") VALUES ('Network')`);
        await tx.$executeRawUnsafe(`INSERT INTO "RelatedSystem" ("name") VALUES ('VPN')`);
        await tx.$executeRawUnsafe(
          `INSERT INTO "User" ("name", "email", "passwordHash", "role", "isActive", "mustChangePassword")
           VALUES ('Legacy Requester', 'legacy.req@example.com', 'hash1', 'REQUESTER', true, false),
                  ('Legacy Staff', 'legacy.staff@example.com', 'hash2', 'IT_STAFF', true, false)`
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO "Ticket" ("ticketNumber", "requesterId", "ticketOwnerId", "categoryId", "relatedSystemId", "summary", "description", "requestedPriority", "currentStatus", "updatedAt")
           VALUES ('TKT-2026-000001', 1, 2, 1, 1, 'Legacy VPN issue', 'Cannot connect', 'HIGH', 'OPEN', NOW())`
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO "Attachment" ("ticketId", "originalFileName", "storedFileName", "mimeType", "sizeBytes")
           VALUES (1, 'log.txt', 'stored-log.txt', 'text/plain', 128)`
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO "PublicComment" ("ticketId", "authorId", "content")
           VALUES (1, 1, 'Any update?')`
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO "InternalNote" ("ticketId", "authorId", "content")
           VALUES (1, 2, 'Checking router')`
        );
      });

      const countTables = async () =>
        prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schemaName}"`);
          const [users, tickets, attachments, comments, notes] = await Promise.all([
            tx.$queryRawUnsafe<Array<{ c: bigint }>>(`SELECT COUNT(*)::bigint AS c FROM "User"`),
            tx.$queryRawUnsafe<Array<{ c: bigint }>>(`SELECT COUNT(*)::bigint AS c FROM "Ticket"`),
            tx.$queryRawUnsafe<Array<{ c: bigint }>>(`SELECT COUNT(*)::bigint AS c FROM "Attachment"`),
            tx.$queryRawUnsafe<Array<{ c: bigint }>>(`SELECT COUNT(*)::bigint AS c FROM "PublicComment"`),
            tx.$queryRawUnsafe<Array<{ c: bigint }>>(`SELECT COUNT(*)::bigint AS c FROM "InternalNote"`),
          ]);
          return {
            users: Number(users[0].c),
            tickets: Number(tickets[0].c),
            attachments: Number(attachments[0].c),
            comments: Number(comments[0].c),
            notes: Number(notes[0].c),
          };
        });

      const beforeCounts = await countTables();

      // 3. Apply Lab 4 migration (MIG-01)
      await execSqlStatementsInSchema(schemaName, lab4MigrationSql);

      const afterMigrationCounts = await countTables();
      expect(afterMigrationCounts).toEqual(beforeCounts);

      // Verify legacy Ticket got version = 1 and ActionTaken table exists with 0 rows
      const legacyState = await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schemaName}"`);
        const ticket = await tx.$queryRawUnsafe<Array<{ summary: string; version: number }>>(
          `SELECT "summary", "version" FROM "Ticket" WHERE "ticketNumber" = 'TKT-2026-000001'`
        );
        const actions = await tx.$queryRawUnsafe<Array<{ c: bigint }>>(
          `SELECT COUNT(*)::bigint AS c FROM "ActionTaken"`
        );
        return { ticket: ticket[0], actionCount: Number(actions[0].c) };
      });
      expect(legacyState.ticket.summary).toBe("Legacy VPN issue");
      expect(legacyState.ticket.version).toBe(1);
      expect(legacyState.actionCount).toBe(0);

      // 4. Apply rollback.sql (MIG-02)
      await execSqlStatementsInSchema(schemaName, lab4RollbackSql);

      const afterRollbackCounts = await countTables();
      expect(afterRollbackCounts).toEqual(beforeCounts);

      // Verify ActionTaken table and Ticket.version column are removed
      const remaining = await prisma.$queryRawUnsafe<Array<{ table_name: string }>>(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = '${schemaName}' AND table_name = 'ActionTaken'`
      );
      expect(remaining).toHaveLength(0);

      const versionCol = await prisma.$queryRawUnsafe<Array<{ column_name: string }>>(
        `SELECT column_name FROM information_schema.columns WHERE table_schema = '${schemaName}' AND table_name = 'Ticket' AND column_name = 'version'`
      );
      expect(versionCol).toHaveLength(0);
    } finally {
      await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    }
  }, 30000);

  it("MIG-03: legacy tickets without actions have version >= 1 and empty actions list", async () => {
    const prisma = getPrisma();
    const ticketWithoutActions = await prisma.ticket.findFirst({
      where: { ticketNumber: { startsWith: "TKT-2026-9" }, actions: { none: {} } },
      include: { actions: true },
    });
    expect(ticketWithoutActions).not.toBeNull();
    expect(ticketWithoutActions!.version).toBe(1);
    expect(ticketWithoutActions!.actions).toEqual([]);
  });

  it("MIG-04: running the seed twice is idempotent with identical row counts", async () => {
    const prisma = getPrisma();
    const runSeed = () =>
      execSync("npm.cmd run prisma:seed", { cwd: SERVER_ROOT, stdio: "pipe" });

    runSeed();
    const countsAfterFirst = {
      categories: await prisma.category.count(),
      systems: await prisma.relatedSystem.count(),
      users: await prisma.user.count(),
      tickets: await prisma.ticket.count(),
      actions: await prisma.actionTaken.count(),
    };

    runSeed();
    const countsAfterSecond = {
      categories: await prisma.category.count(),
      systems: await prisma.relatedSystem.count(),
      users: await prisma.user.count(),
      tickets: await prisma.ticket.count(),
      actions: await prisma.actionTaken.count(),
    };

    expect(countsAfterSecond).toEqual(countsAfterFirst);
  }, 30000);

  it("MIG-05: seed covers all 8 statuses, 3 priorities, 0/1/3+ actions, zero-metric users, and gate demos", async () => {
    const prisma = getPrisma();
    const seededTickets = await prisma.ticket.findMany({
      where: { ticketNumber: { startsWith: "TKT-2026-9" } },
      include: { actions: true },
    });

    // At least 16 seeded tickets
    expect(seededTickets.length).toBeGreaterThanOrEqual(16);

    // All 8 statuses present
    const statuses = new Set(seededTickets.map((t) => t.currentStatus));
    for (const s of [
      "NEW",
      "OPEN",
      "IN_PROGRESS",
      "WAITING_FOR_REQUESTER",
      "RESOLVED",
      "CLOSED",
      "REOPENED",
      "CANCELLED",
    ]) {
      expect(statuses.has(s as any)).toBe(true);
    }

    // All 3 priorities present (requestedPriority and effective itPriority)
    const reqPriorities = new Set(seededTickets.map((t) => t.requestedPriority));
    expect(reqPriorities.has("LOW")).toBe(true);
    expect(reqPriorities.has("MEDIUM")).toBe(true);
    expect(reqPriorities.has("HIGH")).toBe(true);

    // At least one legacy ticket with null itPriority
    expect(seededTickets.some((t) => t.itPriority === null)).toBe(true);

    // Assigned and unassigned
    expect(seededTickets.some((t) => t.ticketOwnerId !== null)).toBe(true);
    expect(seededTickets.some((t) => t.ticketOwnerId === null)).toBe(true);

    // Tickets with 0, 1, and >= 3 actions
    expect(seededTickets.some((t) => t.actions.length === 0)).toBe(true);
    expect(seededTickets.some((t) => t.actions.length === 1)).toBe(true);
    expect(seededTickets.some((t) => t.actions.length >= 3)).toBe(true);

    // Actions with follow-up and with attachment notes
    const allActions = seededTickets.flatMap((t) => t.actions);
    expect(allActions.some((a) => a.followUpRequired && a.followUpNote)).toBe(true);
    expect(allActions.some((a) => a.attachmentNotes !== null)).toBe(true);

    // Resolution-gate demos: IN_PROGRESS with 0 actions, and IN_PROGRESS with actions + no owner
    expect(
      seededTickets.some((t) => t.currentStatus === "IN_PROGRESS" && t.actions.length === 0)
    ).toBe(true);
    expect(
      seededTickets.some(
        (t) =>
          t.currentStatus === "IN_PROGRESS" &&
          t.actions.length >= 1 &&
          t.ticketOwnerId === null
      )
    ).toBe(true);

    // Active Requester with 0 seeded tickets (David Lee)
    const zeroTicketRequester = await prisma.user.findUnique({
      where: { email: "david.lee@example.com" },
    });
    expect(zeroTicketRequester).not.toBeNull();
    const davidSeededTickets = seededTickets.filter(
      (t) => t.requesterId === zeroTicketRequester!.id
    );
    expect(davidSeededTickets).toHaveLength(0);

    // Active IT Staff with 0 owned seeded tickets (Chris Nguyen)
    const zeroOwnedStaff = await prisma.user.findUnique({
      where: { email: "chris.nguyen@tiktockit.com" },
    });
    expect(zeroOwnedStaff).not.toBeNull();
    const chrisOwnedTickets = seededTickets.filter(
      (t) => t.ticketOwnerId === zeroOwnedStaff!.id
    );
    expect(chrisOwnedTickets).toHaveLength(0);
  });

  it("MIG-06: creating a ticket via API after seeding generates a unique non-colliding ticket number", async () => {
    const prisma = getPrisma();
    const agent = request.agent(app);
    const loginRes = await agent.post("/api/auth/login").send({
      email: "jennifer.anderson@example.com",
      password: "Requester123!",
    });
    expect(loginRes.status).toBe(200);

    const [categoriesRes, systemsRes] = await Promise.all([
      agent.get("/api/categories"),
      agent.get("/api/related-systems"),
    ]);

    const res = await agent.post("/api/tickets").send({
      categoryId: categoriesRes.body[0].id,
      relatedSystemId: systemsRes.body[0].id,
      summary: "Post-seed unique ticket number test",
      description: "Verifies generated ticket number does not collide with TKT-2026-9xxxxx",
      requestedPriority: "LOW",
    });

    expect(res.status).toBe(201);
    expect(res.body.ticketNumber).toMatch(/^TKT-\d{4}-\d{6}$/);
    expect(res.body.ticketNumber.startsWith("TKT-2026-9")).toBe(false);

    // Clean up created ticket
    await prisma.ticket.delete({ where: { id: res.body.id } });
  });
});
