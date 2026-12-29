import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth, requireRole("admin")); // only admin manages accounts

const text = (value) => (typeof value === "string" ? value.trim() : "");

router.get("/", async (req, res) => {
  // password_hash is never sent to the client
  const result = await pool.query("SELECT id, name, email, role FROM users ORDER BY id");
  res.json(result.rows);
});

router.post("/", async (req, res) => {
  const { password, role } = req.body ?? {};
  const name = text(req.body?.name);
  const email = text(req.body?.email).toLowerCase();

  if (!name || name.length > 100) return res.status(400).json({ error: "name is required (max 100 characters)" });
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "valid email is required" });
  }
  // bcrypt reads only the first 72 bytes
  if (typeof password !== "string" || password.length < 10 || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ error: "password must be 10 to 72 characters" });
  }
  if (!["driver", "student"].includes(role)) {
    return res.status(400).json({ error: "role must be driver or student" });
  }

  const hash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role",
    [name, email, hash, role]
  );
  res.status(201).json(result.rows[0]);
});

router.put("/:id", async (req, res) => {
  if (!/^[1-9]\d{0,8}$/.test(req.params.id)) return res.status(400).json({ error: "Invalid id" });
  const { password } = req.body ?? {};
  const name = text(req.body?.name);
  const email = text(req.body?.email).toLowerCase();

  if (!name || name.length > 100) return res.status(400).json({ error: "name is required (max 100 characters)" });
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "valid email is required" });
  }

  let result;
  if (typeof password === "string" && password.length > 0) {
    if (password.length < 10 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ error: "password must be 10 to 72 characters" });
    }
    const hash = await bcrypt.hash(password, 12);
    result = await pool.query(
      "UPDATE users SET name = $1, email = $2, password_hash = $3 WHERE id = $4 AND role <> 'admin' RETURNING id, name, email, role",
      [name, email, hash, req.params.id]
    );
  } else {
    result = await pool.query(
      "UPDATE users SET name = $1, email = $2 WHERE id = $3 AND role <> 'admin' RETURNING id, name, email, role",
      [name, email, req.params.id]
    );
  }

  if (!result.rows[0]) return res.status(404).json({ error: "User not found" });
  res.json(result.rows[0]);
});

router.delete("/:id", async (req, res) => {
  if (!/^[1-9]\d{0,8}$/.test(req.params.id)) return res.status(400).json({ error: "Invalid id" });
  // admin accounts cannot be deleted here
  const result = await pool.query("DELETE FROM users WHERE id = $1 AND role <> 'admin'", [req.params.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: "User not found" });
  res.status(204).end();
});

router.use((error, req, res, next) => {
  if (error.code === "23505") return res.status(409).json({ error: "Email already exists" });
  next(error);
});

export default router;