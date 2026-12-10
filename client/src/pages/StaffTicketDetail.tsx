import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.js";
import {
  fetchStaffTicketDetail,
  claimTicket,
  setItPriority,
  setTicketStatus,
  postNote,
  postComment,
  type ApiRequestError,
} from "../api.js";
import type { StaffTicketDetail as StaffTicketDetailType, ActionTaken } from "../types.js";
import ActionsTakenSection from "../components/ActionsTakenSection.js";


type LoadState = "loading" | "loaded" | "forbidden" | "not-found" | "error";

const FALLBACK_TRANSITIONS: Record<string, string[]> = {
  NEW: ["OPEN", "IN_PROGRESS", "CANCELLED"],
  OPEN: ["IN_PROGRESS", "WAITING_FOR_REQUESTER", "CANCELLED"],
  IN_PROGRESS: ["OPEN", "WAITING_FOR_REQUESTER", "RESOLVED", "CANCELLED"],
  WAITING_FOR_REQUESTER: ["OPEN", "IN_PROGRESS", "RESOLVED", "CANCELLED"],
  RESOLVED: ["CLOSED", "REOPENED"],
  CLOSED: ["REOPENED"],
  REOPENED: ["OPEN", "IN_PROGRESS", "WAITING_FOR_REQUESTER", "CANCELLED"],
  CANCELLED: ["REOPENED"],
};

export function statusBadgeClass(status: string): string {
  return `badge-status-${status.toLowerCase()}`;
}

