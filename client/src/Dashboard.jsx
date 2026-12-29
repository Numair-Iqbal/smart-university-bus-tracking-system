import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import Manage from "./Manage.jsx";
import Overview from "./Overview.jsx";
import Icon from "./Icon.jsx";

const MENU = [["", ["Overview"]], ["Operations", ["Buses", "Routes & Stops"]], ["Accounts", ["Drivers", "Students"]]];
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

    if (page === "Overview") return <Overview buses={buses} routes={routes} users={users} go={setPage} />;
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
        <div className="brand"><i>UL</i><div><h1>Bus Tracking</h1><small>University of Layyah</small></div></div>
        <nav>
          {MENU.map(([group, pages]) => (
            <div key={group}>
              {group && <p>{group}</p>}
              {pages.map((p) => (
                <button key={p} className={p === page ? "active" : ""} aria-current={p === page ? "page" : undefined}
                  onClick={() => setPage(p)}><Icon name={p} />{p}</button>
              ))}
            </div>
          ))}
        </nav>
        <div className="profile">
          <i>{user.name[0]}</i>
          <div><strong>{user.name}</strong><small>Admin</small></div>
          <button className="ghost" onClick={onLogout}>Log out</button>
        </div>
      </aside>
      <main>
        <header>
          <div>
            <h2>{page === "Overview" ? `Welcome, ${user.name.split(" ")[0]}` : page}</h2>
            <small>{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</small>
          </div>
          <div className="user">
            <button className="ghost" onClick={load}>Refresh</button>
            <button className="primary" onClick={() => setPage("Buses")}>Manage buses</button>
          </div>
        </header>
        {error && <p className="error" role="alert">{error} <button className="ghost" onClick={load}>Retry</button></p>}
        {content()}
      </main>
    </div>
  );
}
