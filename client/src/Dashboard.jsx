import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Bus, LogOut, MapPin, Menu, RefreshCw, X } from "lucide-react";
import { io } from "socket.io-client";
import { api } from "./api.js";
import Manage from "./Manage.jsx";
import Overview from "./Overview.jsx";
import RouteMap from "./RouteMap.jsx";
import Icon from "./Icon.jsx";

const MENU = [
  ["", ["Overview"]],
  ["Operations", ["Live Map", "Buses", "Routes & Stops"]],
  ["Accounts", ["Drivers", "Students"]],
];
const BUS = [
  { key: "plate_number", label: "Plate number", maxLength: 20, placeholder: "e.g. UL-101" },
  { key: "capacity", label: "Capacity", type: "number", min: 1, max: 200, placeholder: "1–200", format: "seats" },
  { key: "status", label: "Status", options: ["active", "maintenance", "inactive"], format: "status" },
];
const ROUTE = [
  { key: "name", label: "Route name", maxLength: 100, placeholder: "e.g. City Campus Loop" },
  { key: "direction", label: "Direction", maxLength: 50, placeholder: "e.g. Inbound" },
];
const STOP = [
  { key: "name", label: "Stop name", maxLength: 100, placeholder: "e.g. Main Gate" },
  { key: "latitude", label: "Latitude", type: "number", min: 23.5, max: 37.5, hint: "23.5–37.5", placeholder: "e.g. 30.96000", format: "coord" },
  { key: "longitude", label: "Longitude", type: "number", min: 60.5, max: 78, hint: "60.5–78", placeholder: "e.g. 70.94000", format: "coord" },
  { key: "stop_order", label: "Order", type: "number", min: 1, max: 1000, placeholder: "1–1000", format: "order" },
  { key: "geofence_radius", label: "Radius (m)", type: "number", min: 100, max: 300, initial: 200, hint: "100–300 m", format: "meters" },
];
const ACCOUNT = [
  { key: "name", label: "Name", maxLength: 100, placeholder: "Full name" },
  { key: "email", label: "Email", type: "email", maxLength: 255, placeholder: "name@university.edu" },
  { key: "password", label: "Password", type: "password", minLength: 10, maxLength: 72, hint: "10–72 characters", placeholder: "Minimum 10 characters" },
];

const SIGNAL_TIMEOUT_MS = 30000;

