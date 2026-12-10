import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.js";
import { fetchStaffDashboard, type ApiRequestError } from "../api.js";
import type { StaffDashboardData } from "../types.js";
import { formatBangkokTimestamp } from "../components/ActionsTakenSection.js";

type LoadState = "loading" | "loaded" | "forbidden" | "error";

export default function StaffDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<LoadState>("loading");
  const [data, setData] = useState<StaffDashboardData | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load(isRefresh = false) {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setState("loading");
    }

    try {
      const res = await fetchStaffDashboard();
      setData(res);
      setState("loaded");
    } catch (err) {
      const apiErr = err as ApiRequestError;
      if (apiErr.status === 401) {
        navigate("/login", { replace: true });
        return;
      }
      if (apiErr.status === 403 && apiErr.code === "PASSWORD_CHANGE_REQUIRED") {
        navigate("/change-password", { replace: true });
        return;
      }
      if (apiErr.status === 403) {
        setState("forbidden");
        return;
      }
      setState("error");
    } finally {
      setRefreshing(false);
    }
  }

  const firstName = user?.name?.split(" ")[0] ?? "Staff";

  if (state === "loading" && !data) {
    return (
      <div role="status" className="py-4 text-center text-muted">
        <div className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
        Loading dashboard…
      </div>
    );
  }

  if (state === "forbidden") {
    return (
      <div className="alert alert-warning" role="alert">
        <p className="mb-2">You do not have access to this dashboard.</p>
        <Link to="/tickets" className="btn btn-outline-dark btn-sm">
          Go to My Tickets
        </Link>
      </div>
    );
  }

  if (state === "error" && !data) {
    return (
      <div className="alert alert-danger" role="alert">
        <p className="mb-2">We couldn't load the dashboard. Please try again.</p>
        <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => load(false)}>
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const statusCards = [
    { label: "New", metric: data.metrics.byStatus.NEW },
    { label: "Open", metric: data.metrics.byStatus.OPEN },
    { label: "In Progress", metric: data.metrics.byStatus.IN_PROGRESS },
    { label: "Waiting for Requester", metric: data.metrics.byStatus.WAITING_FOR_REQUESTER },
    { label: "Reopened", metric: data.metrics.byStatus.REOPENED },
    { label: "My Assigned", metric: data.metrics.myAssigned },
  ];

  const priorityCards = [
    { label: "High", badge: "badge-priority-high", metric: data.metrics.byItPriority.HIGH },
    { label: "Medium", badge: "badge-priority-medium", metric: data.metrics.byItPriority.MEDIUM },
    { label: "Low", badge: "badge-priority-low", metric: data.metrics.byItPriority.LOW },
  ];

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h4 mb-1">Welcome back, {firstName}</h1>
          <p className="text-muted small mb-0">
            Here is your service desk overview as of {formatBangkokTimestamp(data.generatedAt)}.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline-secondary btn-sm"
          onClick={() => load(true)}
          disabled={refreshing}
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {/* Status & My Assigned Cards */}
      <section aria-label="Ticket Status Overview" className="mb-4">
        <div className="row g-3">
          {statusCards.map(({ label, metric }) => (
            <div key={label} className="col-6 col-md-4 col-xl-2">
              <Link
                to={metric.drilldown}
                className="metric-card h-100"
                aria-label={`${label}: ${metric.count}. View all.`}
              >
                <span className="small text-muted fw-semibold">{label}</span>
                <span className="metric-value my-1">{metric.count}</span>
                <span className="small text-success">View all</span>
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Attention Cards: Unassigned + IT Priority */}
      <section aria-label="Attention Metrics" className="mb-4">
        <div className="row g-3">
          <div className="col-12 col-md-4">
            <Link
              to={data.metrics.unassigned.drilldown}
              className="metric-card h-100"
              aria-label={`Unassigned Tickets: ${data.metrics.unassigned.count}. View all.`}
            >
              <span className="small text-muted fw-semibold">Unassigned</span>
              <span className="metric-value my-1">{data.metrics.unassigned.count}</span>
              <span className="small text-success">View all</span>
            </Link>
          </div>
          <div className="col-12 col-md-8">
            <div className="card p-3 h-100">
              <div className="small text-muted fw-semibold mb-2">Active Tickets by IT Priority</div>
              <div className="row g-2">
                {priorityCards.map(({ label, badge, metric }) => (
                  <div key={label} className="col-4">
                    <Link
                      to={metric.drilldown}
                      className="metric-card h-100 p-2"
                      aria-label={`${label} IT Priority: ${metric.count}. View all.`}
                    >
                      <span className={`badge ${badge} align-self-start mb-1`}>{label}</span>
                      <span className="metric-value">{metric.count}</span>
                      <span className="small text-success">View all</span>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Lists + Quick Actions */}
      <div className="row g-4">
        <div className="col-12 col-xl-8 d-flex flex-column gap-4">
          {/* Urgent Tickets */}
          <section className="card p-3" aria-label="Urgent Tickets">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h2 className="h6 mb-0">Urgent (High IT Priority)</h2>
              <Link to={data.metrics.byItPriority.HIGH.drilldown} className="small text-success">
                View all
              </Link>
            </div>
            {data.urgentTickets.length === 0 ? (
              <p className="text-muted small mb-0">No tickets need attention right now.</p>
            ) : (
              <ul className="list-group list-group-flush">
                {data.urgentTickets.map((t) => (
                  <li key={t.id} className="list-group-item px-0">
                    <Link
                      to={t.drilldown}
                      className="text-decoration-none text-dark d-flex flex-wrap justify-content-between align-items-center gap-2"
                    >
                      <div>
                        <div className="fw-semibold small">{t.ticketNumber}</div>
                        <div>{t.summary}</div>
                      </div>
                      <div className="d-flex align-items-center gap-2">
                        <span className={`badge badge-status-${t.currentStatus.toLowerCase()}`}>
                          {t.currentStatus.replaceAll("_", " ")}
                        </span>
                        <span className="small text-muted">
                          {formatBangkokTimestamp(t.updatedAt)}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Recently Updated Tickets */}
          <section className="card p-3" aria-label="Recently Updated Tickets">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h2 className="h6 mb-0">Recently Updated Tickets</h2>
              <Link to="/queue" className="small text-success">
                View all
              </Link>
            </div>
            {data.recentlyUpdated.length === 0 ? (
              <p className="text-muted small mb-0">No tickets need attention right now.</p>
            ) : (
              <ul className="list-group list-group-flush">
                {data.recentlyUpdated.map((t) => (
                  <li key={t.id} className="list-group-item px-0">
                    <Link
                      to={t.drilldown}
                      className="text-decoration-none text-dark d-flex flex-wrap justify-content-between align-items-center gap-2"
                    >
                      <div>
                        <div className="fw-semibold small">{t.ticketNumber}</div>
                        <div>{t.summary}</div>
                      </div>
                      <div className="d-flex align-items-center gap-2">
                        <span className={`badge badge-status-${t.currentStatus.toLowerCase()}`}>
                          {t.currentStatus.replaceAll("_", " ")}
                        </span>
                        <span className="small text-muted">
                          {formatBangkokTimestamp(t.updatedAt)}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* My Recent Actions */}
          <section className="card p-3" aria-label="My Recent Actions">
            <h2 className="h6 mb-2">My Recent Actions</h2>
            {data.myRecentActions.length === 0 ? (
              <p className="text-muted small mb-0">You have not recorded any actions yet.</p>
            ) : (
              <ul className="list-group list-group-flush">
                {data.myRecentActions.map((a) => (
                  <li key={a.id} className="list-group-item px-0">
                    <Link
                      to={a.drilldown}
                      className="text-decoration-none text-dark d-flex flex-wrap justify-content-between align-items-start gap-2"
                    >
                      <div>
                        <div className="small fw-semibold">
                          {a.ticketNumber} · {formatBangkokTimestamp(a.actionAt)}
                        </div>
                        <div className="small">{a.descriptionPreview}</div>
                      </div>
                      {a.followUpRequired && <span className="badge-followup">⚑ Follow-up</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Sidebar: Quick Actions + Admin User Counts */}
        <div className="col-12 col-xl-4 d-flex flex-column gap-4">
          <section className="card p-3" aria-label="Quick Actions">
            <h2 className="h6 mb-3">Quick Actions</h2>
            <div className="d-grid gap-2">
              <Link to="/queue" className="btn btn-outline-success btn-sm">
                Open Queue
              </Link>
              <Link
                to={data.metrics.unassigned.drilldown}
                className="btn btn-outline-secondary btn-sm"
              >
                View Unassigned
              </Link>
              <Link
                to={data.metrics.myAssigned.drilldown}
                className="btn btn-outline-secondary btn-sm"
              >
                View My Assigned
              </Link>
            </div>
          </section>

          {user?.role === "ADMIN" && data.userCounts && (
            <section aria-label="User Accounts">
              <Link
                to={data.userCounts.drilldown}
                className="metric-card"
                aria-label="User accounts. Manage users."
              >
                <span className="fw-semibold mb-2">User accounts</span>
                <span className="small text-muted">
                  Requesters {data.userCounts.REQUESTER} · IT Staff {data.userCounts.IT_STAFF} ·
                  Administrators {data.userCounts.ADMIN} · Inactive {data.userCounts.inactive}
                </span>
                <span className="small text-success mt-2">Manage users</span>
              </Link>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
