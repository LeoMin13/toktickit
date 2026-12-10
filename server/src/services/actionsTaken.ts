import type { Role } from "@prisma/client";

export const CLIENT_REQUEST_ID_REGEX = /^[A-Za-z0-9_-]{8,64}$/;
export const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000; // BR-04: 5 minutes

export function isValidClientRequestId(value: unknown): value is string {
  return typeof value === "string" && CLIENT_REQUEST_ID_REGEX.test(value);
}

export interface ValidatedActionFields {
  actionAt: Date;
  description: string;
  result: string;
  followUpRequired: boolean;
  followUpNote: string | null;
  attachmentNotes: string | null;
  clientRequestId: string | null;
}

export type ActionValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; fields: Record<string, string> };

function parseActionAt(value: unknown, now: Date, fields: Record<string, string>): Date {
  if (value === undefined || value === null || value === "") {
    return now;
  }
  if (typeof value !== "string") {
    fields.actionAt = "Action date/time must be a valid ISO-8601 timestamp";
    return now;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    fields.actionAt = "Action date/time must be a valid ISO-8601 timestamp";
    return now;
  }
  if (parsed.getTime() > now.getTime() + MAX_FUTURE_SKEW_MS) {
    fields.actionAt = "Action date/time cannot be more than 5 minutes in the future";
    return now;
  }
  return parsed;
}

export function validateActionCreateInput(
  body: Record<string, unknown>,
  now = new Date()
): ActionValidationResult<ValidatedActionFields> {
  const fields: Record<string, string> = {};

  const description = typeof body.description === "string" ? body.description.trim() : "";
  if (description.length < 1 || description.length > 2000) {
    fields.description = "Description is required and must be between 1 and 2000 characters";
  }

  const result = typeof body.result === "string" ? body.result.trim() : "";
  if (result.length < 1 || result.length > 2000) {
    fields.result = "Result is required and must be between 1 and 2000 characters";
  }

  const actionAt = parseActionAt(body.actionAt, now, fields);

  let followUpRequired = false;
  if (body.followUpRequired !== undefined) {
    if (typeof body.followUpRequired !== "boolean") {
      fields.followUpRequired = "followUpRequired must be a boolean";
    } else {
      followUpRequired = body.followUpRequired;
    }
  }

  let followUpNote: string | null = null;
  if (followUpRequired) {
    const trimmedNote = typeof body.followUpNote === "string" ? body.followUpNote.trim() : "";
    if (trimmedNote.length < 1 || trimmedNote.length > 1000) {
      fields.followUpNote = "Follow-up note is required (1–1000 characters) when follow-up is needed";
    } else {
      followUpNote = trimmedNote;
    }
  }

  let attachmentNotes: string | null = null;
  if (body.attachmentNotes !== undefined && body.attachmentNotes !== null) {
    if (typeof body.attachmentNotes !== "string") {
      fields.attachmentNotes = "Attachment notes must be a string";
    } else {
      const trimmedAttach = body.attachmentNotes.trim();
      if (trimmedAttach.length > 500) {
        fields.attachmentNotes = "Attachment notes must be at most 500 characters";
      } else {
        attachmentNotes = trimmedAttach.length > 0 ? trimmedAttach : null;
      }
    }
  }

  let clientRequestId: string | null = null;
  if (body.clientRequestId !== undefined && body.clientRequestId !== null && body.clientRequestId !== "") {
    if (!isValidClientRequestId(body.clientRequestId)) {
      fields.clientRequestId = "clientRequestId must be 8–64 characters ([A-Za-z0-9_-])";
    } else {
      clientRequestId = body.clientRequestId;
    }
  }

  if (Object.keys(fields).length > 0) {
    return { ok: false, fields };
  }

  return {
    ok: true,
    data: {
      actionAt,
      description,
      result,
      followUpRequired,
      followUpNote,
      attachmentNotes,
      clientRequestId,
    },
  };
}

export interface ExistingActionState {
  actionAt: Date;
  description: string;
  result: string;
  followUpRequired: boolean;
  followUpNote: string | null;
  attachmentNotes: string | null;
}

