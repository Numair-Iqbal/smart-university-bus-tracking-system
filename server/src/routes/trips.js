import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { detectArrivals } from "../lib/geofence.js";

const router = Router();
router.use(requireAuth);

const driverOnly = requireRole("driver");
const adminOnly = requireRole("admin");
const viewerOnly = requireRole("admin", "student");

const isPosInt = (v) => Number.isInteger(v) && v >= 1 && v <= 1_000_000_000;
const inRange = (v, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

router.param("id", (req, res, next, id) => {
  if (!/^[1-9]\d{0,8}$/.test(id)) return res.status(400).json({ error: "Invalid trip id" });
  next();
});

// Driver: load active buses, routes, and current active trip (if any)
router.get("/options", driverOnly, async (req, res) => {
  const [buses, routes, active] = await Promise.all([
    pool.query("SELECT id, plate_number, capacity FROM buses WHERE status = 'active' ORDER BY plate_number"),
    pool.query("SELECT id, name, direction FROM routes ORDER BY id"),
    pool.query(
      `SELECT t.*, COALESCE((SELECT MAX(seq) FROM location_points lp WHERE lp.trip_id = t.id), 0) AS last_seq
       FROM trips t
       WHERE t.driver_id = $1 AND t.status = 'active'
       LIMIT 1`,
      [req.user.id]
    ),
  ]);
  res.json({
    buses: buses.rows,
    routes: routes.rows,
    activeTrip: active.rows[0] || null,
  });
});

// Driver: start a new trip
router.post("/start", driverOnly, async (req, res) => {
  const { bus_id, route_id } = req.body ?? {};
  if (!isPosInt(bus_id) || !isPosInt(route_id)) {
    return res.status(400).json({ error: "Valid bus_id and route_id are required" });
  }

  const [busRes, routeRes] = await Promise.all([
    pool.query("SELECT id, status FROM buses WHERE id = $1", [bus_id]),
    pool.query("SELECT id FROM routes WHERE id = $1", [route_id]),
  ]);

  if (!busRes.rows[0]) return res.status(404).json({ error: "Bus not found" });
  if (busRes.rows[0].status !== "active") {
    return res.status(400).json({ error: "Only active buses can start a trip" });
  }
  if (!routeRes.rows[0]) return res.status(404).json({ error: "Route not found" });

  const result = await pool.query(
    `INSERT INTO trips (bus_id, route_id, driver_id, status)
     VALUES ($1, $2, $3, 'active')
     RETURNING *`,
    [bus_id, route_id, req.user.id]
  );
  res.status(201).json(result.rows[0]);
});

// Driver: end active trip
router.post("/:id/end", driverOnly, async (req, res) => {
  const result = await pool.query(
    `UPDATE trips
     SET status = 'ended', ended_at = now()
     WHERE id = $1 AND driver_id = $2 AND status = 'active'
     RETURNING *`,
    [req.params.id, req.user.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: "Active trip not found" });
  const ended = result.rows[0];
  req.app
    .get("io")
    ?.to("admins")
    .to(`route:${ended.route_id}`)
    .emit("bus:ended", {
      trip_id: ended.id,
      bus_id: ended.bus_id,
      route_id: ended.route_id,
    });
  res.json(ended);
});

// Driver: record GPS point with sequence number (ignores duplicates)
router.post("/:id/locations", driverOnly, async (req, res) => {
  const { seq, latitude, longitude, heading = null, accuracy, speed = null, device_time = null } = req.body ?? {};

  if (!isPosInt(seq)) return res.status(400).json({ error: "seq must be a positive whole number" });
  if (!inRange(latitude, 23.5, 37.5)) {
    return res.status(400).json({ error: "latitude must be between 23.5 and 37.5" });
  }
  if (!inRange(longitude, 60.5, 78)) {
    return res.status(400).json({ error: "longitude must be between 60.5 and 78" });
  }
  if (heading !== null && heading !== undefined && !inRange(heading, 0, 360)) {
    return res.status(400).json({ error: "heading must be between 0 and 360" });
  }
  if (!inRange(accuracy, 0.01, 50)) {
    return res.status(400).json({ error: "GPS accuracy worse than 50 m is rejected" });
  }
  if (speed !== null && speed !== undefined && !(typeof speed === "number" && Number.isFinite(speed) && speed >= 0)) {
    return res.status(400).json({ error: "speed must be a non-negative number" });
  }
  let normalizedDeviceTime = null;
  if (device_time !== null && device_time !== undefined) {
    const parsedTime = typeof device_time === "string" ? Date.parse(device_time) : NaN;
    if (Number.isNaN(parsedTime)) {
      return res.status(400).json({ error: "device_time must be a valid ISO timestamp" });
    }
    normalizedDeviceTime = new Date(parsedTime).toISOString();
  }

  const tripRes = await pool.query(
    `SELECT t.id, t.bus_id, t.route_id, b.plate_number
     FROM trips t
     JOIN buses b ON b.id = t.bus_id
     WHERE t.id = $1 AND t.driver_id = $2 AND t.status = 'active'`,
    [req.params.id, req.user.id]
  );
  const trip = tripRes.rows[0];
  if (!trip) return res.status(404).json({ error: "Active trip not found" });

  const normalizedHeading = heading === null || heading === undefined ? null : heading;
  const normalizedSpeed = speed === null || speed === undefined ? null : speed;
  const insertRes = await pool.query(
    `INSERT INTO location_points (trip_id, seq, latitude, longitude, heading, accuracy, speed, device_time)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (trip_id, seq) DO NOTHING
     RETURNING id, trip_id, seq, latitude, longitude, heading, accuracy, speed, device_time, recorded_at`,
    [req.params.id, seq, latitude, longitude, normalizedHeading, accuracy, normalizedSpeed, normalizedDeviceTime]
  );

  if (insertRes.rowCount === 0) {
    return res.status(200).json({ saved: false, duplicate: true });
  }
  const point = insertRes.rows[0];
  req.app
    .get("io")
    ?.to("admins")
    .to(`route:${trip.route_id}`)
    .emit("bus:location", {
      trip_id: trip.id,
      bus_id: trip.bus_id,
      route_id: trip.route_id,
      plate_number: trip.plate_number,
      seq: point.seq,
      latitude: point.latitude,
      longitude: point.longitude,
      heading: point.heading,
      accuracy: point.accuracy,
      speed: point.speed,
      device_time: point.device_time,
      recorded_at: point.recorded_at,
    });

  try {
    const [stopsRes, pointsRes] = await Promise.all([
      pool.query("SELECT id, latitude, longitude, geofence_radius FROM stops WHERE route_id = $1", [trip.route_id]),
      pool.query(
        "SELECT seq, latitude, longitude, device_time, recorded_at FROM location_points WHERE trip_id = $1 ORDER BY seq DESC LIMIT 2",
        [trip.id]
      ),
    ]);
    const stops = stopsRes.rows;
    const points = pointsRes.rows;
    const arrivals = detectArrivals(stops, points);

    for (const arrival of arrivals) {
      const arrRes = await pool.query(
        `INSERT INTO arrival_events (trip_id, stop_id, arrived_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (trip_id, stop_id) DO NOTHING
         RETURNING trip_id, stop_id, arrived_at`,
        [trip.id, arrival.stop_id, arrival.arrived_at]
      );
      if (arrRes.rowCount > 0) {
        const ev = arrRes.rows[0];
        req.app
          .get("io")
          ?.to("admins")
          .to(`route:${trip.route_id}`)
          .emit("stop:arrived", {
            trip_id: trip.id,
            bus_id: trip.bus_id,
            route_id: trip.route_id,
            plate_number: trip.plate_number,
            stop_id: ev.stop_id,
            arrived_at: ev.arrived_at,
          });
      }
    }
  } catch (geofenceErr) {
    console.error("Geofence arrival check error:", geofenceErr);
  }

  res.status(201).json({ saved: true, duplicate: false, point });
});

// Student & Admin: list active trips with latest known location for ONE route only
router.get("/route/:routeId/active", viewerOnly, async (req, res) => {
  if (!/^[1-9]\d{0,8}$/.test(req.params.routeId)) {
    return res.status(400).json({ error: "Invalid route id" });
  }
  const result = await pool.query(
    `SELECT t.id, t.bus_id, t.route_id, t.started_at,
            b.plate_number, r.name AS route_name, r.direction,
            lp.seq, lp.latitude, lp.longitude, lp.heading, lp.accuracy, lp.speed, lp.device_time, lp.recorded_at
     FROM trips t
     JOIN buses b ON b.id = t.bus_id
     JOIN routes r ON r.id = t.route_id
     LEFT JOIN LATERAL (
       SELECT seq, latitude, longitude, heading, accuracy, speed, device_time, recorded_at
       FROM location_points
       WHERE trip_id = t.id
       ORDER BY seq DESC
       LIMIT 1
     ) lp ON true
     WHERE t.status = 'active' AND t.route_id = $1
     ORDER BY t.started_at DESC`,
    [req.params.routeId]
  );
  res.json(result.rows);
});

// Admin: list active trips with latest known location
router.get("/active", adminOnly, async (req, res) => {
  const result = await pool.query(
    `SELECT t.id, t.bus_id, t.route_id, t.driver_id, t.started_at,
            b.plate_number, r.name AS route_name, r.direction, u.name AS driver_name,
            lp.seq, lp.latitude, lp.longitude, lp.heading, lp.accuracy, lp.speed, lp.device_time, lp.recorded_at
     FROM trips t
     JOIN buses b ON b.id = t.bus_id
     JOIN routes r ON r.id = t.route_id
     JOIN users u ON u.id = t.driver_id
     LEFT JOIN LATERAL (
       SELECT seq, latitude, longitude, heading, accuracy, speed, device_time, recorded_at
       FROM location_points
       WHERE trip_id = t.id
       ORDER BY seq DESC
       LIMIT 1
     ) lp ON true
     WHERE t.status = 'active'
     ORDER BY t.started_at DESC`
  );
  res.json(result.rows);
});

router.use((error, req, res, next) => {
  if (error.code === "23505") {
    return res.status(409).json({ error: "Driver or bus already has an active trip" });
  }
  next(error);
});

export default router;
