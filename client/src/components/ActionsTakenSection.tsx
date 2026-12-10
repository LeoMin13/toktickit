import { useState, useRef } from "react";
import { createActionTaken, updateActionTaken, type ApiRequestError } from "../api.js";
import type { ActionTaken } from "../types.js";

interface Props {
  ticketId: number;
  ticketStatus: string;
  actions: ActionTaken[];
  readOnly: boolean;
  isEditable: boolean;
  currentUserName?: string;
  onActionSaved?: (saved: ActionTaken, mode: "create" | "edit") => void;
  onTicketNotEditable?: () => void;
}

interface FormValues {
  actionAt: string;
  description: string;
  result: string;
  followUpRequired: boolean;
  followUpNote: string;
  attachmentNotes: string;
}

function toBangkokDateTimeLocal(date: Date): string {
  const bkk = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return bkk.toISOString().slice(0, 16);
}

function fromBangkokDateTimeLocal(localVal: string): string {
  if (!localVal) return new Date().toISOString();
  return new Date(`${localVal}:00+07:00`).toISOString();
}

export function formatBangkokTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Bangkok",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

function generateClientRequestId(): string {
  return `act_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function roleLabel(role: string): string {
  if (role === "IT_STAFF") return "IT Staff";
  if (role === "ADMIN") return "Admin";
  return "Requester";
}

function validateFormValues(values: FormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  const desc = values.description.trim();
  const res = values.result.trim();

  if (desc.length < 1 || desc.length > 2000) {
    errors.description = "Action description is required (1–2000 characters).";
  }
  if (res.length < 1 || res.length > 2000) {
    errors.result = "Result is required (1–2000 characters).";
  }
  if (values.actionAt) {
    const parsed = new Date(fromBangkokDateTimeLocal(values.actionAt));
    if (Number.isNaN(parsed.getTime())) {
      errors.actionAt = "Please enter a valid date and time.";
    } else if (parsed.getTime() > Date.now() + 5 * 60 * 1000) {
      errors.actionAt = "Action date/time cannot be in the future.";
    }
  } else {
    errors.actionAt = "Action date/time is required.";
  }

  if (values.followUpRequired) {
    const note = values.followUpNote.trim();
    if (note.length < 1 || note.length > 1000) {
      errors.followUpNote = "Follow-up note is required (1–1000 characters).";
    }
  }
  if (values.attachmentNotes.trim().length > 500) {
    errors.attachmentNotes = "Attachment notes must be at most 500 characters.";
  }

  return errors;
}

export default function ActionsTakenSection({
  ticketId,
  ticketStatus,
  actions,
  readOnly,
  isEditable,
  currentUserName = "IT Staff",
  onActionSaved,
  onTicketNotEditable,
}: Props) {
  const [showCreate, setShowCreate] = useState(false);
  const [createValues, setCreateValues] = useState<FormValues>(() => ({
    actionAt: toBangkokDateTimeLocal(new Date()),
    description: "",
    result: "",
    followUpRequired: false,
    followUpNote: "",
    attachmentNotes: "",
  }));
  const [createRequestId, setCreateRequestId] = useState<string>("");
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [createBanner, setCreateBanner] = useState("");
  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [confirmDiscardCreate, setConfirmDiscardCreate] = useState(false);

  const [editingAction, setEditingAction] = useState<ActionTaken | null>(null);
  const [editVersion, setEditVersion] = useState<number>(1);
  const [editValues, setEditValues] = useState<FormValues>({
    actionAt: "",
    description: "",
    result: "",
    followUpRequired: false,
    followUpNote: "",
    attachmentNotes: "",
  });
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [editBanner, setEditBanner] = useState("");
  const [conflictCurrent, setConflictCurrent] = useState<ActionTaken | null>(null);
  const [submittingEdit, setSubmittingEdit] = useState(false);

  const [toast, setToast] = useState("");
  const createDateInputRef = useRef<HTMLInputElement>(null);

  const canWrite = !readOnly && isEditable;

  function openCreatePanel() {
    setEditingAction(null);
    setConflictCurrent(null);
    setCreateValues({
      actionAt: toBangkokDateTimeLocal(new Date()),
      description: "",
      result: "",
      followUpRequired: false,
      followUpNote: "",
      attachmentNotes: "",
    });
    setCreateRequestId(generateClientRequestId());
    setCreateErrors({});
    setCreateBanner("");
    setConfirmDiscardCreate(false);
    setShowCreate(true);
    setTimeout(() => createDateInputRef.current?.focus(), 0);
  }

  function handleCancelCreate() {
    const dirty =
      createValues.description.trim().length > 0 ||
      createValues.result.trim().length > 0 ||
      createValues.followUpNote.trim().length > 0 ||
      createValues.attachmentNotes.trim().length > 0;
    if (dirty && !confirmDiscardCreate) {
      setConfirmDiscardCreate(true);
      return;
    }
    setShowCreate(false);
    setConfirmDiscardCreate(false);
    setCreateBanner("");
    setCreateErrors({});
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingCreate) return;

    const errs = validateFormValues(createValues);
    if (Object.keys(errs).length > 0) {
      setCreateErrors(errs);
      return;
    }

    setCreateErrors({});
    setCreateBanner("");
    setSubmittingCreate(true);

    try {
      const saved = await createActionTaken(ticketId, {
        actionAt: fromBangkokDateTimeLocal(createValues.actionAt),
        description: createValues.description.trim(),
        result: createValues.result.trim(),
        followUpRequired: createValues.followUpRequired,
        followUpNote: createValues.followUpRequired ? createValues.followUpNote.trim() : null,
        attachmentNotes: createValues.attachmentNotes.trim() || null,
        clientRequestId: createRequestId,
      });
      setShowCreate(false);
      setToast("Action saved");
      onActionSaved?.(saved, "create");
    } catch (err) {
      const apiErr = err as ApiRequestError;
      if (apiErr.status === 400 && apiErr.fields) {
        setCreateErrors(apiErr.fields);
      } else if (apiErr.status === 409 && apiErr.code === "TICKET_NOT_EDITABLE") {
        setCreateBanner("This ticket is closed or cancelled, so actions can't be added.");
        onTicketNotEditable?.();
      } else if (apiErr.status === 403) {
        setCreateBanner("Access denied.");
      } else {
        setCreateBanner("We couldn't save this action. Your entries are kept — try again.");
      }
    } finally {
      setSubmittingCreate(false);
    }
  }

  function startEdit(action: ActionTaken) {
    setShowCreate(false);
    setEditingAction(action);
    setEditVersion(action.version);
    setEditValues({
      actionAt: toBangkokDateTimeLocal(new Date(action.actionAt)),
      description: action.description,
      result: action.result,
      followUpRequired: action.followUpRequired,
      followUpNote: action.followUpNote ?? "",
      attachmentNotes: action.attachmentNotes ?? "",
    });
    setEditErrors({});
    setEditBanner("");
    setConflictCurrent(null);
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAction || submittingEdit) return;

    const errs = validateFormValues(editValues);
    if (Object.keys(errs).length > 0) {
      setEditErrors(errs);
      return;
    }

    setEditErrors({});
    setEditBanner("");
    setConflictCurrent(null);
    setSubmittingEdit(true);

    try {
      const saved = await updateActionTaken(ticketId, editingAction.id, {
        actionAt: fromBangkokDateTimeLocal(editValues.actionAt),
        description: editValues.description.trim(),
        result: editValues.result.trim(),
        followUpRequired: editValues.followUpRequired,
        followUpNote: editValues.followUpRequired ? editValues.followUpNote.trim() : null,
        attachmentNotes: editValues.attachmentNotes.trim() || null,
        expectedVersion: editVersion,
      });
      setEditingAction(null);
      setToast("Action updated");
      onActionSaved?.(saved, "edit");
    } catch (err) {
      const apiErr = err as ApiRequestError;
      if (apiErr.status === 409 && apiErr.code === "STALE_VERSION" && apiErr.current) {
        setConflictCurrent(apiErr.current as ActionTaken);
      } else if (apiErr.status === 409 && apiErr.code === "TICKET_NOT_EDITABLE") {
        setEditBanner("This ticket is closed or cancelled, so actions can't be edited.");
        onTicketNotEditable?.();
      } else if (apiErr.status === 400 && apiErr.fields) {
        setEditErrors(apiErr.fields);
      } else {
        setEditBanner("We couldn't update this action. Your entries are kept — try again.");
      }
    } finally {
      setSubmittingEdit(false);
    }
  }

  function handleReloadLatest() {
    if (!conflictCurrent) return;
    setEditVersion(conflictCurrent.version);
    setEditValues({
      actionAt: toBangkokDateTimeLocal(new Date(conflictCurrent.actionAt)),
      description: conflictCurrent.description,
      result: conflictCurrent.result,
      followUpRequired: conflictCurrent.followUpRequired,
      followUpNote: conflictCurrent.followUpNote ?? "",
      attachmentNotes: conflictCurrent.attachmentNotes ?? "",
    });
    setConflictCurrent(null);
  }

  function handleKeepMyEdits() {
    if (!conflictCurrent) return;
    setEditVersion(conflictCurrent.version);
    setConflictCurrent(null);
  }

  return (
    <section
      id="actions-taken-section"
      className="card p-3 mb-4 action-section"
      aria-label="Actions Taken"
    >
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
        <div className="d-flex align-items-center gap-2">
          <h2 className="h6 mb-0">Actions Taken</h2>
          <span className="badge bg-secondary" aria-label={`${actions.length} actions`}>
            {actions.length}
          </span>
        </div>
        {canWrite && !showCreate && (
          <button
            type="button"
            id="add-action-btn"
            className="btn btn-success btn-sm"
            onClick={openCreatePanel}
          >
            Add action
          </button>
        )}
      </div>

      <p className="text-muted small mb-3">
        {readOnly
          ? "These updates are visible to you and to IT Staff."
          : "Work performed — Visible to the Requester. Use Internal Notes for private remarks."}
      </p>

      {toast && (
        <div className="alert alert-success py-2 px-3 mb-3" role="status">
          {toast}
        </div>
      )}

      {!readOnly && !isEditable && (
        <div className="alert alert-secondary py-2 px-3 mb-3 small" role="status">
          This ticket is {ticketStatus.toLowerCase()}. Reopen it to add or edit actions.
        </div>
      )}

      {/* Inline Create Panel */}
      {canWrite && showCreate && (
        <form
          onSubmit={handleCreateSubmit}
          noValidate
          className="border rounded p-3 mb-3 bg-light"
          aria-label="Add Action Taken"
        >
          <h3 className="h6 mb-3">Record Action Taken</h3>

          {createBanner && (
            <div className="alert alert-danger py-2 px-3" role="alert">
              {createBanner}
            </div>
          )}

          <div className="row g-3">
            <div className="col-12 col-md-6">
              <label htmlFor="create-action-at" className="form-label fw-semibold small">
                Action Date/Time (required)
              </label>
              <input
                ref={createDateInputRef}
                id="create-action-at"
                type="datetime-local"
                className={`form-control ${createErrors.actionAt ? "is-invalid" : ""}`}
                value={createValues.actionAt}
                onChange={(e) => setCreateValues({ ...createValues, actionAt: e.target.value })}
                aria-invalid={Boolean(createErrors.actionAt)}
                aria-describedby={createErrors.actionAt ? "create-action-at-err" : "create-action-at-help"}
              />
              <div id="create-action-at-help" className="form-text">
                Cannot be in the future (Asia/Bangkok)
              </div>
              {createErrors.actionAt && (
                <div id="create-action-at-err" className="invalid-feedback d-block" role="alert">
                  {createErrors.actionAt}
                </div>
              )}
            </div>

            <div className="col-12 col-md-6">
              <div className="form-label fw-semibold small">Performed by</div>
              <div className="p-2 rounded field-readonly">{currentUserName}</div>
              <div className="form-text">Set automatically</div>
            </div>

            <div className="col-12">
              <label htmlFor="create-description" className="form-label fw-semibold small">
                Action Description (required)
              </label>
              <textarea
                id="create-description"
                rows={3}
                maxLength={2000}
                className={`form-control ${createErrors.description ? "is-invalid" : ""}`}
                value={createValues.description}
                onChange={(e) => setCreateValues({ ...createValues, description: e.target.value })}
                aria-invalid={Boolean(createErrors.description)}
                aria-describedby={createErrors.description ? "create-description-err" : undefined}
              />
              <div className="form-text">{createValues.description.length}/2000</div>
              {createErrors.description && (
                <div id="create-description-err" className="invalid-feedback d-block" role="alert">
                  {createErrors.description}
                </div>
              )}
            </div>

            <div className="col-12">
              <label htmlFor="create-result" className="form-label fw-semibold small">
                Result (required)
              </label>
              <textarea
                id="create-result"
                rows={3}
                maxLength={2000}
                className={`form-control ${createErrors.result ? "is-invalid" : ""}`}
                value={createValues.result}
                onChange={(e) => setCreateValues({ ...createValues, result: e.target.value })}
                aria-invalid={Boolean(createErrors.result)}
                aria-describedby={createErrors.result ? "create-result-err" : undefined}
              />
              <div className="form-text">{createValues.result.length}/2000</div>
              {createErrors.result && (
                <div id="create-result-err" className="invalid-feedback d-block" role="alert">
                  {createErrors.result}
                </div>
              )}
            </div>

            <div className="col-12">
              <div className="form-check">
                <input
                  id="create-followup"
                  type="checkbox"
                  className="form-check-input"
                  checked={createValues.followUpRequired}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setCreateValues({
                      ...createValues,
                      followUpRequired: checked,
                      followUpNote: checked ? createValues.followUpNote : "",
                    });
                    if (!checked) {
                      const next = { ...createErrors };
                      delete next.followUpNote;
                      setCreateErrors(next);
                    }
                  }}
                />
                <label htmlFor="create-followup" className="form-check-label small fw-semibold">
                  Follow-Up Required?
                </label>
              </div>
            </div>

            {createValues.followUpRequired && (
              <div className="col-12">
                <label htmlFor="create-followup-note" className="form-label fw-semibold small">
                  Follow-up Note (required)
                </label>
                <textarea
                  id="create-followup-note"
                  rows={2}
                  maxLength={1000}
                  className={`form-control ${createErrors.followUpNote ? "is-invalid" : ""}`}
                  value={createValues.followUpNote}
                  onChange={(e) => setCreateValues({ ...createValues, followUpNote: e.target.value })}
                  aria-invalid={Boolean(createErrors.followUpNote)}
                  aria-describedby={createErrors.followUpNote ? "create-followup-note-err" : undefined}
                />
                <div className="form-text">{createValues.followUpNote.length}/1000</div>
                {createErrors.followUpNote && (
                  <div id="create-followup-note-err" className="invalid-feedback d-block" role="alert">
                    {createErrors.followUpNote}
                  </div>
                )}
              </div>
            )}

            <div className="col-12">
              <label htmlFor="create-attachment-notes" className="form-label fw-semibold small">
                Attachment Notes
              </label>
              <input
                id="create-attachment-notes"
                type="text"
                maxLength={500}
                className={`form-control ${createErrors.attachmentNotes ? "is-invalid" : ""}`}
                placeholder="Which file or image should the reader look for?"
                value={createValues.attachmentNotes}
                onChange={(e) =>
                  setCreateValues({ ...createValues, attachmentNotes: e.target.value })
                }
                aria-invalid={Boolean(createErrors.attachmentNotes)}
                aria-describedby={createErrors.attachmentNotes ? "create-attach-err" : undefined}
              />
              {createErrors.attachmentNotes && (
                <div id="create-attach-err" className="invalid-feedback d-block" role="alert">
                  {createErrors.attachmentNotes}
                </div>
              )}
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
            <button type="submit" className="btn btn-success btn-sm" disabled={submittingCreate}>
              {submittingCreate ? "Saving…" : "Save action"}
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm"
              onClick={handleCancelCreate}
              disabled={submittingCreate}
            >
              {confirmDiscardCreate ? "Discard changes?" : "Cancel"}
            </button>
          </div>
        </form>
      )}

      {/* Inline Edit Panel */}
      {canWrite && editingAction && (
        <form
          onSubmit={handleEditSubmit}
          noValidate
          className="border rounded p-3 mb-3 bg-light"
          aria-label="Edit Action Taken"
        >
          <h3 className="h6 mb-3">Edit Action Taken</h3>

          {conflictCurrent && (
            <div className="conflict-banner mb-3" role="alert">
              <p className="mb-2 fw-semibold">
                {conflictCurrent.performedByName} changed this action while you were editing.
              </p>
              <div className="d-flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-dark"
                  onClick={handleReloadLatest}
                >
                  Reload latest
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-warning"
                  onClick={handleKeepMyEdits}
                >
                  Keep my edits
                </button>
              </div>
            </div>
          )}

          {editBanner && (
            <div className="alert alert-danger py-2 px-3" role="alert">
              {editBanner}
            </div>
          )}

          <div className="row g-3">
            <div className="col-12 col-md-6">
              <label htmlFor="edit-action-at" className="form-label fw-semibold small">
                Action Date/Time (required)
              </label>
              <input
                id="edit-action-at"
                type="datetime-local"
                className={`form-control ${editErrors.actionAt ? "is-invalid" : ""}`}
                value={editValues.actionAt}
                onChange={(e) => setEditValues({ ...editValues, actionAt: e.target.value })}
                aria-invalid={Boolean(editErrors.actionAt)}
                aria-describedby={editErrors.actionAt ? "edit-action-at-err" : undefined}
              />
              {editErrors.actionAt && (
                <div id="edit-action-at-err" className="invalid-feedback d-block" role="alert">
                  {editErrors.actionAt}
                </div>
              )}
            </div>

            <div className="col-12 col-md-6">
              <div className="form-label fw-semibold small">Performed by</div>
              <div className="p-2 rounded field-readonly">{editingAction.performedByName}</div>
            </div>

            <div className="col-12">
              <label htmlFor="edit-description" className="form-label fw-semibold small">
                Action Description (required)
              </label>
              <textarea
                id="edit-description"
                rows={3}
                maxLength={2000}
                className={`form-control ${editErrors.description ? "is-invalid" : ""}`}
                value={editValues.description}
                onChange={(e) => setEditValues({ ...editValues, description: e.target.value })}
                aria-invalid={Boolean(editErrors.description)}
                aria-describedby={editErrors.description ? "edit-description-err" : undefined}
              />
              {editErrors.description && (
                <div id="edit-description-err" className="invalid-feedback d-block" role="alert">
                  {editErrors.description}
                </div>
              )}
            </div>

            <div className="col-12">
              <label htmlFor="edit-result" className="form-label fw-semibold small">
                Result (required)
              </label>
              <textarea
                id="edit-result"
                rows={3}
                maxLength={2000}
                className={`form-control ${editErrors.result ? "is-invalid" : ""}`}
                value={editValues.result}
                onChange={(e) => setEditValues({ ...editValues, result: e.target.value })}
                aria-invalid={Boolean(editErrors.result)}
                aria-describedby={editErrors.result ? "edit-result-err" : undefined}
              />
              {editErrors.result && (
                <div id="edit-result-err" className="invalid-feedback d-block" role="alert">
                  {editErrors.result}
                </div>
              )}
            </div>

            <div className="col-12">
              <div className="form-check">
                <input
                  id="edit-followup"
                  type="checkbox"
                  className="form-check-input"
                  checked={editValues.followUpRequired}
                  onChange={(e) =>
                    setEditValues({
                      ...editValues,
                      followUpRequired: e.target.checked,
                      followUpNote: e.target.checked ? editValues.followUpNote : "",
                    })
                  }
                />
                <label htmlFor="edit-followup" className="form-check-label small fw-semibold">
                  Follow-Up Required?
                </label>
              </div>
            </div>

            {editValues.followUpRequired && (
              <div className="col-12">
                <label htmlFor="edit-followup-note" className="form-label fw-semibold small">
                  Follow-up Note (required)
                </label>
                <textarea
                  id="edit-followup-note"
                  rows={2}
                  maxLength={1000}
                  className={`form-control ${editErrors.followUpNote ? "is-invalid" : ""}`}
                  value={editValues.followUpNote}
                  onChange={(e) => setEditValues({ ...editValues, followUpNote: e.target.value })}
                  aria-invalid={Boolean(editErrors.followUpNote)}
                  aria-describedby={editErrors.followUpNote ? "edit-followup-note-err" : undefined}
                />
                {editErrors.followUpNote && (
                  <div id="edit-followup-note-err" className="invalid-feedback d-block" role="alert">
                    {editErrors.followUpNote}
                  </div>
                )}
              </div>
            )}

            <div className="col-12">
              <label htmlFor="edit-attachment-notes" className="form-label fw-semibold small">
                Attachment Notes
              </label>
              <input
                id="edit-attachment-notes"
                type="text"
                maxLength={500}
                className="form-control"
                value={editValues.attachmentNotes}
                onChange={(e) => setEditValues({ ...editValues, attachmentNotes: e.target.value })}
              />
            </div>
          </div>

          <div className="d-flex gap-2 mt-3">
            <button type="submit" className="btn btn-success btn-sm" disabled={submittingEdit}>
              {submittingEdit ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm"
              onClick={() => {
                setEditingAction(null);
                setConflictCurrent(null);
              }}
              disabled={submittingEdit}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Empty State */}
      {actions.length === 0 ? (
        <p className="text-muted small mb-0">
          {readOnly
            ? "No actions have been recorded yet. IT Staff haven't recorded any actions yet."
            : "No actions have been recorded yet."}
        </p>
      ) : (
        <>
          {/* Desktop Table (>= 992px) */}
          <div className="d-none d-lg-block table-responsive">
            <table className="table table-sm align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">Date / Time</th>
                  <th scope="col">Description</th>
                  <th scope="col">Result</th>
                  <th scope="col">Performed by</th>
                  <th scope="col">Follow-up</th>
                  <th scope="col">Attachment notes</th>
                  {canWrite && <th scope="col">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {actions.map((a) => (
                  <tr key={a.id}>
                    <td className="text-nowrap small">
                      <div>{formatBangkokTimestamp(a.actionAt)}</div>
                      {new Date(a.updatedAt).getTime() > new Date(a.createdAt).getTime() && (
                        <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                          Edited {formatBangkokTimestamp(a.updatedAt)}
                        </div>
                      )}
                    </td>
                    <td style={{ overflowWrap: "anywhere" }}>{a.description}</td>
                    <td style={{ overflowWrap: "anywhere" }}>{a.result}</td>
                    <td className="text-nowrap">
                      <div>{a.performedByName}</div>
                      <span className={`badge badge-role-${a.performedByRole.toLowerCase()}`}>
                        {roleLabel(a.performedByRole)}
                      </span>
                    </td>
                    <td style={{ overflowWrap: "anywhere" }}>
                      {a.followUpRequired ? (
                        <div>
                          <span className="badge-followup">⚑ Follow-up</span>
                          {a.followUpNote && <div className="small mt-1">{a.followUpNote}</div>}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td style={{ overflowWrap: "anywhere" }}>{a.attachmentNotes ?? "—"}</td>
                    {canWrite && (
                      <td>
                        <button
                          type="button"
                          className="btn btn-outline-secondary btn-sm"
                          onClick={() => startEdit(a)}
                        >
                          Edit
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet Stacked Cards (< 992px) */}
          <div className="d-lg-none d-flex flex-column gap-2">
            {actions.map((a) => (
              <article key={a.id} className="action-card">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-1 mb-2">
                  <span className="small fw-semibold">{formatBangkokTimestamp(a.actionAt)}</span>
                  <span className="small">
                    {a.performedByName}{" "}
                    <span className={`badge badge-role-${a.performedByRole.toLowerCase()}`}>
                      {roleLabel(a.performedByRole)}
                    </span>
                  </span>
                </div>
                <div className="mb-1">
                  <strong className="small">Description:</strong> <span>{a.description}</span>
                </div>
                <div className="mb-1">
                  <strong className="small">Result:</strong> <span>{a.result}</span>
                </div>
                {a.followUpRequired && (
                  <div className="mt-2">
                    <span className="badge-followup">⚑ Follow-up</span>
                    {a.followUpNote && <div className="small mt-1">{a.followUpNote}</div>}
                  </div>
                )}
                {a.attachmentNotes && (
                  <div className="small text-muted mt-1">
                    <strong>Attachment notes:</strong> {a.attachmentNotes}
                  </div>
                )}
                {new Date(a.updatedAt).getTime() > new Date(a.createdAt).getTime() && (
                  <div className="small text-muted mt-1">
                    Edited {formatBangkokTimestamp(a.updatedAt)}
                  </div>
                )}
                {canWrite && (
                  <div className="mt-2">
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm"
                      onClick={() => startEdit(a)}
                    >
                      Edit
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