export interface ValidatedActionPatch {
  expectedVersion: number;
  actionAt: Date;
  description: string;
  result: string;
  followUpRequired: boolean;
  followUpNote: string | null;
  attachmentNotes: string | null;
}

export function validateActionPatchInput(
  body: Record<string, unknown>,
  existing: ExistingActionState,
  now = new Date()
): ActionValidationResult<ValidatedActionPatch> {
  const fields: Record<string, string> = {};

  const expectedVersion = body.expectedVersion;
  if (!Number.isInteger(expectedVersion) || (expectedVersion as number) < 1) {
    fields.expectedVersion = "expectedVersion must be a positive integer";
  }

  const mergedDescription =
    body.description !== undefined
      ? typeof body.description === "string"
        ? body.description.trim()
        : ""
      : existing.description;
  if (mergedDescription.length < 1 || mergedDescription.length > 2000) {
    fields.description = "Description is required and must be between 1 and 2000 characters";
  }

  const mergedResult =
    body.result !== undefined
      ? typeof body.result === "string"
        ? body.result.trim()
        : ""
      : existing.result;
  if (mergedResult.length < 1 || mergedResult.length > 2000) {
    fields.result = "Result is required and must be between 1 and 2000 characters";
  }

  const mergedActionAt =
    body.actionAt !== undefined
      ? parseActionAt(body.actionAt, now, fields)
      : existing.actionAt;

  let mergedFollowUpRequired = existing.followUpRequired;
  if (body.followUpRequired !== undefined) {
    if (typeof body.followUpRequired !== "boolean") {
      fields.followUpRequired = "followUpRequired must be a boolean";
    } else {
      mergedFollowUpRequired = body.followUpRequired;
    }
  }

  let mergedFollowUpNote: string | null = null;
  if (mergedFollowUpRequired) {
    const rawNote =
      body.followUpNote !== undefined ? body.followUpNote : existing.followUpNote;
    const trimmedNote = typeof rawNote === "string" ? rawNote.trim() : "";
    if (trimmedNote.length < 1 || trimmedNote.length > 1000) {
      fields.followUpNote = "Follow-up note is required (1–1000 characters) when follow-up is needed";
    } else {
      mergedFollowUpNote = trimmedNote;
    }
  }

  let mergedAttachmentNotes = existing.attachmentNotes;
  if (body.attachmentNotes !== undefined) {
    if (body.attachmentNotes === null) {
      mergedAttachmentNotes = null;
    } else if (typeof body.attachmentNotes !== "string") {
      fields.attachmentNotes = "Attachment notes must be a string";
    } else {
      const trimmedAttach = body.attachmentNotes.trim();
      if (trimmedAttach.length > 500) {
        fields.attachmentNotes = "Attachment notes must be at most 500 characters";
      } else {
        mergedAttachmentNotes = trimmedAttach.length > 0 ? trimmedAttach : null;
      }
    }
  }

  if (Object.keys(fields).length > 0) {
    return { ok: false, fields };
  }

  return {
    ok: true,
    data: {
      expectedVersion: expectedVersion as number,
      actionAt: mergedActionAt,
      description: mergedDescription,
      result: mergedResult,
      followUpRequired: mergedFollowUpRequired,
      followUpNote: mergedFollowUpNote,
      attachmentNotes: mergedAttachmentNotes,
    },
  };
}

export interface ActionTakenWithPerformer {
  id: number;
  ticketId: number;
  actionAt: Date;
  description: string;
  result: string;
  performedById: number;
  performedBy: { name: string; role: Role };
  followUpRequired: boolean;
  followUpNote: string | null;
  attachmentNotes: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export function formatActionTaken(row: ActionTakenWithPerformer) {
  return {
    id: row.id,
    ticketId: row.ticketId,
    actionAt: row.actionAt,
    description: row.description,
    result: row.result,
    performedById: row.performedById,
    performedByName: row.performedBy.name,
    performedByRole: row.performedBy.role,
    followUpRequired: row.followUpRequired,
    followUpNote: row.followUpNote,
    attachmentNotes: row.attachmentNotes,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
