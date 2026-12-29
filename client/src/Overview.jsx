import { useState } from "react";
import {
  AlertTriangle,
  Armchair,
  Bus,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  MapPin,
  Route,
  UserCheck,
  Wrench,
} from "lucide-react";

const STATUS_LABELS = {
  active: "Active",
  maintenance: "Maintenance",
  inactive: "Inactive",
};

// Every number on this page is calculated directly from database records
export default function Overview({ buses, routes, users, go }) {
  const [hoveredBusId, setHoveredBusId] = useState(null);

  const drivers = users.filter((u) => u.role === "driver").length;
  const students = users.filter((u) => u.role === "student").length;
  const stops = routes.reduce((sum, r) => sum + r.stops.length, 0);

  const count = (status) => buses.filter((b) => b.status === status).length;
  const active = count("active");
  const maintenance = count("maintenance");
  const inactive = count("inactive");

  const totalSeats = buses.reduce((sum, b) => sum + (Number(b.capacity) || 0), 0);
  const activeSeats = buses
    .filter((b) => b.status === "active")
    .reduce((sum, b) => sum + (Number(b.capacity) || 0), 0);
  const maxSeats = Math.max(1, ...buses.map((b) => Number(b.capacity) || 0));
  const midSeats = maxSeats > 2 ? Math.round(maxSeats / 2) : "";

  const kpis = [
    {
      label: "Total buses",
      value: buses.length,
      sub: `${inactive} inactive`,
      icon: Bus,
      tone: "navy",
      target: "Buses",
    },
    {
      label: "Active buses",
      value: active,
      sub: buses.length ? `${Math.round((active / buses.length) * 100)}% of fleet` : "No buses",
      icon: CheckCircle2,
      tone: "blue",
      target: "Buses",
    },
    {
      label: "Maintenance",
      value: maintenance,
      sub: maintenance ? "Out of service" : "All clear",
      icon: Wrench,
      tone: maintenance ? "amber" : "slate",
      target: "Buses",
    },
    {
      label: "Active capacity",
      value: activeSeats,
      sub: `of ${totalSeats} total seats`,
      icon: Armchair,
      tone: "blue",
      target: "Buses",
    },
    {
      label: "Routes",
      value: routes.length,
      sub: "Configured routes",
      icon: Route,
      tone: "navy",
      target: "Routes & Stops",
    },
    {
      label: "Mapped stops",
      value: stops,
      sub: routes.length ? `Across ${routes.length} route${routes.length === 1 ? "" : "s"}` : "No routes",
      icon: MapPin,
      tone: "blue",
      target: "Routes & Stops",
    },
    {
      label: "Drivers",
      value: drivers,
      sub: "Driver accounts",
      icon: UserCheck,
      tone: "navy",
      target: "Drivers",
    },
    {
      label: "Students",
      value: students,
      sub: "Student accounts",
      icon: GraduationCap,
      tone: "blue",
      target: "Students",
    },
  ];

  const maintenancePlates = buses
    .filter((b) => b.status === "maintenance")
    .map((b) => b.plate_number)
    .slice(0, 3)
    .join(", ");

  const issues = [
    !buses.length && {
      id: "no-buses",
      title: "No buses registered",
      note: "Add your first bus to start fleet operations",
      page: "Buses",
      level: "warn",
    },
    maintenance > 0 && {
      id: "maintenance-buses",
      title: `${maintenance} bus${maintenance > 1 ? "es" : ""} in maintenance`,
      note: maintenance <= 3 ? `Plates: ${maintenancePlates}` : "Currently out of service",
      page: "Buses",
      level: "warn",
    },
    inactive > 0 && {
      id: "inactive-buses",
      title: `${inactive} inactive bus${inactive > 1 ? "es" : ""}`,
      note: "Currently excluded from active capacity",
      page: "Buses",
      level: "info",
    },
    !routes.length && {
      id: "no-routes",
      title: "No routes configured",
      note: "Create a route and assign its stops",
      page: "Routes & Stops",
      level: "warn",
    },
    ...routes
      .filter((r) => (r.stops?.length ?? 0) < 2)
      .map((r) => ({
        id: `route-stops-${r.id}`,
        title: `${r.name} has ${r.stops?.length ?? 0} stop${(r.stops?.length ?? 0) === 1 ? "" : "s"}`,
        note: "Recommended: at least 2 stops per route",
        page: "Routes & Stops",
        level: "warn",
      })),
    active > 0 && drivers === 0 && {
      id: "no-drivers",
      title: "No driver accounts registered",
      note: `${active} active bus${active === 1 ? "" : "es"}, 0 driver accounts`,
      page: "Drivers",
      level: "warn",
    },
    !students && {
      id: "no-students",
      title: "No student accounts",
      note: "Students cannot sign in until accounts are created",
      page: "Students",
      level: "info",
    },
  ].filter(Boolean);

  return (
    <div className="grid">
      <section className="panel wide">
        <div className="panel-head">
          <div>
            <h3>Fleet &amp; Operations Summary</h3>
            <p className="panel-sub">Live totals calculated from registered database records</p>
          </div>
        </div>
        <div className="kpis">
          {kpis.map((item) => {
            const KpiIcon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                className={`kpi-card tone-${item.tone}`}
                onClick={() => go(item.target)}
              >
                <div className="kpi-top">
                  <span>{item.label}</span>
                  <span className={`kpi-icon tone-${item.tone}`}>
                    <KpiIcon size={15} aria-hidden="true" />
                  </span>
                </div>
                <strong>{item.value}</strong>
                <small>{item.sub}</small>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel two">
        <div className="panel-head">
          <div>
            <h3>Seats by Bus</h3>
            <p className="panel-sub">Passenger capacity per registered vehicle</p>
          </div>
          {buses.length > 0 && (
            <div className="legend-inline">
              <span><i className="dot active" />Active</span>
              <span><i className="dot maintenance" />Maintenance</span>
              <span><i className="dot inactive" />Inactive</span>
            </div>
          )}
        </div>

        {buses.length ? (
          <div className="chart-shell">
            <div className="chart-axis" aria-hidden="true">
              <span>{maxSeats}</span>
              <span>{midSeats}</span>
              <span>0</span>
            </div>
            <div className="chart">
              {buses.map((b) => {
                const heightPct = b.capacity > 0 ? Math.max(8, Math.round((b.capacity / maxSeats) * 100)) : 0;
                const isHovered = hoveredBusId === b.id;
                const statusLabel = STATUS_LABELS[b.status] || b.status;
                return (
                  <div
                    className="col"
                    key={b.id}
                    tabIndex={0}
                    aria-label={`${b.plate_number}: ${b.capacity} seats, ${statusLabel}`}
                    onMouseEnter={() => setHoveredBusId(b.id)}
                    onMouseLeave={() => setHoveredBusId(null)}
                    onFocus={() => setHoveredBusId(b.id)}
                    onBlur={() => setHoveredBusId(null)}
                  >
                    {isHovered && (
                      <div className="chart-tooltip" role="status">
                        <strong>{b.plate_number}</strong>
                        <span>{b.capacity} seats · {statusLabel}</span>
                      </div>
                    )}
                    <b>{b.capacity}</b>
                    <div className="bar-track">
                      <i className={b.status} style={{ height: `${heightPct}%` }} />
                    </div>
                    <span title={b.plate_number}>{b.plate_number}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="empty-box">
            <Bus size={24} aria-hidden="true" />
            <p>No buses registered yet.</p>
            <button type="button" className="ghost" onClick={() => go("Buses")}>
              Add first bus
            </button>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Needs Attention</h3>
            <p className="panel-sub">Operational checks from current records</p>
          </div>
          {issues.length > 0 && <span className="count-pill">{issues.length}</span>}
        </div>

        {issues.length ? (
          <div className="alert-list">
            {issues.map((issue) => (
              <button
                type="button"
                className={`alert-item level-${issue.level}`}
                key={issue.id}
                onClick={() => go(issue.page)}
              >
                <AlertTriangle size={16} className="alert-icon" aria-hidden="true" />
                <div className="alert-copy">
                  <strong>{issue.title}</strong>
                  <span>{issue.note}</span>
                </div>
                <ChevronRight size={16} className="alert-arrow" aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : (
          <div className="empty-box success-box">
            <CheckCircle2 size={24} aria-hidden="true" />
            <p>Everything is configured. No operational issues found.</p>
          </div>
        )}
      </section>

      <section className="panel two">
        <div className="panel-head">
          <div>
            <h3>Routes &amp; Stop Sequence</h3>
            <p className="panel-sub">Configured campus routes and ordered stops</p>
          </div>
          <button type="button" className="ghost" onClick={() => go("Routes & Stops")}>
            Manage routes
          </button>
        </div>

        {routes.length ? (
          <div className="route-list">
            {routes.map((r) => {
              const orderedStops = [...(r.stops || [])].sort((a, b) => a.stop_order - b.stop_order);
              return (
                <div className="route-card" key={r.id}>
                  <div className="route-head">
                    <div>
                      <strong>{r.name}</strong>
                      <span className="direction-pill">{r.direction}</span>
                    </div>
                    <small>
                      <MapPin size={13} aria-hidden="true" /> {orderedStops.length} stop{orderedStops.length === 1 ? "" : "s"}
                    </small>
                  </div>
                  {orderedStops.length ? (
                    <ol className="route-stops">
                      {orderedStops.map((s) => (
                        <li key={s.id}>
                          <span className="stop-order">#{s.stop_order}</span>
                          <span>{s.name}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="muted route-empty">No stops added to this route yet.</p>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-box">
            <Route size={24} aria-hidden="true" />
            <p>No routes configured yet.</p>
            <button type="button" className="ghost" onClick={() => go("Routes & Stops")}>
              Create route
            </button>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Bus Status</h3>
            <p className="panel-sub">Availability breakdown across fleet</p>
          </div>
        </div>

        {buses.length ? (
          <>
            <div className="meter-list">
              {["active", "maintenance", "inactive"].map((status) => {
                const qty = count(status);
                const percent = Math.round((qty / buses.length) * 100);
                return (
                  <div className="meter" key={status}>
                    <div className="meter-row">
                      <span className={`status-badge ${status}`}>{STATUS_LABELS[status]}</span>
                      <strong>{qty} ({percent}%)</strong>
                    </div>
                    <div className="meter-track">
                      <i className={status} style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="fleet-mini">
              <h4>Registered Vehicles</h4>
              <ul>
                {buses.slice(0, 5).map((b) => (
                  <li key={b.id}>
                    <span className="plate">{b.plate_number}</span>
                    <span className="muted">{b.capacity} seats</span>
                    <span className={`status-badge ${b.status}`}>{STATUS_LABELS[b.status] || b.status}</span>
                  </li>
                ))}
              </ul>
              {buses.length > 5 && (
                <button type="button" className="ghost full-btn" onClick={() => go("Buses")}>
                  View all {buses.length} buses
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="empty-box">
            <Bus size={24} aria-hidden="true" />
            <p>Add buses to view status distribution.</p>
          </div>
        )}
      </section>
    </div>
  );
}
