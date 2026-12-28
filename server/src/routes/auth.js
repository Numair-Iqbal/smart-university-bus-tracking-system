import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.post("/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Email and password are required" });
  }

  const result = await pool.query(
    "SELECT id, name, role, password_hash FROM users WHERE lower(email) = lower($1)",
    [email.trim()]
  );
  const user = result.rows[0];

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: "8h",
  });
  res.json({ token, user: { id: user.id, name: user.name, role: user.role } });
});

router.get("/me", requireAuth, async (req, res) => {
  const result = await pool.query("SELECT id, name, email, role FROM users WHERE id = $1", [
    req.user.id,
  ]);
  if (!result.rows[0]) return res.status(404).json({ error: "User not found" });
  res.json(result.rows[0]);
});

export default router;