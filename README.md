# Smart University Bus Management and Offline GPS Tracking System with ETA Prediction and Geofencing

Final Year Project, BS Computer Science, University of Layyah.

**Supervisor:** Muhammad Safiullah

> **Status:** Active development — Authentication, PostgreSQL schema, Admin REST APIs, and the Admin Web Dashboard (with interactive Route & Stops Map) are implemented. Live GPS tracking, offline sync, and Student/Driver portals are planned next.

---

## Problem
Students have no reliable way to know where their university bus is or when it will arrive, and the transport office has no centralized view of its fleet, routes, stops, and accounts.

---

## Implemented Features

### 1. Authentication & Role-Based Security
- JWT authentication (`HS256`, 8-hour expiry) with `POST /api/auth/login` and `GET /api/auth/me`.
- Passwords hashed with `bcryptjs` (12 salt rounds).
- Database-verified `requireAuth` and `requireRole("admin")` middleware (deleted accounts lose access immediately).
- Enterprise Navy & Royal Blue login page with password visibility toggle, validation alerts, and session verification loading state.

### 2. Admin Dashboard (`UL Transport`)
- **Responsive Navigation:** Deep-navy sidebar with live database counts, mobile/tablet slide-out drawer, and `Transport Admin` profile card.
- **Transport Operations Overview:**
  - 8 database-backed KPI cards (`Total buses`, `Active buses`, `Maintenance`, `Active capacity`, `Routes`, `Mapped stops`, `Drivers`, `Students`).
  - **Seats by Bus** bar chart with hover/focus tooltips and status colors.
  - **Needs Attention** panel highlighting maintenance/inactive buses, routes with fewer than 2 stops, and missing accounts.
  - **Routes & Stop Sequence** and **Bus Status** breakdown panels.

### 3. Fleet, Route, Stop & Account Management
- **Buses (`/api/buses`):** Create, read, update, and delete buses (`plate_number`, `capacity`, `status`: `active` / `maintenance` / `inactive`) with status filter chips, search, and column sorting.
- **Routes & Stops (`/api/routes`, `/api/routes/:id/stops`):** Create, update, and delete routes and ordered stops (`latitude`, `longitude`, `stop_order`, `geofence_radius` 100–300 m).
- **Interactive Route & Stops Map:** Built with Leaflet (`Map` / `Satellite` / `Minimal` layers), plotting origin/stop/destination markers, geofence circles, route polyline, and click-to-pick coordinates for the stop form.
- **Drivers & Students (`/api/users`):** Create, update (including optional password update), search, sort, and delete `driver` and `student` accounts, with custom delete confirmation modals.

---

## Planned Features (Not Yet Implemented)
- **Driver Portal / App:** Live GPS capture, offline recording and sync, emergency alerts.
- **Student Portal / App:** Live bus map, route-based ETA prediction, stop arrival notifications.
- **Trip Monitoring:** Real-time trip history and telemetry via Socket.IO / Web Push.

---

## Tech Stack (Currently Used)
- **Frontend:** React 19, Vite 8, Lucide React, Leaflet
- **Backend:** Node.js, Express 5, `pg`, `bcryptjs`, `jsonwebtoken`
- **Database:** PostgreSQL (`users`, `buses`, `routes`, `stops`)
- **Linting & Build:** `oxlint`, `vite build`

---

## Project Structure
- `client/` — React + Vite frontend (`App.jsx`, `Dashboard.jsx`, `Overview.jsx`, `Manage.jsx`, `RouteMap.jsx`, `Icon.jsx`, `api.js`, `index.css`)
- `server/` — Express API, PostgreSQL pool (`src/db.js`), auth middleware, routes (`auth.js`, `buses.js`, `routes.js`, `users.js`), schema (`db/schema.sql`), and `scripts/create-admin.js`

---

## Local Setup

### 1. Database & Environment
1. Create a PostgreSQL database and run `server/db/schema.sql`.
2. Copy `server/.env.example` to `server/.env` and configure `DATABASE_URL` (or `PG*` variables), `JWT_SECRET`, and initial admin credentials (`ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
3. Seed the first admin user from `server/`:
   ```bash
   npm run create-admin
   ```

### 2. Run Backend & Frontend
- **Backend (`server/`):**
  ```bash
  npm install
  npm run dev
  ```
  Runs on `http://localhost:5000` (health check: `GET /api/health`).

- **Frontend (`client/`):**
  ```bash
  npm install
  npm run dev
  ```
  Runs on `http://localhost:5173` (proxies `/api` to `http://localhost:5000`).

- **Frontend Checks (`client/`):**
  ```bash
  npm run build
  npm run lint
  ```

---

## Team
| Name | Registration No. |
|---|---|
| Sajid Hussain (Group Leader) | UL-BSCSE-23-14 |
| Numair Iqbal | UL-BSCSE-23-15 |
| Nasir Amin Khan | UL-BSCSE-23-34 |
| Kashif Saleem | UL-BSCSE-23-16 |
