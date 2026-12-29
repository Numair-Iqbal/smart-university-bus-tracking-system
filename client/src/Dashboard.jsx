import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Bus, LogOut, Menu, RefreshCw, X } from "lucide-react";
import { api } from "./api.js";
import Manage from "./Manage.jsx";
import Overview from "./Overview.jsx";
import Icon from "./Icon.jsx";

const MENU = [
  ["", ["Overview"]],
  ["Operations", ["Buses", "Routes & Stops"]],
  ["Accounts", ["Drivers", "Students"]],
];
const BUS = [
  { key: "plate_number", label: "Plate number" },
  { key: "capacity", label: "Capacity", type: "number", min: 1, max: 200 },
  { key: "status", label: "Status", options: ["active", "maintenance", "inactive"] },
];
const ROUTE = [{ key: "name", label: "Route name" }, { key: "direction", label: "Direction" }];
const STOP = [
  { key: "name", label: "Stop name" },
  { key: "latitude", label: "Latitude", type: "number", min: -90, max: 90 },
  { key: "longitude", label: "Longitude", type: "number", min: -180, max: 180 },
  { key: "stop_order", label: "Order", type: "number", min: 1, max: 1000 },
  { key: "geofence_radius", label: "Radius (m)", type: "number", min: 100, max: 300, initial: 200 },
];
const ACCOUNT = [
  { key: "name", label: "Name" },
  { key: "email", label: "Email", type: "email" },
  { key: "password", label: "Password (10+ characters)", type: "password", minLength: 10 },
];

export default function Dashboard({ user, onLogout }) {
  const [page, setPage] = useState("Overview");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [routeId, setRouteId] = useState("");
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
    if (!data) return <p className="muted">{error ? "" : "Loading…"}</p>;
    const { buses, routes, users } = data;
    const byRole = (role) => users.filter((u) => u.role === role);
    const route = routes.find((r) => String(r.id) === routeId) ?? routes[0];

    if (page === "Overview") return <Overview buses={buses} routes={routes} users={users} go={navigate} />;
    if (page === "Buses") return <Manage title="Buses" path="/buses" rows={buses} fields={BUS} onChange={load} />;
    if (page === "Routes & Stops") {
      return (
        <>
          <Manage
            title="Routes"
            path="/routes"
            rows={routes}
            fields={ROUTE}
            onChange={load}
            warning="All stops on this route will also be deleted."
          />
          {route && (
            <>
              <label className="picker">
                Show stops for route
                <select value={route.id} onChange={(e) => setRouteId(e.target.value)}>
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.direction})
                    </option>
                  ))}
                </select>
              </label>
              <Manage
                key={route.id}
                title={`Stops: ${route.name}`}
                path={`/routes/${route.id}/stops`}
                rows={route.stops}
                fields={STOP}
                onChange={load}
              />
            </>
          )}
        </>
      );
    }
    const role = page === "Drivers" ? "driver" : "student";
    return (
      <Manage
        key={role}
        title={page}
        path="/users"
        rows={byRole(role)}
        fields={ACCOUNT}
        extra={{ role }}
        canEdit={false}
        onChange={load}
      />
    );
  }

  return (
    <div className="shell">
      {menuOpen && <div className="drawer-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
      <aside className={menuOpen ? "open" : ""} aria-label="Sidebar navigation">
        <div className="brand-row">
          <div className="brand">
            <i>UL</i>
            <div>
              <h1>Bus Tracking</h1>
              <small>University of Layyah</small>
            </div>
          </div>
          <button
            type="button"
            className="ghost drawer-close"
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
                  <span>{p}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="profile">
          <i aria-hidden="true">{user.name?.[0]?.toUpperCase() || "A"}</i>
          <div className="profile-info">
            <strong title={user.name}>{user.name}</strong>
            <small>Admin</small>
          </div>
          <button type="button" className="ghost logout-btn" onClick={onLogout} title="Log out">
            <LogOut size={15} aria-hidden="true" />
            <span>Log out</span>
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
              <h2>{page === "Overview" ? `Welcome, ${user.name.split(" ")[0]}` : page}</h2>
              <small>{today}</small>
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