function pointTimeMs(point) {
  const raw = point?.device_time || point?.recorded_at;
  const parsed = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

function isNewerPoint(prev, next) {
  if (!next || !Number.isFinite(Number(next.latitude)) || !Number.isFinite(Number(next.longitude))) {
    return false;
  }
  if (!prev) return true;
  const nextSeq = Number(next.seq) || 0;
  const prevSeq = Number(prev.seq) || 0;
  if (nextSeq > prevSeq) return true;
  if (nextSeq < prevSeq) return false;
  return pointTimeMs(next) > pointTimeMs(prev);
}

export default function Dashboard({ user, onLogout }) {
  const [page, setPage] = useState("Overview");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [routeId, setRouteId] = useState("");
  const [pickedCoords, setPickedCoords] = useState(null);
  const [activeTrips, setActiveTrips] = useState({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [today] = useState(() =>
    new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })
  );

  const fetchAll = useCallback(async () => {
    const [buses, routes, users] = await Promise.all([api("/buses"), api("/routes"), api("/users")]);
    return { buses, routes, users };
  }, []);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await fetchAll();
      setData(next);
      setError("");
    } catch (err) {
      if (err.status === 401) onLogout();
      else setError(err.message);
    } finally {
      setRefreshing(false);
    }
  }, [fetchAll, onLogout]);

  useEffect(() => {
    let cancelled = false;
    fetchAll()
      .then((next) => {
        if (!cancelled) {
          setData(next);
          setError("");
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) onLogout();
        else setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [page, fetchAll, onLogout]);

  useEffect(() => {
    if (page !== "Live Map") return;
    let cancelled = false;

    const loadActiveTrips = () => {
      api("/trips/active")
        .then((rows) => {
          if (cancelled) return;
          setActiveTrips((prev) => {
            const next = {};
            for (const row of rows) {
              const key = String(row.id);
              const existing = prev[key];
              if (existing && !isNewerPoint(existing, row)) {
                next[key] = existing;
              } else {
                next[key] = {
                  ...row,
                  trip_id: row.id,
                  receivedAtMs: pointTimeMs(row) || Date.now(),
                };
              }
            }
            return next;
          });
        })
        .catch((err) => {
          if (!cancelled && err.status === 401) onLogout();
        });
    };

    loadActiveTrips();

    const token = sessionStorage.getItem("token");
    const socket = io({ auth: { token } });

    socket.on("connect", loadActiveTrips);
    socket.on("bus:location", (point) => {
      if (cancelled) return;
      const key = String(point.trip_id);
      setActiveTrips((prev) => {
        const existing = prev[key];
        if (!isNewerPoint(existing, point)) return prev;
        return {
          ...prev,
          [key]: {
            ...point,
            receivedAtMs: Date.now(),
          },
        };
      });
    });

    socket.on("bus:ended", ({ trip_id }) => {
      if (cancelled) return;
      setActiveTrips((prev) => {
        const next = { ...prev };
        delete next[String(trip_id)];
        return next;
      });
    });

    const clock = window.setInterval(() => setNowMs(Date.now()), 5000);

    return () => {
      cancelled = true;
      window.clearInterval(clock);
      socket.disconnect();
    };
  }, [page, onLogout]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  function navigate(nextPage) {
    setPage(nextPage);
    setMenuOpen(false);
  }

  function content() {
    if (!data) {
      if (error) return null;
      return (
        <div className="panel loading-panel" aria-busy="true">
          <RefreshCw size={20} className="spin" aria-hidden="true" />
          <span>Loading transport data…</span>
        </div>
      );
    }
    const { buses, routes, users } = data;
    const byRole = (role) => users.filter((u) => u.role === role);
    const route = routes.find((r) => String(r.id) === routeId) ?? routes[0];

    if (page === "Overview") return <Overview buses={buses} routes={routes} users={users} go={navigate} />;
    if (page === "Live Map") {
      const routeTrip = route
        ? Object.values(activeTrips).find((t) => String(t.route_id) === String(route.id))
        : null;
      const hasPosition =
        routeTrip &&
        Number.isFinite(Number(routeTrip.latitude)) &&
        Number.isFinite(Number(routeTrip.longitude));
      const lastMs = routeTrip ? pointTimeMs(routeTrip) || routeTrip.receivedAtMs || 0 : 0;
      const signalLost = Boolean(routeTrip && hasPosition && nowMs - lastMs >= SIGNAL_TIMEOUT_MS);
      const updatedAt = lastMs ? new Date(lastMs).toLocaleTimeString() : "";

      const liveBus = hasPosition
        ? {
            latitude: Number(routeTrip.latitude),
            longitude: Number(routeTrip.longitude),
            heading: routeTrip.heading,
            label: routeTrip.plate_number,
            updatedAt,
            signalLost,
          }
        : null;

      return (
        <RouteMap
          mode="live"
          routes={routes}
          route={route}
          onSelectRoute={(id) => setRouteId(id)}
          liveBus={liveBus}
        />
      );
    }
    if (page === "Buses") {
      return (
        <Manage
          title="Buses"
          singular="bus"
          subtitle="Register fleet vehicles, seat capacities, and operational status"
          path="/buses"
          rows={buses}
          fields={BUS}
          filterKey="status"
          filterOptions={["active", "maintenance", "inactive"]}
          onChange={load}
        />
      );
    }
    if (page === "Routes & Stops") {
      return (
        <div className="routes-workspace">
          <Manage
            title="Routes"
            singular="route"
            subtitle="Select a route row to inspect or manage its stops"
            path="/routes"
            rows={routes}
            fields={ROUTE}
            selectedRowId={route?.id ?? null}
            onSelectRow={(r) => {
              setRouteId(String(r.id));
              setPickedCoords(null);
            }}
            onChange={load}
            warning="All stops on this route will also be deleted."
          />
          {route ? (
            <div className="stops-column">
              <div className="panel route-picker-card">
                <div className="route-picker-info">
                  <MapPin size={18} aria-hidden="true" />
                  <div>
                    <strong>Active Route: {route.name}</strong>
                    <small>
                      {route.direction} · {route.stops.length} stop{route.stops.length === 1 ? "" : "s"}
                    </small>
                  </div>
                </div>
                <label className="picker">
                  Switch route
                  <select
                    value={route.id}
                    onChange={(e) => {
                      setRouteId(e.target.value);
                      setPickedCoords(null);
                    }}
                  >
                    {routes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.direction}) — {r.stops.length} stop{r.stops.length === 1 ? "" : "s"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <RouteMap route={route} pickedCoords={pickedCoords} onPickCoords={setPickedCoords} />
              <Manage
                key={route.id}
                title={`Stops: ${route.name}`}
                singular="stop"
                subtitle={`${route.direction} · Ordered stops and geofence radius`}
                path={`/routes/${route.id}/stops`}
                rows={[...(route.stops || [])].sort((a, b) => a.stop_order - b.stop_order)}
                fields={STOP}
                prefill={pickedCoords}
                onChange={() => {
                  setPickedCoords(null);
                  return load();
                }}
              />
            </div>
          ) : (
            <section className="panel">
              <p className="muted">Create a route first to configure its stops.</p>
            </section>
          )}
        </div>
      );
    }
    const role = page === "Drivers" ? "driver" : "student";
    return (
      <Manage
        key={role}
        title={page}
        singular={role}
        subtitle={`Create, update, or remove ${role} accounts`}
        path="/users"
        rows={byRole(role)}
        fields={ACCOUNT}
        extra={{ role }}
        roleBadge={role}
        onChange={load}
      />
    );
  }

  const navCounts = data
    ? {
        Buses: data.buses.length,
        "Routes & Stops": data.routes.length,
        Drivers: data.users.filter((u) => u.role === "driver").length,
        Students: data.users.filter((u) => u.role === "student").length,
      }
    : {};

  return (
    <div className="shell">
      {menuOpen && <div className="drawer-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
      <aside className={menuOpen ? "open" : ""} aria-label="Sidebar navigation">
        <div className="brand-row">
          <div className="brand">
            <span className="brand-icon" aria-hidden="true">
              <Bus size={19} />
            </span>
            <div>
              <h1>UL Transport</h1>
              <small>University of Layyah</small>
            </div>
          </div>
          <button
            type="button"
            className="drawer-close"
            onClick={() => setMenuOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <nav>
          {MENU.map(([group, pages]) => (
            <div key={group || "main"}>
              {group && <p>{group}</p>}
              {pages.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={p === page ? "active" : ""}
                  aria-current={p === page ? "page" : undefined}
                  onClick={() => navigate(p)}
                >
                  <Icon name={p} />
                  <span className="nav-label">{p}</span>
                  {navCounts[p] !== undefined && <span className="nav-count">{navCounts[p]}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="profile-box">
          <div className="profile">
            <i aria-hidden="true">{user.name?.[0]?.toUpperCase() || "A"}</i>
            <div className="profile-info">
              <strong title={user.name}>{user.name}</strong>
              <small>Transport Admin</small>
            </div>
          </div>
          <button type="button" className="logout-btn" onClick={onLogout}>
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
      <main>
        <header>
          <div className="header-left">
            <button
              type="button"
              className="ghost menu-btn"
              onClick={() => setMenuOpen(true)}
              aria-label="Open navigation"
              aria-expanded={menuOpen}
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <div>
              {page !== "Overview" && (
                <span className="breadcrumb">
                  {page === "Live Map" || page === "Buses" || page === "Routes & Stops"
                    ? "Operations"
                    : "Accounts"}{" "}
                  / {page}
                </span>
              )}
              <h2>{page === "Overview" ? "Transport Operations Overview" : page}</h2>
              <small>{page === "Overview" ? `University of Layyah · ${today}` : today}</small>
            </div>
          </div>
          <div className="user">
            <button type="button" className="ghost" onClick={load} disabled={refreshing}>
              <RefreshCw size={15} className={refreshing ? "spin" : ""} aria-hidden="true" />
              <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
            </button>
            {page !== "Buses" && (
              <button type="button" className="primary" onClick={() => navigate("Buses")}>
                <Bus size={15} aria-hidden="true" />
                <span>Manage buses</span>
              </button>
            )}
          </div>
        </header>
        {error && (
          <p className="error banner-error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error}</span>
            <button type="button" className="ghost" onClick={load} disabled={refreshing}>
              Retry
            </button>
          </p>
        )}
        {content()}
      </main>
    </div>
  );
}
