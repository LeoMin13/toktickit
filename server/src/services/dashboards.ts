import type { PrismaClient, RequestedPriority, Role, TicketStatus } from "@prisma/client";

export const ACTIVE_STATUSES: TicketStatus[] = [
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_REQUESTER",
  "REOPENED",
];

const ACTIVE_STATUS_SET = new Set<TicketStatus>(ACTIVE_STATUSES);

export const VALID_PRIORITIES = new Set<string>(["LOW", "MEDIUM", "HIGH"]);

export function isActiveStatus(status: TicketStatus): boolean {
  return ACTIVE_STATUS_SET.has(status);
}

export function getEffectiveItPriority(ticket: {
  itPriority: RequestedPriority | null;
  requestedPriority: RequestedPriority;
}): RequestedPriority {
  return ticket.itPriority ?? ticket.requestedPriority;
}

export function truncateDescriptionPreview(description: string, maxLength = 120): string {
  if (description.length <= maxLength) return description;
  return description.slice(0, maxLength);
}

export function effectiveItPriorityWhere(priority: RequestedPriority) {
  return {
    OR: [
      { itPriority: priority },
      { AND: [{ itPriority: null }, { requestedPriority: priority }] },
    ],
  };
}

export async function getRequesterDashboardData(prisma: PrismaClient, requesterId: number) {
  const generatedAt = new Date().toISOString();

  const [active, waitingForRequester, resolved, closed, recentlyUpdatedRows] = await Promise.all([
    prisma.ticket.count({
      where: { requesterId, currentStatus: { in: ACTIVE_STATUSES } },
    }),
    prisma.ticket.count({
      where: { requesterId, currentStatus: "WAITING_FOR_REQUESTER" },
    }),
    prisma.ticket.count({
      where: { requesterId, currentStatus: "RESOLVED" },
    }),
    prisma.ticket.count({
      where: { requesterId, currentStatus: "CLOSED" },
    }),
    prisma.ticket.findMany({
      where: { requesterId },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 5,
      select: {
        id: true,
        ticketNumber: true,
        summary: true,
        currentStatus: true,
        updatedAt: true,
      },
    }),
  ]);

  return {
    generatedAt,
    metrics: {
      active: { count: active, drilldown: "/tickets?statusGroup=active" },
      waitingForRequester: {
        count: waitingForRequester,
        drilldown: "/tickets?currentStatus=WAITING_FOR_REQUESTER",
      },
      resolved: { count: resolved, drilldown: "/tickets?currentStatus=RESOLVED" },
      closed: { count: closed, drilldown: "/tickets?currentStatus=CLOSED" },
    },
    recentlyUpdated: recentlyUpdatedRows.map((t) => ({
      id: t.id,
      ticketNumber: t.ticketNumber,
      summary: t.summary,
      currentStatus: t.currentStatus,
      updatedAt: t.updatedAt,
      drilldown: `/tickets/${t.id}`,
    })),
    viewAllDrilldown: "/tickets",
  };
}

