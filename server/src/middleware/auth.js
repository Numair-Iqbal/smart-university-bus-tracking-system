import jwt from "jsonwebtoken";
import { pool } from "../db.js";

export async function requireAuth(req, res, next) {
  const [type, token] = (req.headers.authorization || "").split(" ");
  if (type !== "Bearer" || !token) {
    return res.status(401).json({ error: "Login required" });
  }
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
  // a deleted account must lose access immediately, even with a valid token
  const result = await pool.query("SELECT id, role FROM users WHERE id = $1", [payload.id]);
  if (!result.rows[0]) return res.status(401).json({ error: "Account no longer exists" });
  req.user = result.rows[0];
  next();
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: "Access denied" });
