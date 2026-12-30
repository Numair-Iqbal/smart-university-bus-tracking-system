import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bus,
  CheckCircle2,
  Loader2,
  LogOut,
  Navigation,
  Play,
  Radio,
  Route,
  Square,
} from "lucide-react";
import { api } from "./api.js";

const SEND_INTERVAL_MS = 5000;
const MAX_ACCURACY_METERS = 50;
const MAX_FIX_AGE_MS = 15000;

export default function DriverScreen({ user, onLogout }) {
  const [buses, setBuses] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [busId, setBusId] = useState("");
  const [routeId, setRouteId] = useState("");
  const [activeTrip, setActiveTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const geoSupported = typeof navigator !== "undefined" && Boolean(navigator.geolocation);
  const [gpsStatus, setGpsStatus] = useState({ state: "idle", text: "Start a trip to begin GPS tracking" });
  const [lastSent, setLastSent] = useState(null);
  const seqRef = useRef(0);
  const lastTimestampRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    api("/trips/options")
      .then((data) => {
        if (cancelled) return;
        setBuses(data.buses);
        setRoutes(data.routes);
        setActiveTrip(data.activeTrip);
        if (data.activeTrip) {
          setBusId(String(data.activeTrip.bus_id));
          setRouteId(String(data.activeTrip.route_id));
          seqRef.current = Number(data.activeTrip.last_seq) || 0;
        } else {
          setBusId(data.buses[0] ? String(data.buses[0].id) : "");
          setRouteId(data.routes[0] ? String(data.routes[0].id) : "");
        }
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

  useEffect(() => {
    if (!activeTrip || !geoSupported) return;

    let cancelled = false;
    let sending = false;

    const sendReading = () => {
      if (cancelled || sending) return;
      sending = true;

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          if (cancelled) {
            sending = false;
            return;
          }
          const fixTs = Number(pos.timestamp);
          if (
            !Number.isFinite(fixTs) ||
            fixTs <= lastTimestampRef.current ||
            Date.now() - fixTs > MAX_FIX_AGE_MS
          ) {
            setGpsStatus({ state: "wait", text: "Waiting for GPS" });
            sending = false;
            return;
          }

          const { latitude, longitude, accuracy, heading, speed } = pos.coords;
          if (!Number.isFinite(accuracy) || accuracy > MAX_ACCURACY_METERS) {
            setGpsStatus({
              state: "warn",
              text: `Weak GPS signal (${Math.round(accuracy)} m > ${MAX_ACCURACY_METERS} m). Point rejected.`,
            });
            sending = false;
            return;
          }

          const nextSeq = seqRef.current + 1;
          seqRef.current = nextSeq;
          const cleanHeading =
            typeof heading === "number" && Number.isFinite(heading) && heading >= 0 && heading <= 360
              ? heading
              : null;
          const cleanSpeed =
            typeof speed === "number" && Number.isFinite(speed) && speed >= 0 ? speed : null;
          const deviceTime = new Date(fixTs).toISOString();

          try {
            await api(`/trips/${activeTrip.id}/locations`, "POST", {
              seq: nextSeq,
              latitude,
              longitude,
              heading: cleanHeading,
              accuracy,
              speed: cleanSpeed,
              device_time: deviceTime,
            });
            lastTimestampRef.current = fixTs;
            if (!cancelled) {
              setGpsStatus({
                state: "ok",
                text: `Sending live GPS every 5s · Accuracy ${Math.round(accuracy)} m`,
              });
              setLastSent({
                seq: nextSeq,
                latitude,
                longitude,
                accuracy: Math.round(accuracy),
                time: new Date().toLocaleTimeString(),
              });
            }
          } catch (err) {
            if (!cancelled) {
              if (err.status === 401) onLogout();
              else setGpsStatus({ state: "error", text: err.message });
            }
          } finally {
            sending = false;
          }
        },
        (geoErr) => {
          if (!cancelled) {
            setGpsStatus({
              state: "error",
              text: geoErr.message || "Unable to read GPS location",
            });
          }
          sending = false;
        },
        { enableHighAccuracy: true, timeout: 4500, maximumAge: 0 }
      );
    };

    sendReading();
    const timer = window.setInterval(sendReading, SEND_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTrip, geoSupported, onLogout]);

  async function startTrip() {
    if (!busId || !routeId) return;
    setBusy(true);
    setError("");
    try {
      const trip = await api("/trips/start", "POST", {
        bus_id: Number(busId),
        route_id: Number(routeId),
      });
      seqRef.current = 0;
      lastTimestampRef.current = 0;
      setLastSent(null);
      setGpsStatus({ state: "wait", text: "Waiting for GPS" });
      setActiveTrip(trip);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function endTrip() {
    if (!activeTrip) return;
    setBusy(true);
    setError("");
    try {
      await api(`/trips/${activeTrip.id}/end`, "POST");
      setActiveTrip(null);
      lastTimestampRef.current = 0;
      setLastSent(null);
      setGpsStatus({ state: "idle", text: "Trip ended. Select bus and route to start again." });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const activeBus = buses.find((b) => String(b.id) === String(busId));
  const activeRoute = routes.find((r) => String(r.id) === String(routeId));

  return (
    <main className="driver-shell">
      <div className="driver-card">
        <header className="driver-head">
          <div className="driver-brand">
            <span className="driver-brand-icon" aria-hidden="true">
              <Bus size={18} />
            </span>
            <div>
              <h1>UL Driver Portal</h1>
              <small>{user.name}</small>
            </div>
          </div>
          <button type="button" className="ghost btn-sm" onClick={onLogout}>
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </header>

        {error && (
          <div className="feedback-banner error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="loading-panel" aria-busy="true">
            <Loader2 size={20} className="spin" aria-hidden="true" />
            <span>Loading buses and routes…</span>
          </div>
        ) : (
          <>
            <div className={`driver-trip-banner ${activeTrip ? "is-active" : ""}`}>
              <Radio size={16} aria-hidden="true" />
              <div>
                <strong>{activeTrip ? `Active Trip #${activeTrip.id}` : "No Active Trip"}</strong>
                <small>
                  {activeTrip && activeBus && activeRoute
                    ? `${activeBus.plate_number} · ${activeRoute.name} (${activeRoute.direction})`
                    : "Choose your bus and route below to begin"}
                </small>
              </div>
            </div>

            <div className="driver-fields">
              <label>
                <span className="label-inline">
                  <Bus size={14} aria-hidden="true" /> Select Bus
                </span>
                <select
                  value={busId}
                  onChange={(e) => setBusId(e.target.value)}
                  disabled={Boolean(activeTrip) || busy || buses.length === 0}
                >
                  {buses.length === 0 ? (
                    <option value="">No active buses available</option>
                  ) : (
                    buses.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.plate_number} ({b.capacity} seats)
                      </option>
                    ))
                  )}
                </select>
              </label>

              <label>
                <span className="label-inline">
                  <Route size={14} aria-hidden="true" /> Select Route
                </span>
                <select
                  value={routeId}
                  onChange={(e) => setRouteId(e.target.value)}
                  disabled={Boolean(activeTrip) || busy || routes.length === 0}
                >
                  {routes.length === 0 ? (
                    <option value="">No routes available</option>
                  ) : (
                    routes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.direction})
                      </option>
                    ))
                  )}
                </select>
              </label>
            </div>

            <div className="driver-actions">
              {activeTrip ? (
                <button type="button" className="danger-solid driver-btn" onClick={endTrip} disabled={busy}>
                  <Square size={16} aria-hidden="true" />
                  <span>{busy ? "Ending trip…" : "End Trip"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="primary driver-btn"
                  onClick={startTrip}
                  disabled={busy || !busId || !routeId}
                >
                  <Play size={16} aria-hidden="true" />
                  <span>{busy ? "Starting trip…" : "Start Trip"}</span>
                </button>
              )}
            </div>

            <section className={`driver-gps-box state-${!geoSupported ? "error" : gpsStatus.state}`} aria-live="polite">
              <div className="gps-head">
                {!geoSupported || gpsStatus.state === "error" || gpsStatus.state === "warn" ? (
                  <AlertCircle size={16} aria-hidden="true" />
                ) : gpsStatus.state === "ok" ? (
                  <CheckCircle2 size={16} aria-hidden="true" />
                ) : (
                  <Navigation size={16} aria-hidden="true" />
                )}
                <strong>GPS Status</strong>
              </div>
              <p>{!geoSupported ? "Geolocation is not supported on this device" : gpsStatus.text}</p>
              {lastSent && (
                <div className="gps-meta">
                  <span>Seq #{lastSent.seq}</span>
                  <span className="mono">
                    {lastSent.latitude.toFixed(5)}, {lastSent.longitude.toFixed(5)}
                  </span>
                  <span>{lastSent.time}</span>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