export async function getStaffDashboardData(
  prisma: PrismaClient,
  user: { id: number; role: Role }
) {
  const generatedAt = new Date().toISOString();

  const [
    unassigned,
    myAssigned,
    statusGroups,
    highCount,
    mediumCount,
    lowCount,
    urgentRows,
    recentlyUpdatedRows,
    myRecentActionRows,
    userCounts,
  ] = await Promise.all([
    prisma.ticket.count({
      where: { ticketOwnerId: null, currentStatus: { in: ACTIVE_STATUSES } },
    }),
    prisma.ticket.count({
      where: { ticketOwnerId: user.id, currentStatus: { in: ACTIVE_STATUSES } },
    }),
    prisma.ticket.groupBy({
      by: ["currentStatus"],
      where: { currentStatus: { in: ACTIVE_STATUSES } },
      _count: { _all: true },
    }),
    prisma.ticket.count({
      where: {
        currentStatus: { in: ACTIVE_STATUSES },
        ...effectiveItPriorityWhere("HIGH"),
      },
    }),
    prisma.ticket.count({
      where: {
        currentStatus: { in: ACTIVE_STATUSES },
        ...effectiveItPriorityWhere("MEDIUM"),
      },
    }),
    prisma.ticket.count({
      where: {
        currentStatus: { in: ACTIVE_STATUSES },
        ...effectiveItPriorityWhere("LOW"),
      },
    }),
    prisma.ticket.findMany({
      where: {
        currentStatus: { in: ACTIVE_STATUSES },
        ...effectiveItPriorityWhere("HIGH"),
      },
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: 5,
      include: { ticketOwner: { select: { name: true } } },
    }),
    prisma.ticket.findMany({
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 5,
      include: { ticketOwner: { select: { name: true } } },
    }),
    prisma.actionTaken.findMany({
      where: { performedById: user.id },
      orderBy: [{ actionAt: "desc" }, { id: "desc" }],
      take: 5,
      include: { ticket: { select: { ticketNumber: true } } },
    }),
    user.role === "ADMIN"
      ? Promise.all([
          prisma.user.count({ where: { role: "REQUESTER", isActive: true } }),
          prisma.user.count({ where: { role: "IT_STAFF", isActive: true } }),
          prisma.user.count({ where: { role: "ADMIN", isActive: true } }),
          prisma.user.count({ where: { isActive: false } }),
        ]).then(([REQUESTER, IT_STAFF, ADMIN, inactive]) => ({
          REQUESTER,
          IT_STAFF,
          ADMIN,
          inactive,
          drilldown: "/admin/users",
        }))
      : Promise.resolve(undefined),
  ]);

  const statusMap = new Map<TicketStatus, number>();
  for (const g of statusGroups) {
    statusMap.set(g.currentStatus, g._count._all);
  }

  const byStatus = {
    NEW: { count: statusMap.get("NEW") ?? 0, drilldown: "/queue?currentStatus=NEW" },
    OPEN: { count: statusMap.get("OPEN") ?? 0, drilldown: "/queue?currentStatus=OPEN" },
    IN_PROGRESS: {
      count: statusMap.get("IN_PROGRESS") ?? 0,
      drilldown: "/queue?currentStatus=IN_PROGRESS",
    },
    WAITING_FOR_REQUESTER: {
      count: statusMap.get("WAITING_FOR_REQUESTER") ?? 0,
      drilldown: "/queue?currentStatus=WAITING_FOR_REQUESTER",
    },
    REOPENED: {
      count: statusMap.get("REOPENED") ?? 0,
      drilldown: "/queue?currentStatus=REOPENED",
    },
  };

  const payload: Record<string, unknown> = {
    generatedAt,
    metrics: {
      unassigned: {
        count: unassigned,
        drilldown: "/queue?ownerId=unassigned&statusGroup=active",
      },
      myAssigned: {
        count: myAssigned,
        drilldown: `/queue?ownerId=${user.id}&statusGroup=active`,
      },
      byStatus,
      byItPriority: {
        HIGH: { count: highCount, drilldown: "/queue?itPriority=HIGH&statusGroup=active" },
        MEDIUM: { count: mediumCount, drilldown: "/queue?itPriority=MEDIUM&statusGroup=active" },
        LOW: { count: lowCount, drilldown: "/queue?itPriority=LOW&statusGroup=active" },
      },
    },
    urgentTickets: urgentRows.map((t) => ({
      id: t.id,
      ticketNumber: t.ticketNumber,
      summary: t.summary,
      currentStatus: t.currentStatus,
      itPriority: getEffectiveItPriority(t),
      ticketOwnerName: t.ticketOwner?.name ?? null,
      updatedAt: t.updatedAt,
      drilldown: `/queue/${t.id}`,
    })),
    recentlyUpdated: recentlyUpdatedRows.map((t) => ({
      id: t.id,
      ticketNumber: t.ticketNumber,
      summary: t.summary,
      currentStatus: t.currentStatus,
      itPriority: getEffectiveItPriority(t),
      ticketOwnerName: t.ticketOwner?.name ?? null,
      updatedAt: t.updatedAt,
      drilldown: `/queue/${t.id}`,
    })),
    myRecentActions: myRecentActionRows.map((a) => ({
      id: a.id,
      ticketId: a.ticketId,
      ticketNumber: a.ticket.ticketNumber,
      actionAt: a.actionAt,
      descriptionPreview: truncateDescriptionPreview(a.description),
      followUpRequired: a.followUpRequired,
      drilldown: `/queue/${a.ticketId}`,
    })),
  };

  if (userCounts !== undefined) {
    payload.userCounts = userCounts;
  }

  return payload;
}
