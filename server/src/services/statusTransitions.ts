export type TicketStatusValue =
  | "NEW"
  | "OPEN"
  | "IN_PROGRESS"
  | "WAITING_FOR_REQUESTER"
  | "RESOLVED"
  | "CLOSED"
  | "REOPENED"
  | "CANCELLED";

export const ALL_TICKET_STATUSES: readonly TicketStatusValue[] = [
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_REQUESTER",
  "RESOLVED",
  "CLOSED",
  "REOPENED",
  "CANCELLED",
] as const;

const TRANSITIONS: Record<TicketStatusValue, readonly TicketStatusValue[]> = {
  NEW: ["OPEN", "IN_PROGRESS", "CANCELLED"],
  OPEN: ["IN_PROGRESS", "WAITING_FOR_REQUESTER", "CANCELLED"],
  IN_PROGRESS: ["OPEN", "WAITING_FOR_REQUESTER", "RESOLVED", "CANCELLED"],
  WAITING_FOR_REQUESTER: ["OPEN", "IN_PROGRESS", "RESOLVED", "CANCELLED"],
  RESOLVED: ["CLOSED", "REOPENED"],
  CLOSED: ["REOPENED"],
  REOPENED: ["OPEN", "IN_PROGRESS", "WAITING_FOR_REQUESTER", "CANCELLED"],
  CANCELLED: ["REOPENED"],
};

export function isValidTicketStatus(value: unknown): value is TicketStatusValue {
  return typeof value === "string" && (ALL_TICKET_STATUSES as readonly string[]).includes(value);
}

export function isTransitionAllowed(from: TicketStatusValue, to: TicketStatusValue): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function getAllowedTransitions(from: TicketStatusValue): TicketStatusValue[] {
  return [...(TRANSITIONS[from] ?? [])];
}

export function isTicketEditable(status: TicketStatusValue): boolean {
  return status !== "CLOSED" && status !== "CANCELLED";
}

export type ResolutionGateFailure = "NO_ACTIONS_TAKEN" | "NO_ACTIVE_OWNER";

export interface ResolutionGateResult {
  met: boolean;
  failed: ResolutionGateFailure[];
}

export function evaluateResolutionGate(
  actionCount: number,
  owner: { isActive: boolean; role: string } | null
): ResolutionGateResult {
  const failed: ResolutionGateFailure[] = [];
  if (actionCount < 1) {
    failed.push("NO_ACTIONS_TAKEN");
  }
  if (!owner || !owner.isActive || !["IT_STAFF", "ADMIN"].includes(owner.role)) {
    failed.push("NO_ACTIVE_OWNER");
  }
  return { met: failed.length === 0, failed };
}