export default function StaffTicketDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [state, setState] = useState<LoadState>("loading");
  const [ticket, setTicket] = useState<StaffTicketDetailType | null>(null);
  const [actionError, setActionError] = useState("");
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusError, setStatusError] = useState("");
  const [statusConflict, setStatusConflict] = useState(false);
  const [statusToast, setStatusToast] = useState("");
  const [newNote, setNewNote] = useState("");
  const [postingNote, setPostingNote] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [postingComment, setPostingComment] = useState(false);


  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function load() {
    if (!id) return;
    setState("loading");
    try {
      const data = await fetchStaffTicketDetail(Number(id));
      setTicket(data);
      setStatusConflict(false);
      setStatusError("");
      setState("loaded");
    } catch (err) {
      const msg = (err as Error).message;
      setState(msg === "Forbidden" ? "forbidden" : msg === "Ticket not found" ? "not-found" : "error");
    }
  }

  async function handleClaim() {
    if (!ticket || !user) return;
    setActionError("");
    try {
      await claimTicket(ticket.id, user.id);
      await load();
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  async function handlePriorityChange(e: React.ChangeEvent<HTMLSelectElement>) {
    if (!ticket) return;
    setActionError("");
    try {
      await setItPriority(ticket.id, e.target.value);
      await load();
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  async function handleStatusChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const nextStatus = e.target.value;
    if (!ticket || !nextStatus || statusUpdating) return;

    setActionError("");
    setStatusError("");
    setStatusConflict(false);
    setStatusToast("");
    setStatusUpdating(true);

    try {
      const updated = await setTicketStatus(ticket.id, nextStatus, ticket.version ?? 1);
      setTicket((prev) =>
        prev
          ? {
              ...prev,
              currentStatus: updated.currentStatus,
              version: updated.version,
              updatedAt: updated.updatedAt,
              problemAppearsResolved: updated.problemAppearsResolved,
              allowedTransitions: updated.allowedTransitions,
              isEditable:
                updated.currentStatus !== "CLOSED" && updated.currentStatus !== "CANCELLED",
            }
          : prev
      );
      setStatusToast(`Status changed to ${updated.currentStatus.replaceAll("_", " ")}`);
    } catch (err) {
      const apiErr = err as ApiRequestError;
      if (apiErr.status === 409 && apiErr.code === "STALE_VERSION") {
        setStatusConflict(true);
      } else if (
        apiErr.status === 400 &&
        (apiErr.code === "TRANSITION_NOT_ALLOWED" ||
          apiErr.code === "RESOLUTION_REQUIREMENTS_NOT_MET")
      ) {
        setStatusError(apiErr.message);
      } else {
        setStatusError("We couldn't update the status. Please try again.");
      }
    } finally {
      setStatusUpdating(false);
    }
  }

  async function handlePostNote(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket || newNote.trim().length === 0) return;
    setPostingNote(true);
    try {
      const note = await postNote(ticket.id, newNote.trim());
      setTicket((t) => (t ? { ...t, notes: [...t.notes, note] } : t));
      setNewNote("");
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setPostingNote(false);
    }
  }

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket || newComment.trim().length === 0) return;
    setPostingComment(true);
    try {
      const comment = await postComment(ticket.id, newComment.trim());
      setTicket((t) => (t ? { ...t, comments: [...t.comments, comment] } : t));
      setNewComment("");
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setPostingComment(false);
    }
  }
  

  function handleActionSaved(saved: ActionTaken, mode: "create" | "edit") {
    setTicket((prev) => {
      if (!prev) return prev;
      const existing = prev.actions ?? [];
      const nextActions =
        mode === "create"
          ? existing.some((a) => a.id === saved.id)
            ? existing.map((a) => (a.id === saved.id ? saved : a))
            : [...existing, saved]
          : existing.map((a) => (a.id === saved.id ? saved : a));
      nextActions.sort((a, b) => {
        const diff = new Date(a.actionAt).getTime() - new Date(b.actionAt).getTime();
        return diff !== 0 ? diff : a.id - b.id;
      });
      const nextGate = prev.resolutionGate
        ? {
            failed: prev.resolutionGate.failed.filter((f) => f !== "NO_ACTIONS_TAKEN"),
            met: prev.resolutionGate.failed.filter((f) => f !== "NO_ACTIONS_TAKEN").length === 0,
          }
        : prev.resolutionGate;
      return {
        ...prev,
        actions: nextActions,
        updatedAt: saved.updatedAt,
        resolutionGate: nextGate,
      };
    });
  }

  if (state === "loading") return <p role="status">Loading ticket…</p>;
  if (state === "forbidden")
    return <div className="alert alert-warning">Access denied.</div>;
  if (state === "not-found")
    return (
      <div className="alert alert-warning">
        Ticket not found. <Link to="/queue">Back to My Queue</Link>
      </div>
    );
  if (state === "error")
    return (
      <div className="alert alert-danger">
        <p className="mb-2">Unable to load this ticket.</p>
        <button className="btn btn-outline-danger btn-sm" onClick={load}>Retry</button>
      </div>
    );
  if (!ticket) return null;

  return (
    <div>
      <Link to="/queue" className="btn btn-outline-secondary btn-sm mb-3">← Back to My Queue</Link>

      {actionError && <div className="alert alert-danger">{actionError}</div>}

      <section className="card p-3 mb-4" aria-label="Ticket Information">
        <h1 className="h5 mb-3">Ticket Information</h1>
        <div className="row g-3">
          <div className="col-6 col-md-3">
            <div className="form-label fw-semibold small">Ticket No.</div>
            <div className="p-2 rounded field-readonly">{ticket.ticketNumber}</div>
          </div>
          <div className="col-6 col-md-3">
            <div className="form-label fw-semibold small">Category</div>
            <div className="p-2 rounded field-readonly">{ticket.categoryName}</div>
          </div>
          <div className="col-6 col-md-3">
            <div className="form-label fw-semibold small">Related System</div>
            <div className="p-2 rounded field-readonly">{ticket.relatedSystemName}</div>
          </div>
          <div className="col-6 col-md-3">
            <div className="form-label fw-semibold small">Requester</div>
            <div className="p-2 rounded field-readonly">{ticket.requesterName}</div>
          </div>

          <div className="col-6 col-md-3">
            <div className="form-label fw-semibold small">Requested Priority</div>
            <span className={`badge badge-priority-${ticket.requestedPriority.toLowerCase()}`}>
              {ticket.requestedPriority}
            </span>
          </div>
          <div className="col-6 col-md-3">
            <label className="form-label fw-semibold small" htmlFor="itPriority">IT Priority</label>
            <select id="itPriority" className="form-select" value={ticket.itPriority ?? ""} onChange={handlePriorityChange}>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </div>
          <div className="col-12 col-md-4">
            <div className="form-label fw-semibold small">Current Status</div>
            <div className="mb-2">
              <span
                data-testid="ticket-status-badge"
                className={`badge ${statusBadgeClass(ticket.currentStatus)}`}
              >
                {ticket.currentStatus.replaceAll("_", " ")}
              </span>
            </div>
            <label className="form-label fw-semibold small" htmlFor="status">
              Change Status
            </label>
            <select
              id="status"
              className="form-select form-select-sm"
              value=""
              onChange={handleStatusChange}
              disabled={statusUpdating}
            >
              <option value="">{statusUpdating ? "Updating…" : "Select next status…"}</option>
              {(ticket.allowedTransitions ?? FALLBACK_TRANSITIONS[ticket.currentStatus] ?? []).map(
                (s) => {
                  const gateBlocked = s === "RESOLVED" && ticket.resolutionGate?.met === false;
                  return (
                    <option key={s} value={s} disabled={gateBlocked}>
                      {s.replaceAll("_", " ")}
                    </option>
                  );
                }
              )}
            </select>

            {ticket.resolutionGate?.met === false &&
              (ticket.allowedTransitions ?? FALLBACK_TRANSITIONS[ticket.currentStatus] ?? []).includes(
                "RESOLVED"
              ) && (
                <div className="form-text text-muted mt-1">
                  {ticket.resolutionGate.failed.includes("NO_ACTIONS_TAKEN") && (
                    <div>
                      To resolve: record at least one Action Taken (
                      <a href="#add-action-btn">Add action</a>).
                    </div>
                  )}
                  {ticket.resolutionGate.failed.includes("NO_ACTIVE_OWNER") && (
                    <div>To resolve: assign an active owner.</div>
                  )}
                </div>
              )}

            {statusToast && (
              <div className="alert alert-success py-1 px-2 mt-2 mb-0 small" role="status">
                {statusToast}
              </div>
            )}

            {statusConflict && (
              <div className="conflict-banner mt-2 small" role="alert">
                <p className="mb-2">
                  This ticket was updated by someone else. Reload to see the latest status.
                </p>
                <button type="button" className="btn btn-sm btn-warning" onClick={load}>
                  Reload
                </button>
              </div>
            )}

            {statusError && (
              <div className="alert alert-danger py-1 px-2 mt-2 mb-0 small" role="alert">
                {statusError}
              </div>
            )}
          </div>
          <div className="col-6 col-md-2">
            <div className="form-label fw-semibold small">Ticket Owner</div>
            {ticket.ticketOwnerName ? (
              <div className="p-2 rounded field-readonly">{ticket.ticketOwnerName}</div>
            ) : (
              <button className="btn btn-sm btn-success" onClick={handleClaim}>Claim Ticket</button>
            )}
          </div>

          <div className="col-12">
            <div className="form-label fw-semibold small">Summary</div>
            <div className="p-2 rounded field-readonly">{ticket.summary}</div>
          </div>
          <div className="col-12">
            <div className="form-label fw-semibold small">Description</div>
            <div className="p-2 rounded field-readonly" style={{ whiteSpace: "pre-wrap" }}>{ticket.description}</div>
          </div>
          {ticket.problemAppearsResolved && (
            <div className="col-12">
              <div className="alert alert-success py-2 mb-0">
                The Requester has indicated this problem appears resolved.
              </div>
            </div>
          )}
        </div>
      </section>

      <ActionsTakenSection
        ticketId={ticket.id}
        ticketStatus={ticket.currentStatus}
        actions={ticket.actions ?? []}
        readOnly={false}
        isEditable={
          ticket.isEditable ??
          (ticket.currentStatus !== "CLOSED" && ticket.currentStatus !== "CANCELLED")
        }
        currentUserName={user?.name}
        onActionSaved={handleActionSaved}
        onTicketNotEditable={load}
      />

      <section className="card p-3 mb-4" aria-label="Public Comments">
        <h2 className="h6 mb-3">Public Comments</h2>
        <ul className="list-unstyled mb-0">
          {ticket.comments.map((c) => (
            <li key={c.id} className="p-2 rounded mb-2 comment-public">
              <div className="d-flex justify-content-between">
                <strong>{c.authorName}</strong>
                <span className="small text-muted">{new Date(c.createdAt).toLocaleString()}</span>
              </div>
              <div>{c.content}</div>
            </li>
          ))}
          {ticket.comments.length === 0 && <li className="text-muted small">No comments yet.</li>}
        </ul>
        <form onSubmit={handlePostComment} className="d-flex gap-2 mt-3">
          <input
            className="form-control"
            placeholder="Add a public comment…"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
          />
          <button className="btn btn-success" type="submit" disabled={postingComment}>
            {postingComment ? "Posting…" : "Post"}
          </button>
        </form>
      </section>

      <section className="card p-3" aria-label="Internal Notes">
        <h2 className="h6 mb-1">Internal Notes</h2>
        <p className="text-muted small mb-3">Internal — IT Staff only</p>
        <ul className="list-unstyled mb-3">
          {ticket.notes.map((n) => (
            <li key={n.id} className="p-2 rounded mb-2 note-internal">
              <div className="d-flex justify-content-between">
                <strong>{n.authorName}</strong>
                <span className="small text-muted">{new Date(n.createdAt).toLocaleString()}</span>
              </div>
              <div>{n.content}</div>
            </li>
          ))}
          {ticket.notes.length === 0 && <li className="text-muted small">No internal notes yet.</li>}
        </ul>
        <form onSubmit={handlePostNote} className="d-flex gap-2">
          <input
            className="form-control"
            placeholder="Add an internal note…"
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
          />
          <button className="btn btn-success" type="submit" disabled={postingNote}>
            {postingNote ? "Posting…" : "Post"}
          </button>
        </form>
      </section>
    </div>
  );
}