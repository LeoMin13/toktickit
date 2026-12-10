import { useEffect, useState, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import {
  fetchTicketDetail,
  TicketDetail as TicketDetailType,
  uploadAttachment,
  removeAttachment,
  downloadAttachment,
  fetchComments,
  postComment,
  markProblemResolved,
} from "../api.js";
import { useAuth } from "../context/AuthContext.js";
import type { Comment } from "../types.js";
import ActionsTakenSection from "../components/ActionsTakenSection.js";

type LoadState = "loading" | "loaded" | "not-found" | "error";

export default function TicketDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [state, setState] = useState<LoadState>("loading");
  const [ticket, setTicket] = useState<TicketDetailType | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [resolvedMessage, setResolvedMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user?.id]);

  async function load() {
    if (!user || !id) return;
    setState("loading");

    const [ticketResult, commentsResult] = await Promise.allSettled([
      fetchTicketDetail(Number(id)),
      fetchComments(Number(id)),
    ]);

    // The ticket request is authoritative: it alone decides "not found".
    if (ticketResult.status === "rejected") {
      const message = (ticketResult.reason as Error).message;
      setState(message === "Ticket not found" ? "not-found" : "error");
      return;
    }
    if (commentsResult.status === "rejected") {
      setState("error");
      return;
    }

    setTicket(ticketResult.value);
    setComments(commentsResult.value);
    setState("loaded");
  }

  async function handleAddAttachment(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !ticket || !user) return;

    setUploadError("");
    try {
      await uploadAttachment(ticket.id, file);
      await load();
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRemove(attachmentId: number) {
    if (!user) return;
    const reason = window.prompt("Reason for removing this attachment (minimum 3 characters):");
    if (reason === null) return;
    if (reason.trim().length < 3) {
      setUploadError("Removal reason must be at least 3 characters.");
      return;
    }

    setRemovingId(attachmentId);
    try {
      await removeAttachment(attachmentId, reason.trim());
      await load();
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setRemovingId(null);
    }
  }

  async function handleDownload(attachmentId: number) {
    if (!user) return;
    setDownloadingId(attachmentId);
    setUploadError("");
    try {
      const { blob, filename } = await downloadAttachment(attachmentId);
      const url = URL.createObjectURL(blob);
      const tempLink = document.createElement("a");
      tempLink.href = url;
      tempLink.download = filename;
      document.body.appendChild(tempLink);
      tempLink.click();
      tempLink.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setDownloadingId(null);
    }
  }

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket || newComment.trim().length === 0) return;
    setPostingComment(true);
    try {
      const comment = await postComment(ticket.id, newComment.trim());
      setComments((prev) => [...prev, comment]);
      setNewComment("");
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setPostingComment(false);
    }
  }

  async function handleMarkResolved() {
    if (!ticket) return;
    try {
      await markProblemResolved(ticket.id);
      setResolvedMessage("Thanks — we've flagged this as resolved for IT Staff to confirm.");
    } catch (err) {
      setUploadError((err as Error).message);
    }
  }

  if (state === "loading") return <p role="status">Loading ticket…</p>;

  if (state === "not-found") {
    return (
      <div className="alert alert-warning" role="alert">
        <p className="mb-2">Ticket not found.</p>
        <Link to="/tickets">← Back to My Tickets</Link>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="alert alert-danger" role="alert">
        <p className="mb-2">Unable to load this ticket. Please try again.</p>
        <button className="btn btn-outline-danger btn-sm" onClick={load}>Retry</button>
      </div>
    );
  }

  if (!ticket) return null;

  const activeAttachments = ticket.attachments.filter((a) => !a.isRemoved);
  const removedAttachments = ticket.attachments.filter((a) => a.isRemoved);

  return (
    <div>
      <Link to="/tickets" className="btn btn-outline-secondary btn-sm mb-3">
        ← Back to My Tickets
      </Link>

      <section className="card p-3 mb-4" aria-label="Ticket Information">
        <h1 className="h5 mb-3">Ticket Information</h1>
        <div className="row g-3">
          <ReadOnlyField label="Ticket No." value={ticket.ticketNumber} />
          <ReadOnlyField label="Created Date" value={new Date(ticket.createdAt).toLocaleString()} />
          <ReadOnlyField label="Category" value={ticket.categoryName} />
          <ReadOnlyField label="Related System" value={ticket.relatedSystemName} />
          <div className="col-6 col-md-3">
            <div className="form-label fw-semibold small">Requested Priority</div>
            <span className={`badge badge-priority-${ticket.requestedPriority.toLowerCase()}`}>
              {ticket.requestedPriority}
            </span>
          </div>
          <div className="col-6 col-md-3">
            <div className="form-label fw-semibold small">Current Status</div>
            <span className={`badge badge-status-${ticket.currentStatus.toLowerCase()}`}>
              {ticket.currentStatus.replace(/_/g, " ")}
            </span>
          </div>
          <ReadOnlyField label="Summary" value={ticket.summary} full />
          <ReadOnlyField label="Description" value={ticket.description} full multiline />
        </div>
      </section>

      <section className="card p-3" aria-label="Attachments">
        <h2 className="h6 mb-3">Attachments</h2>
        {ticket.attachments.length === 0 && (
          <p className="text-muted small mb-0">No attachments on this ticket.</p>
        )}

        {activeAttachments.length > 0 && (
          <ul className="list-unstyled mb-3">
            {activeAttachments.map((a) => (
              <li key={a.id} className="d-flex justify-content-between align-items-center py-1 border-bottom">
                <span>{a.originalFileName} ({Math.round(a.sizeBytes / 1024)} KB)</span>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-success"
                    onClick={() => handleDownload(a.id)}
                    disabled={downloadingId === a.id}
                  >
                    {downloadingId === a.id ? "Downloading…" : "Download"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    onClick={() => handleRemove(a.id)}
                    disabled={removingId === a.id}
                  >
                    {removingId === a.id ? "Removing…" : "Remove"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {removedAttachments.length > 0 && (
          <ul className="list-unstyled mb-0 opacity-50">
            {removedAttachments.map((a) => (
              <li key={a.id} className="py-1 border-bottom">
                <div className="d-flex justify-content-between">
                  <span>{a.originalFileName}</span>
                  <span className="badge bg-secondary">Removed</span>
                </div>
                <div className="small text-muted">
                  {a.removalReason} — removed {a.removedAt && new Date(a.removedAt).toLocaleDateString()}
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3">
          <label htmlFor="add-attachment" className="form-label fw-semibold small">
            Add Attachment
          </label>
          <input
            id="add-attachment"
            ref={fileInputRef}
            type="file"
            className="form-control"
            accept=".jpg,.jpeg,.png,.webp,.pdf"
            onChange={handleAddAttachment}
            disabled={activeAttachments.length >= 5}
          />
          {activeAttachments.length >= 5 && (
            <div className="form-text">Maximum of 5 active attachments reached.</div>
          )}
          {uploadError && (
            <div className="alert alert-danger mt-2 py-2 px-3 mb-0" role="alert">
              {uploadError}
            </div>
          )}
        </div>
      </section>

      <div className="mt-4">
        <ActionsTakenSection
          ticketId={ticket.id}
          ticketStatus={ticket.currentStatus}
          actions={ticket.actions ?? []}
          readOnly={true}
          isEditable={false}
        />
      </div>

      <section className="card p-3 mt-4" aria-label="Public Comments">
        <h2 className="h6 mb-1">Public Comments</h2>
        <p className="text-muted small mb-3">Visible to IT Staff</p>

        <ul className="list-unstyled mb-3">
          {comments.map((c) => (
            <li key={c.id} className="p-2 rounded mb-2 comment-public">
              <div className="d-flex justify-content-between">
                <strong>{c.authorName}</strong>
                <span className="small text-muted">{new Date(c.createdAt).toLocaleString()}</span>
              </div>
              <div>{c.content}</div>
            </li>
          ))}
          {comments.length === 0 && <li className="text-muted small">No comments yet.</li>}
        </ul>

        <form onSubmit={handlePostComment} className="d-flex gap-2 mb-3">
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

        {!ticket.problemAppearsResolved ? (
          <button className="btn btn-outline-success btn-sm" onClick={handleMarkResolved}>
            Mark problem as resolved
          </button>
        ) : (
          <p className="text-success small mb-0">✓ You've marked this problem as resolved.</p>
        )}
        {resolvedMessage && <p className="small text-muted mt-2">{resolvedMessage}</p>}
      </section>
    </div>
  );
}

function ReadOnlyField({
  label,
  value,
  full,
  multiline,
}: {
  label: string;
  value: string;
  full?: boolean;
  multiline?: boolean;
}) {
  return (
    <div className={full ? "col-12" : "col-6 col-md-3"}>
      <div className="form-label fw-semibold small">{label}</div>
      <div
        className="p-2 rounded field-readonly"
        style={{ whiteSpace: multiline ? "pre-wrap" : "normal" }}
      >
        {value}
      </div>
    </div>
  );
}