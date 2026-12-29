import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import Manage from "./Manage.jsx";

const PAGES = ["Overview", "Buses", "Routes & Stops", "Drivers", "Students"];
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

  const load = useCallback(async () => {
    try {
      const [buses, routes, users] = await Promise.all([api("/buses"), api("/routes"), api("/users")]);
      setData({ buses, routes, users });
      setError("");
    } catch (err) {
      if (err.status === 401) onLogout();
      else setError(err.message);
    }
  }, [onLogout]);

  useEffect(() => { load(); }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  function content() {
    if (!data) return <p className="muted">{error ? "" : "Loading…"}</p>;
    const { buses, routes, users } = data;
    const byRole = (role) => users.filter((u) => u.role === role);
    const route = routes.find((r) => String(r.id) === routeId) ?? routes[0];

    if (page === "Overview") {
      const cards = [
        ["Buses", buses.length, `${buses.filter((b) => b.status === "active").length} active`],
        ["Routes", routes.length, `${routes.reduce((sum, r) => sum + r.stops.length, 0)} stops`],
        ["Drivers", byRole("driver").length, "registered accounts"],
        ["Students", byRole("student").length, "registered accounts"],
      ];
      return (
        <div className="cards">
          {cards.map(([label, value, note]) => (
            <div className="panel stat" key={label}><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
          ))}
        </div>
      );
    }
    if (page === "Buses") return <Manage title="Buses" path="/buses" rows={buses} fields={BUS} onChange={load} />;
    if (page === "Routes & Stops") {
      return (
        <>
          <Manage title="Routes" path="/routes" rows={routes} fields={ROUTE} onChange={load}
            warning="All stops on this route will also be deleted." />
          {route && (
            <>
              <label className="picker">
                Show stops for route
                <select value={route.id} onChange={(e) => setRouteId(e.target.value)}>
                  {routes.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.direction})</option>)}
                </select>
              </label>
              <Manage key={route.id} title={`Stops: ${route.name}`} path={`/routes/${route.id}/stops`}
                rows={route.stops} fields={STOP} onChange={load} />
            </>
          )}
        </>
      );
    }
    const role = page === "Drivers" ? "driver" : "student";
    return <Manage key={role} title={page} path="/users" rows={byRole(role)} fields={ACCOUNT} extra={{ role }}
      canEdit={false} onChange={load} />;
  }

  return (
    <div className="shell">
      <aside>
        <h1>UL Bus Tracking</h1>
        <nav>
          {PAGES.map((p) => (
            <button key={p} className={p === page ? "active" : ""} aria-current={p === page ? "page" : undefined}
              onClick={() => setPage(p)}>{p}</button>
          ))}
        </nav>
      </aside>
      <main>
        <header>
          <h2>{page}</h2>
          <div className="user"><span>{user.name} · Admin</span><button className="ghost" onClick={onLogout}>Log out</button></div>
        </header>
        {error && <p className="error" role="alert">{error} <button className="ghost" onClick={load}>Retry</button></p>}
        {content()}
      </main>
    </div>
  );
}
