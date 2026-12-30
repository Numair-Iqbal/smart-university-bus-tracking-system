import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);
const adminOnly = requireRole("admin");

const text = (value) => (typeof value === "string" ? value.trim() : "");
const inRange = (value, min, max) =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

function readRoute(body = {}) {
  const name = text(body.name);
  const direction = text(body.direction);
  const line = body.ordered_polyline; // optional: [[latitude, longitude], ...]

  if (!name || name.length > 100) return { error: "name is required (max 100 characters)" };
  if (!direction || direction.length > 50) return { error: "direction is required (max 50 characters)" };
  const validPoint = (p) => Array.isArray(p) && p.length === 2 && inRange(p[0], -90, 90) && inRange(p[1], -180, 180);
  if (line !== undefined && !(Array.isArray(line) && line.every(validPoint))) {
    return { error: "ordered_polyline must be a list of [latitude, longitude]" };
  }
  return { values: [name, direction, line === undefined ? null : JSON.stringify(line)] };
}

function readStop(body = {}) {
  const name = text(body.name);
  const { latitude, longitude, stop_order, geofence_radius = 200 } = body;

  if (!name || name.length > 100) return { error: "name is required (max 100 characters)" };
  if (!inRange(latitude, 23.5, 37.5)) {
    return { error: "latitude must be a number from 23.5 to 37.5" };
  }
  if (!inRange(longitude, 60.5, 78)) {
    return { error: "longitude must be a number from 60.5 to 78" };
  }
  if (!Number.isInteger(stop_order) || !inRange(stop_order, 1, 1000)) {
    return { error: "stop_order must be a whole number from 1 to 1000" };
  }
  if (!Number.isInteger(geofence_radius) || !inRange(geofence_radius, 100, 300)) {
    return { error: "geofence_radius must be from 100 to 300" };
  }
  return { values: [name, latitude, longitude, stop_order, geofence_radius] };
}

const checkId = (req, res, next, id) =>
  /^[1-9]\d{0,8}$/.test(id) ? next() : res.status(400).json({ error: "Invalid id" });
router.param("id", checkId);
router.param("stopId", checkId);

router.get("/", async (req, res) => {
  const result = await pool.query(
    `SELECT r.*, COALESCE(json_agg(s ORDER BY s.stop_order) FILTER (WHERE s.id IS NOT NULL), '[]') AS stops
     FROM routes r LEFT JOIN stops s ON s.route_id = r.id
     GROUP BY r.id ORDER BY r.id`
  );
  res.json(result.rows);
});

router.post("/", adminOnly, async (req, res) => {
  const route = readRoute(req.body);
  if (route.error) return res.status(400).json({ error: route.error });
  const result = await pool.query(
    `INSERT INTO routes (name, direction, ordered_polyline)
     VALUES ($1, $2, COALESCE($3::jsonb, '[]'::jsonb)) RETURNING *`,
    route.values
  );
  res.status(201).json(result.rows[0]);
});

router.put("/:id", adminOnly, async (req, res) => {
  const route = readRoute(req.body);
  if (route.error) return res.status(400).json({ error: route.error });
  const result = await pool.query(
    `UPDATE routes SET name = $1, direction = $2, ordered_polyline = COALESCE($3::jsonb, ordered_polyline)
     WHERE id = $4 RETURNING *`,
    [...route.values, req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: "Route not found" });
  res.json(result.rows[0]);
});

router.delete("/:id", adminOnly, async (req, res) => {
  const result = await pool.query("DELETE FROM routes WHERE id = $1", [req.params.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: "Route not found" });
  res.status(204).end();
});

router.post("/:id/stops", adminOnly, async (req, res) => {
  const stop = readStop(req.body);
  if (stop.error) return res.status(400).json({ error: stop.error });
  const result = await pool.query(
    `INSERT INTO stops (name, latitude, longitude, stop_order, geofence_radius, route_id)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [...stop.values, req.params.id]
  );
  res.status(201).json(result.rows[0]);
});

router.put("/:id/stops/:stopId", adminOnly, async (req, res) => {
  const stop = readStop(req.body);
  if (stop.error) return res.status(400).json({ error: stop.error });
  const result = await pool.query(
    `UPDATE stops SET name = $1, latitude = $2, longitude = $3, stop_order = $4, geofence_radius = $5
     WHERE route_id = $6 AND id = $7 RETURNING *`,
    [...stop.values, req.params.id, req.params.stopId]
  );
  if (!result.rows[0]) return res.status(404).json({ error: "Stop not found" });
  res.json(result.rows[0]);
});

router.delete("/:id/stops/:stopId", adminOnly, async (req, res) => {
  const result = await pool.query("DELETE FROM stops WHERE route_id = $1 AND id = $2", [
    req.params.id,
    req.params.stopId,
  ]);
  if (result.rowCount === 0) return res.status(404).json({ error: "Stop not found" });
  res.status(204).end();
});

router.use((error, req, res, next) => {
  if (error.code === "23505") return res.status(409).json({ error: "stop_order already used on this route" });
  if (error.code === "23503") return res.status(404).json({ error: "Route not found" });
  next(error);
});

export default router;