import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.js";
import { fetchRequesterDashboard, type ApiRequestError } from "../api.js";
import type { RequesterDashboardData } from "../types.js";
import { formatBangkokTimestamp } from "../components/ActionsTakenSection.js";

type LoadState = "loading" | "loaded" | "forbidden" | "error";

export default function RequesterDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<LoadState>("loading");
  const [data, setData] = useState<RequesterDashboardData | null>(null);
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
      const res = await fetchRequesterDashboard();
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

  const firstName = user?.name?.split(" ")[0] ?? "there";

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
        <Link to="/queue" className="btn btn-outline-dark btn-sm">
          Go to My Queue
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

  const cards = [
    { label: "Active Tickets", metric: data.metrics.active, hint: null },
    {
      label: "Waiting for you",
      metric: data.metrics.waitingForRequester,
      hint: data.metrics.waitingForRequester.count > 0 ? "Needs your reply" : null,
    },
    { label: "Resolved", metric: data.metrics.resolved, hint: null },
    { label: "Closed", metric: data.metrics.closed, hint: null },
  ];

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h4 mb-1">Welcome back, {firstName}</h1>
          <p className="text-muted small mb-0">
            Here is the latest on your support requests as of{" "}
            {formatBangkokTimestamp(data.generatedAt)}.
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

      {/* 4 Metric Cards */}
      <section aria-label="My Ticket Summary" className="mb-4">
        <div className="row g-3">
          {cards.map(({ label, metric, hint }) => (
            <div key={label} className="col-6 col-lg-3">
              <Link
                to={metric.drilldown}
                className="metric-card h-100"
                aria-label={`${label}: ${metric.count}. View all.`}
              >
                <span className="small text-muted fw-semibold">{label}</span>
                <span className="metric-value my-1">{metric.count}</span>
                {hint && <span className="small text-warning fw-semibold mb-1">{hint}</span>}
                <span className="small text-success">View all</span>
              </Link>
            </div>
          ))}
        </div>
      </section>

      <div className="row g-4">
        <div className="col-12 col-xl-8">
          <section className="card p-3" aria-label="Recently Updated Tickets">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h2 className="h6 mb-0">Recently Updated Tickets</h2>
              <Link to={data.viewAllDrilldown} className="small text-success">
                View all
              </Link>
            </div>
            {data.recentlyUpdated.length === 0 ? (
              <div>
                <p className="text-muted small mb-2">You have no tickets yet.</p>
                <Link to="/tickets/new" className="btn btn-success btn-sm">
                  Create Ticket
                </Link>
              </div>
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
        </div>

        <div className="col-12 col-xl-4">
          <section className="card p-3" aria-label="Quick Actions">
            <h2 className="h6 mb-3">Quick Actions</h2>
            <div className="d-grid gap-2">
              <Link to="/tickets/new" className="btn btn-success btn-sm">
                Create Ticket
              </Link>
              <Link to="/tickets" className="btn btn-outline-secondary btn-sm">
                View My Tickets
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
