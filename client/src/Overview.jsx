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

const STATUS_COLORS = {
  active: "#2563eb",
  maintenance: "#d97706",
  inactive: "#64748b",
};

function buildSmoothPaths(points, baseY) {
  if (points.length === 0) return { line: "", area: "" };
  if (points.length === 1) {
    const p = points[0];
    const left = Math.max(44, p.x - 90);
    const right = Math.min(620, p.x + 90);
    const line = `M ${left} ${p.y} L ${right} ${p.y}`;
    const area = `M ${left} ${baseY} L ${left} ${p.y} L ${right} ${p.y} L ${right} ${baseY} Z`;
    return { line, area };
  }

  let line = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    line += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  const last = points[points.length - 1];
  const area = `${line} L ${last.x} ${baseY} L ${points[0].x} ${baseY} Z`;
  return { line, area };
}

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
  const yMax = Math.max(4, Math.ceil(maxSeats / 4) * 4);
  const yTicks = [yMax, Math.round((yMax * 3) / 4), Math.round(yMax / 2), Math.round(yMax / 4), 0];

  const SVG_W = 660;
  const SVG_H = 240;
  const PAD_L = 44;
  const PAD_R = 24;
  const PAD_T = 26;
  const PAD_B = 34;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const PLOT_H = SVG_H - PAD_T - PAD_B;
  const BASE_Y = PAD_T + PLOT_H;

  const chartPoints = buses.map((b, idx) => {
    const cap = Number(b.capacity) || 0;
    const x =
      buses.length === 1
        ? PAD_L + PLOT_W / 2
        : PAD_L + (idx / (buses.length - 1)) * PLOT_W;
    const y = BASE_Y - (cap / yMax) * PLOT_H;
    return { ...b, cap, x, y };
  });
  const { line: areaLinePath, area: areaFillPath } = buildSmoothPaths(chartPoints, BASE_Y);
  const hoveredPoint = chartPoints.find((p) => p.id === hoveredBusId) || null;

  const kpis = [
    {
      label: "Total buses",
      value: buses.length,
      sub: `${inactive} inactive`,
      icon: Bus,
      tone: "blue",
      target: "Buses",
    },
    {
      label: "Active buses",
      value: active,
      sub: buses.length ? `${Math.round((active / buses.length) * 100)}% of fleet` : "No buses",
      icon: CheckCircle2,
      tone: "green",
      target: "Buses",
    },
    {
      label: "Maintenance",
      value: maintenance,
      sub: maintenance ? "Out of service" : "All clear",
      icon: Wrench,
      tone: "amber",
      target: "Buses",
    },
    {
      label: "Active capacity",
      value: activeSeats,
      sub: `of ${totalSeats} total seats`,
      icon: Armchair,
      tone: "violet",
      target: "Buses",
    },
    {
      label: "Routes",
      value: routes.length,
      sub: "Configured routes",
      icon: Route,
      tone: "blue",
      target: "Routes & Stops",
    },
    {
      label: "Mapped stops",
      value: stops,
      sub: routes.length ? `Across ${routes.length} route${routes.length === 1 ? "" : "s"}` : "No routes",
      icon: MapPin,
      tone: "green",
      target: "Routes & Stops",
    },
    {
      label: "Drivers",
      value: drivers,
      sub: "Driver accounts",
      icon: UserCheck,
      tone: "amber",
      target: "Drivers",
    },
    {
      label: "Students",
      value: students,
      sub: "Student accounts",
      icon: GraduationCap,
      tone: "violet",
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
      <section className="kpi-section wide" aria-label="Fleet & Operations Summary">
        <div className="panel-head kpi-section-head">
          <div>
            <h3>Fleet &amp; Operations Summary</h3>
            <p className="panel-sub">Live totals calculated from registered database records</p>
          </div>
        </div>
        <div className="kpis">
          {kpis.map((item, idx) => {
            const KpiIcon = item.icon;
            const isHero = idx === 0;
            return (
              <button
                key={item.label}
                type="button"
                className={`kpi-card ${isHero ? "is-hero" : ""}`}
                onClick={() => go(item.target)}
              >
                <div className="kpi-card-top">
                  <span className={`kpi-icon tone-${item.tone}`}>
                    <KpiIcon size={20} strokeWidth={1.9} aria-hidden="true" />
                  </span>
                </div>
                <span className="kpi-label">{item.label}</span>
                <div className="kpi-value-row">
                  <strong>{item.value}</strong>
                  <small>{item.sub}</small>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel panel-elevated two">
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
          <div className="area-chart-wrap">
            <svg
              className="area-chart-svg"
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              role="img"
              aria-label="Seats by bus capacity chart"
            >
              <defs>
                <linearGradient id="seatsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity="0.42" />
                  <stop offset="55%" stopColor="#3b82f6" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id="seatsLineGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#1e3a8a" />
                  <stop offset="50%" stopColor="#2563eb" />
                  <stop offset="100%" stopColor="#1d4ed8" />
                </linearGradient>
              </defs>

              {yTicks.map((tick) => {
                const y = BASE_Y - (tick / yMax) * PLOT_H;
                return (
                  <g key={tick}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={SVG_W - PAD_R}
                      y2={y}
                      className={tick === 0 ? "chart-axis-line" : "chart-grid-line"}
                    />
                    <text x={PAD_L - 10} y={y + 4} textAnchor="end" className="chart-tick-label">
                      {tick}
                    </text>
                  </g>
                );
              })}

              <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={BASE_Y} className="chart-axis-line" />

              <path d={areaFillPath} fill="url(#seatsAreaGrad)" />
              <path d={areaLinePath} fill="none" stroke="url(#seatsLineGrad)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

              {hoveredPoint && (
                <line
                  x1={hoveredPoint.x}
                  y1={PAD_T}
                  x2={hoveredPoint.x}
                  y2={BASE_Y}
                  stroke="#94a3b8"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
              )}

              {chartPoints.map((pt) => {
                const isHovered = hoveredBusId === pt.id;
                const dotColor = STATUS_COLORS[pt.status] || "#2563eb";
                const statusLabel = STATUS_LABELS[pt.status] || pt.status;
                return (
                  <g
                    key={pt.id}
                    className="chart-point-group"
                    tabIndex={0}
                    role="button"
                    aria-label={`${pt.plate_number}: ${pt.cap} seats, ${statusLabel}`}
                    onMouseEnter={() => setHoveredBusId(pt.id)}
                    onMouseLeave={() => setHoveredBusId(null)}
                    onFocus={() => setHoveredBusId(pt.id)}
                    onBlur={() => setHoveredBusId(null)}
                  >
                    <circle cx={pt.x} cy={pt.y} r="18" fill="transparent" />
                    {isHovered && (
                      <circle cx={pt.x} cy={pt.y} r="10" fill={dotColor} fillOpacity="0.18" />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 6.5 : 5}
                      fill="#ffffff"
                      stroke={dotColor}
                      strokeWidth="3"
                    />
                    <text
                      x={pt.x}
                      y={pt.y - 12}
                      textAnchor="middle"
                      className="chart-point-val"
                    >
                      {pt.cap}
                    </text>
                    <text
                      x={pt.x}
                      y={BASE_Y + 20}
                      textAnchor="middle"
                      className="chart-x-label"
                    >
                      {pt.plate_number}
                    </text>
                  </g>
                );
              })}

              {hoveredPoint && (() => {
                const statusLabel = STATUS_LABELS[hoveredPoint.status] || hoveredPoint.status;
                const boxW = 140;
                const boxH = 40;
                const tx = Math.max(PAD_L, Math.min(SVG_W - PAD_R - boxW, hoveredPoint.x - boxW / 2));
                const ty = Math.max(4, hoveredPoint.y - boxH - 22);
                return (
                  <g className="svg-tooltip" pointerEvents="none">
                    <rect x={tx} y={ty} width={boxW} height={boxH} rx="8" fill="#0f172a" />
                    <text x={tx + 10} y={ty + 16} fill="#ffffff" fontSize="11.5" fontWeight="700">
                      {hoveredPoint.plate_number}
                    </text>
                    <text x={tx + 10} y={ty + 31} fill="#cbd5e1" fontSize="10.5">
                      {hoveredPoint.cap} seats · {statusLabel}
                    </text>
                  </g>
                );
              })()}
            </svg>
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

      <section className="panel panel-elevated">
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
                <span className={`alert-icon-box level-${issue.level}`} aria-hidden="true">
                  <AlertTriangle size={16} />
                </span>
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

      <section className="panel panel-elevated two">
        <div className="panel-head">
          <div>
            <h3>Routes &amp; Stop Sequence</h3>
            <p className="panel-sub">Configured campus routes and ordered stops</p>
          </div>
          <button type="button" className="ghost btn-sm" onClick={() => go("Routes & Stops")}>
            Manage routes
          </button>
        </div>

        {routes.length ? (
          <div className="route-list">
            {routes.map((r) => {
              const orderedStops = [...(r.stops || [])].sort((a, b) => a.stop_order - b.stop_order);
              return (
                <div className="route-card-v2" key={r.id}>
                  <div className="route-head-v2">
                    <div className="route-title-wrap">
                      <span className="route-icon-badge" aria-hidden="true">
                        <Route size={16} />
                      </span>
                      <div>
                        <strong>{r.name}</strong>
                        <span className="direction-pill">{r.direction}</span>
                      </div>
                    </div>
                    <span className="stop-count-pill">
                      <MapPin size={13} aria-hidden="true" />
                      {orderedStops.length} stop{orderedStops.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  {orderedStops.length ? (
                    <ol className={`route-timeline ${orderedStops.length === 1 ? "is-single" : ""}`}>
                      {orderedStops.map((s, idx) => {
                        const isOrigin = idx === 0 && orderedStops.length >= 2;
                        const isDest = idx === orderedStops.length - 1 && orderedStops.length >= 2;
                        const dotCls = isOrigin ? "origin" : isDest ? "dest" : "mid";
                        return (
                          <li key={s.id} className="route-step">
                            <span className={`route-step-dot ${dotCls}`} aria-hidden="true" />
                            <div className="route-step-body">
                              <span className="stop-order">#{s.stop_order}</span>
                              <strong>{s.name}</strong>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <div className="route-empty-box">
                      <span>No stops added to this route yet.</span>
                    </div>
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

      <section className="panel panel-elevated">
        <div className="panel-head">
          <div>
            <h3>Bus Status</h3>
            <p className="panel-sub">Availability breakdown across fleet</p>
          </div>
        </div>

        {buses.length ? (
          <>
            {(() => {
              const total = buses.length;
              const R = 34;
              const C = 2 * Math.PI * R;
              const segments = [
                { key: "active", qty: count("active"), color: "#2563eb" },
                { key: "maintenance", qty: count("maintenance"), color: "#d97706" },
                { key: "inactive", qty: count("inactive"), color: "#94a3b8" },
              ];
              let offset = 0;
              return (
                <div className="status-donut-row">
                  <div className="status-donut-wrap">
                    <svg viewBox="0 0 88 88" className="status-donut-svg" aria-hidden="true">
                      <circle cx="44" cy="44" r={R} fill="none" stroke="#f1f5f9" strokeWidth="10" />
                      {segments.map((seg) => {
                        if (!seg.qty) return null;
                        const len = (seg.qty / total) * C;
                        const el = (
                          <circle
                            key={seg.key}
                            cx="44"
                            cy="44"
                            r={R}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth="10"
                            strokeDasharray={`${len} ${C - len}`}
                            strokeDashoffset={-offset}
                            transform="rotate(-90 44 44)"
                          />
                        );
                        offset += len;
                        return el;
                      })}
                    </svg>
                    <div className="status-donut-center">
                      <strong>{total}</strong>
                      <small>{total === 1 ? "bus" : "buses"}</small>
                    </div>
                  </div>
                  <div className="meter-list compact">
                    {segments.map((seg) => {
                      const percent = Math.round((seg.qty / total) * 100);
                      return (
                        <div className="meter" key={seg.key}>
                          <div className="meter-row">
                            <span className="meter-name">
                              <i className={`dot ${seg.key}`} aria-hidden="true" />
                              {STATUS_LABELS[seg.key]}
                            </span>
                            <strong>{seg.qty} ({percent}%)</strong>
                          </div>
                          <div className="meter-track">
                            <i className={seg.key} style={{ width: `${percent}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div className="fleet-mini">
              <h4>Registered Vehicles</h4>
              <ul>
                {buses.slice(0, 5).map((b) => (
                  <li key={b.id} className="fleet-mini-card">
                    <span className="fleet-bus-icon" aria-hidden="true">
                      <Bus size={15} />
                    </span>
                    <div className="fleet-bus-info">
                      <strong className="plate">{b.plate_number}</strong>
                      <small>{b.capacity} seats</small>
                    </div>
                    <span className={`status-badge ${b.status}`}>
                      <i className="status-dot" aria-hidden="true" />
                      {STATUS_LABELS[b.status] || b.status}
                    </span>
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
