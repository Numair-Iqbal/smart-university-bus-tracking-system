import express from "express";
import { pool } from "./db.js";
import authRoutes from "./routes/auth.js";
import busRoutes from "./routes/buses.js";
import routeRoutes from "./routes/routes.js";
import tripRoutes from "./routes/trips.js";
import userRoutes from "./routes/users.js";

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is missing in .env");
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/buses", busRoutes);
app.use("/api/routes", routeRoutes);
app.use("/api/trips", tripRoutes);
app.use("/api/users", userRoutes);

app.get("/api/health", async (req, res) => {
  try {
    const result = await pool.query("SELECT current_database() AS name");
    res.json({ status: "ok", database: result.rows[0].name });
  } catch (error) {
    console.error("Database error:", error.message);
    res.status(503).json({ status: "error", database: "unreachable" });
  }
});

// Log errors on the server, send only a short message to the client
app.use((error, req, res, next) => {
  console.error(error.message);
  res.status(error.status || 500).json({ error: "Request failed" });
});

app.listen(PORT, (error) => {
  if (error) {
    console.error("Could not start server:", error.message);
    process.exit(1);
  }
  console.log(`Server running on http://localhost:${PORT}`);
});