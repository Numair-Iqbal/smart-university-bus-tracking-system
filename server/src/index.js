import express from "express";
import pg from "pg";

const app = express();
const pool = new pg.Pool(); // reads PG* values from .env
const PORT = process.env.PORT || 5000;

app.use(express.json());

// Health check: is the server up and the database reachable?
app.get("/api/health", async (req, res) => {
  try {
    const result = await pool.query("SELECT current_database() AS name");
    res.json({ status: "ok", database: result.rows[0].name });
  } catch (error) {
    console.error("Database error:", error.message);
    res.status(503).json({ status: "error", database: "unreachable" });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});