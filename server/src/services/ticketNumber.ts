import type { PrismaClient } from "@prisma/client";

const TICKET_NUMBER_REGEX = /^TKT-\d{4}-\d{6}$/;

export async function generateTicketNumber(prisma: PrismaClient): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `TKT-${year}-`;

  const count = await prisma.ticket.count({
    where: { ticketNumber: { startsWith: prefix } },
  });

  const sequence = String(count + 1).padStart(6, "0");
  return `${prefix}${sequence}`;
}

export function isValidTicketNumber(value: string): boolean {
  return TICKET_NUMBER_REGEX.test(value);
}

export async function generateUniqueTicketNumber(
  prisma: PrismaClient,
  attempt = 0
): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `TKT-${year}-`;

  let candidate: string;
  if (attempt === 0) {
    candidate = await generateTicketNumber(prisma);
  } else {
    const latest = await prisma.ticket.findFirst({
      where: {
        ticketNumber: { startsWith: prefix, lt: `${prefix}500000` },
      },
      orderBy: { ticketNumber: "desc" },
      select: { ticketNumber: true },
    });
    const lastSeq = latest ? Number(latest.ticketNumber.slice(prefix.length)) : 0;
    const sequence = String(lastSeq + attempt).padStart(6, "0");
    candidate = `${prefix}${sequence}`;
  }

  const existing = await prisma.ticket.findUnique({ where: { ticketNumber: candidate } });
  if (!existing) return candidate;

  if (attempt >= 20) {
    throw new Error("Unable to generate a unique ticket number after several attempts");
  }
  return generateUniqueTicketNumber(prisma, attempt + 1);
}