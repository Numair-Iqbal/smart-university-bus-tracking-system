import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth, requireRole("admin")); // every route below is admin only

const STATUSES = ["active", "maintenance", "inactive"];

function readBus(body = {}) {
  const plate = typeof body.plate_number === "string" ? body.plate_number.trim().toUpperCase() : "";
  const { capacity, status = "active" } = body;

  if (!plate || plate.length > 20) return { error: "plate_number is required (max 20 characters)" };
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 200) {
    return { error: "capacity must be a whole number from 1 to 200" };
  }
  if (!STATUSES.includes(status)) return { error: `status must be: ${STATUSES.join(", ")}` };
  return { values: [plate, capacity, status] };
}

router.param("id", (req, res, next, id) => {
  if (!/^[1-9]\d{0,8}$/.test(id)) return res.status(400).json({ error: "Invalid bus id" });
  next();
});

router.get("/", async (req, res) => {
  const result = await pool.query("SELECT * FROM buses ORDER BY id");
  res.json(result.rows);
});

router.post("/", async (req, res) => {
  const bus = readBus(req.body);
  if (bus.error) return res.status(400).json({ error: bus.error });

  const result = await pool.query(
    "INSERT INTO buses (plate_number, capacity, status) VALUES ($1, $2, $3) RETURNING *",
    bus.values
  );
  res.status(201).json(result.rows[0]);
});

router.put("/:id", async (req, res) => {
  const bus = readBus(req.body);
  if (bus.error) return res.status(400).json({ error: bus.error });

  const result = await pool.query(
    "UPDATE buses SET plate_number = $1, capacity = $2, status = $3 WHERE id = $4 RETURNING *",
    [...bus.values, req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: "Bus not found" });
  res.json(result.rows[0]);
});

router.delete("/:id", async (req, res) => {
  const result = await pool.query("DELETE FROM buses WHERE id = $1", [req.params.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: "Bus not found" });
  res.status(204).end();
});

// Duplicate plate number (PostgreSQL error 23505)
router.use((error, req, res, next) => {
  if (error.code === "23505") return res.status(409).json({ error: "Plate number already exists" });
  next(error);
});

export default router;