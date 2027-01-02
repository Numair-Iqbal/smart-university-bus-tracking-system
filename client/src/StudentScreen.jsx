import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Bus, Loader2, LogOut, RefreshCw } from "lucide-react";
import { io } from "socket.io-client";
import { api } from "./api.js";
import RouteMap from "./RouteMap.jsx";

const SIGNAL_TIMEOUT_MS = 30000;

const BUS_COLORS = [
  "#2563eb",
  "#0f766e",
  "#7c3aed",
  "#d97706",
  "#059669",
  "#be185d",
  "#0369a1",
  "#4338ca",
];

function busColorFor(busId) {
  const n = Math.abs(Number(busId) || 0);
  return BUS_COLORS[n % BUS_COLORS.length];
}

function pointTimeMs(point) {
  const raw = point?.device_time || point?.recorded_at;
  const parsed = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

function isNewerPoint(prev, next) {
  if (!next || !Number.isFinite(Number(next.latitude)) || !Number.isFinite(Number(next.longitude))) {
    return false;
  }
  if (!prev) return true;
  const nextSeq = Number(next.seq) || 0;
  const prevSeq = Number(prev.seq) || 0;
  if (nextSeq > prevSeq) return true;
  if (nextSeq < prevSeq) return false;
  return pointTimeMs(next) > pointTimeMs(prev);
}

// Student portal: view selected route stops and live buses (never collects student GPS)
export default function StudentScreen({ user, onLogout }) {
  const [routes, setRoutes] = useState([]);
  const [routeId, setRouteId] = useState("");
  const [activeTrips, setActiveTrips] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const socketRef = useRef(null);
  const activeRouteRef = useRef("");

  const selectedRoute = useMemo(
    () => routes.find((r) => String(r.id) === String(routeId)) ?? routes[0] ?? null,
    [routes, routeId]
  );
  const selectedRouteId = selectedRoute ? String(selectedRoute.id) : "";

  useEffect(() => {
    activeRouteRef.current = selectedRouteId;
  }, [selectedRouteId]);

  // Initial routes load
  useEffect(() => {
    let cancelled = false;
    api("/routes")
      .then((rows) => {
        if (cancelled) return;
        setRoutes(rows);
        setRouteId((prev) => prev || (rows[0] ? String(rows[0].id) : ""));
        setError("");
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) onLogout();
        else setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onLogout]);

  // Connect Socket.IO once for student session
  useEffect(() => {
    let cancelled = false;
    const token = sessionStorage.getItem("token");
    const socket = io({ auth: { token } });
    socketRef.current = socket;

    const loadCurrentRouteTrips = () => {
      const rid = activeRouteRef.current;
      if (!rid) return;
      api(`/trips/route/${rid}/active`)
        .then((rows) => {
          if (cancelled || activeRouteRef.current !== rid) return;
          setActiveTrips((prev) => {
            const next = {};
            for (const row of rows) {
              const key = String(row.id);
              const existing = prev[key];
              if (existing && String(existing.route_id) === rid && !isNewerPoint(existing, row)) {
                next[key] = existing;
              } else {
                next[key] = {
                  ...row,
                  trip_id: row.id,
                  receivedAtMs: pointTimeMs(row) || Date.now(),
                };
              }
            }
            return next;
          });
        })
        .catch((err) => {
          if (!cancelled && err.status === 401) onLogout();
        });
    };

    socket.on("connect", () => {
      const rid = activeRouteRef.current;
      if (rid) socket.emit("route:join", rid);
      loadCurrentRouteTrips();
    });

    socket.on("bus:location", (point) => {
      if (cancelled) return;
      if (String(point.route_id) !== activeRouteRef.current) return;
      const key = String(point.trip_id);
      setActiveTrips((prev) => {
        const existing = prev[key];
        if (!isNewerPoint(existing, point)) return prev;
        return {
          ...prev,
          [key]: {
            ...point,
            receivedAtMs: Date.now(),
          },
        };
      });
    });

    socket.on("bus:ended", ({ trip_id, route_id }) => {
      if (cancelled) return;
      if (route_id !== undefined && String(route_id) !== activeRouteRef.current) return;
      setActiveTrips((prev) => {
        const next = { ...prev };
        delete next[String(trip_id)];
        return next;
      });
    });

    const clock = window.setInterval(() => setNowMs(Date.now()), 5000);

    return () => {
      cancelled = true;
      window.clearInterval(clock);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [onLogout]);

  // Switch Socket.IO room & load active trips whenever selected route changes
  useEffect(() => {
    if (!selectedRouteId) return;
    let cancelled = false;
    const socket = socketRef.current;

    if (socket?.connected) {
      socket.emit("route:join", selectedRouteId);
    }

    api(`/trips/route/${selectedRouteId}/active`)
      .then((rows) => {
        if (cancelled) return;
        const next = {};
        for (const row of rows) {
          next[String(row.id)] = {
            ...row,
            trip_id: row.id,
            receivedAtMs: pointTimeMs(row) || Date.now(),
          };
        }
        setActiveTrips(next);
        setError("");
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) onLogout();
        else setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedRouteId, onLogout]);

  async function refresh() {
    setRefreshing(true);
    try {
      const nextRoutes = await api("/routes");
      setRoutes(nextRoutes);
      const targetId = selectedRouteId || (nextRoutes[0] ? String(nextRoutes[0].id) : "");
      if (targetId) {
        const rows = await api(`/trips/route/${targetId}/active`);
        const next = {};
        for (const row of rows) {
          next[String(row.id)] = {
            ...row,
            trip_id: row.id,
            receivedAtMs: pointTimeMs(row) || Date.now(),
          };
        }
        setActiveTrips(next);
      }
      setError("");
    } catch (err) {
      if (err.status === 401) onLogout();
      else setError(err.message);
    } finally {
      setRefreshing(false);
    }
  }

  const liveBuses = useMemo(() => {
    if (!selectedRouteId) return [];
    return Object.values(activeTrips)
      .filter((t) => String(t.route_id) === selectedRouteId)
      .map((t) => {
        const tripId = String(t.trip_id ?? t.id);
        const lat = t.latitude !== null && t.latitude !== undefined ? Number(t.latitude) : NaN;
        const lng = t.longitude !== null && t.longitude !== undefined ? Number(t.longitude) : NaN;
        const hasPosition = Number.isFinite(lat) && Number.isFinite(lng);
        const lastMs = pointTimeMs(t) || (hasPosition ? t.receivedAtMs || 0 : 0);
        const signalLost = Boolean(hasPosition && nowMs - lastMs >= SIGNAL_TIMEOUT_MS);
        const updatedAt = lastMs ? new Date(lastMs).toLocaleTimeString() : "";

        return {
          trip_id: tripId,
          bus_id: t.bus_id,
          route_id: t.route_id,
          plate_number: t.plate_number || `Bus #${t.bus_id}`,
          route_name: t.route_name || selectedRoute?.name || `Route #${t.route_id}`,
          direction: t.direction || selectedRoute?.direction || "",
          color: busColorFor(t.bus_id),
          hasPosition,
          latitude: hasPosition ? lat : null,
          longitude: hasPosition ? lng : null,
          heading: t.heading,
          updatedAt,
          lastMs,
          signalLost,
        };
      })
      .sort((a, b) => a.plate_number.localeCompare(b.plate_number, undefined, { numeric: true }));
  }, [activeTrips, selectedRouteId, selectedRoute, nowMs]);

  return (
    <div className="student-shell">
      <header className="topbar student-topbar">
        <div className="student-brand">
          <span className="brand-icon" aria-hidden="true">
            <Bus size={19} />
          </span>
          <div>
            <h1>UL Transport</h1>
            <small>Student Live Bus View · University of Layyah</small>
          </div>
        </div>
        <div className="topbar-right">
          <button type="button" className="ghost btn-sm" onClick={refresh} disabled={refreshing || loading}>
            <RefreshCw size={14} className={refreshing ? "spin" : ""} aria-hidden="true" />
            <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
          </button>
          <div className="topbar-profile">
            <span className="topbar-avatar" aria-hidden="true">
              {user.name?.[0]?.toUpperCase() || "S"}
            </span>
            <div className="topbar-profile-info">
              <strong title={user.name}>{user.name}</strong>
              <small>Student</small>
            </div>
          </div>
          <button
            type="button"
            className="ghost btn-sm topbar-logout"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={15} aria-hidden="true" />
            <span className="topbar-logout-text">Sign out</span>
          </button>
        </div>
      </header>

      <main className="page-body student-body">
        {error && (
          <p className="error banner-error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error}</span>
            <button type="button" className="ghost" onClick={refresh} disabled={refreshing}>
              Retry
            </button>
          </p>
        )}

        {loading ? (
          <div className="panel loading-panel" aria-busy="true">
            <Loader2 size={20} className="spin" aria-hidden="true" />
            <span>Loading routes…</span>
          </div>
        ) : routes.length === 0 ? (
          <section className="panel">
            <div className="empty-box">
              <Bus size={24} aria-hidden="true" />
              <p>No bus routes have been added yet. Please check back later.</p>
            </div>
          </section>
        ) : (
          <RouteMap
            mode="live"
            routes={routes}
            route={selectedRoute}
            onSelectRoute={(id) => {
              setActiveTrips({});
              setRouteId(String(id));
            }}
            liveBuses={liveBuses}
          />
        )}
      </main>
    </div>
  );
}
