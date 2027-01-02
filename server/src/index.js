import { createServer } from "node:http";
import express from "express";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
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
const server = createServer(app);
const io = new Server(server, {
  cors: { origin: true, credentials: true },
});
app.set("io", io);

io.use(async (socket, next) => {
  const raw = socket.handshake.auth?.token || "";
  const token = raw.startsWith("Bearer ") ? raw.slice(7) : raw;
  if (!token) return next(new Error("Login required"));

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return next(new Error("Invalid or expired token"));
  }

  try {
    const result = await pool.query("SELECT id, role FROM users WHERE id = $1", [payload.id]);
    const user = result.rows[0];
    if (!user || !["admin", "student"].includes(user.role)) {
      return next(new Error("Access denied"));
    }
    socket.user = user;
    next();
  } catch {
    next(new Error("Authentication check failed"));
  }
});

function leaveRouteRooms(socket) {
  for (const room of socket.rooms) {
    if (room.startsWith("route:")) socket.leave(room);
  }
}

io.on("connection", (socket) => {
  if (socket.user.role === "admin") {
    socket.join("admins");
    return;
  }

  // Student joins exactly one route room at a time
  socket.on("route:join", async (routeId, ack) => {
    const idStr = String(routeId ?? "");
    if (!/^[1-9]\d{0,8}$/.test(idStr)) {
      ack?.({ ok: false, error: "Invalid route id" });
      return;
    }
    try {
      const check = await pool.query("SELECT id FROM routes WHERE id = $1", [idStr]);
      if (!check.rows[0]) {
        ack?.({ ok: false, error: "Route not found" });
        return;
      }
      leaveRouteRooms(socket);
      socket.join(`route:${check.rows[0].id}`);
      ack?.({ ok: true, route_id: check.rows[0].id });
    } catch {
      ack?.({ ok: false, error: "Could not join route" });
    }
  });

  socket.on("route:leave", () => {
    leaveRouteRooms(socket);
  });
});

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

server.listen(PORT, (error) => {
  if (error) {
    console.error("Could not start server:", error.message);
    process.exit(1);
  }
  console.log(`Server running on http://localhost:${PORT}`);
});
