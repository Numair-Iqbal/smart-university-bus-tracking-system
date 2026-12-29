// Every number on this page is calculated from database records
export default function Overview({ buses, routes, users, go }) {
  const drivers = users.filter((u) => u.role === "driver").length;
  const students = users.filter((u) => u.role === "student").length;
  const stops = routes.reduce((sum, r) => sum + r.stops.length, 0);
  const count = (status) => buses.filter((b) => b.status === status).length;
  const active = count("active");
  const seats = buses.reduce((sum, b) => sum + b.capacity, 0);
  const largest = Math.max(1, ...buses.map((b) => b.capacity));

  const kpis = [
    ["Buses", buses.length, "#14684f"], ["Active buses", active, "#8bb512"], ["Seats", seats, "#3a9d8f"],
    ["Routes", routes.length, "#3565c8"], ["Stops", stops, "#d99a06"], ["Drivers", drivers, "#7a5bb5"],
    ["Students", students, "#c2453d"],
  ];

  const issues = [
    !buses.length && ["No buses added", "Add your first bus", "Buses"],
    count("maintenance") && [`${count("maintenance")} in maintenance`, "Not available for trips", "Buses"],
    count("inactive") && [`${count("inactive")} inactive`, "Not available for trips", "Buses"],
    !routes.length && ["No routes added", "Create a route and its stops", "Routes & Stops"],
    ...routes.filter((r) => r.stops.length < 2).map((r) => [`${r.name} has ${r.stops.length} stop(s)`, "A route needs at least 2", "Routes & Stops"]),
    drivers < active && ["Not enough drivers", `${active} active buses, ${drivers} driver accounts`, "Drivers"],
    !students && ["No student accounts", "Students cannot sign in yet", "Students"],
  ].filter(Boolean);

  return (
    <div className="grid">
      <section className="panel wide">
        <h3>Fleet summary</h3>
        <div className="kpis">
          {kpis.map(([label, value, color]) => (
            <div key={label} style={{ borderColor: color }}><span>{label}</span><strong>{value}</strong></div>
          ))}
        </div>
      </section>

      <section className="panel two">
        <h3>Seats by bus</h3>
        {buses.length ? (
          <div className="chart">
            {buses.map((b) => (
              <div className="col" key={b.id}>
                <b>{b.capacity}</b>
                <i className={b.status} style={{ height: `${(b.capacity / largest) * 150}px` }} />
                <span>{b.plate_number}</span>
              </div>
            ))}
          </div>
        ) : <p className="muted">Add a bus to see this chart.</p>}
        <p className="legend"><i className="active" />Active <i className="maintenance" />Maintenance <i className="inactive" />Inactive</p>
      </section>

      <section className="panel">
        <h3>Needs attention <em>{issues.length}</em></h3>
        {issues.length ? issues.map(([title, note, page]) => (
          <button className="alert" key={title} onClick={() => go(page)}>
            <strong>{title}</strong><span>{note}</span>
          </button>
        )) : <p className="muted">Everything is set up.</p>}
      </section>

      <section className="panel two">
        <h3>Routes</h3>
        {routes.length ? routes.map((r) => (
          <div className="route" key={r.id}>
            <p><strong>{r.name}</strong><span>{r.direction}, {r.stops.length} stops</span></p>
            <ol>{r.stops.map((s) => <li key={s.id}>{s.name}</li>)}</ol>
          </div>
        )) : <p className="muted">No routes yet.</p>}
      </section>

      <section className="panel">
        <h3>Bus status</h3>
        {["active", "maintenance", "inactive"].map((status) => {
          const percent = buses.length ? Math.round((count(status) / buses.length) * 100) : 0;
          return (
            <div className="meter" key={status}>
              <p><span>{status}</span><strong>{count(status)} ({percent}%)</strong></p>
              <div><i className={status} style={{ width: `${percent}%` }} /></div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
