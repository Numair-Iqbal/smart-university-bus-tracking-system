import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bus,
  CheckCircle2,
  Clock,
  Crosshair,
  Loader2,
  LogOut,
  MapPin,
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

function formatGeoError(geoErr) {
  if (!geoErr) return "Unable to read GPS location.";
  if (geoErr.code === 1) return "Location permission denied. Allow GPS access in your browser settings.";
  if (geoErr.code === 2) return "Location unavailable right now. Make sure GPS is turned on.";
  if (geoErr.code === 3) return "GPS signal timed out. Move closer to an open area — retrying automatically.";
  return geoErr.message || "Unable to read GPS location.";
}

const GPS_BADGE_LABELS = {
  idle: "Standby",
  wait: "Waiting",
  ok: "Live",
  warn: "Weak signal",
  error: "Signal issue",
};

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
  const [gpsStatus, setGpsStatus] = useState({ state: "idle", text: "Start a trip to begin sending live GPS updates." });
  const [lastSent, setLastSent] = useState(null);
  const seqRef = useRef(0);
  const lastTimestampRef = useRef(0);
  const lastSentAtRef = useRef(0);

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
          const isStaleOrDuplicate =
            !Number.isFinite(fixTs) ||
            fixTs <= lastTimestampRef.current ||
            Date.now() - fixTs > MAX_FIX_AGE_MS;

          if (isStaleOrDuplicate) {
            // Keep DB clean (never re-send cached/old fix), but only show
            // "Waiting for GPS" once 15s have passed without a fresh fix.
            const sinceLastSend = Date.now() - lastSentAtRef.current;
            if (!lastSentAtRef.current || sinceLastSend > MAX_FIX_AGE_MS) {
              setGpsStatus({ state: "wait", text: "Waiting for GPS" });
            } else {
              const lastTime = new Date(lastSentAtRef.current).toLocaleTimeString();
              setGpsStatus({
                state: "ok",
                text: `Connected · waiting for vehicle movement (last fix ${lastTime})`,
              });
            }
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
            lastSentAtRef.current = Date.now();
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
              text: formatGeoError(geoErr),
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
      lastSentAtRef.current = 0;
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
      lastSentAtRef.current = 0;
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
  const gpsState = !geoSupported ? "error" : gpsStatus.state;

  return (
    <main className="driver-shell">
      <div className="driver-card">
        <header className="driver-hero">
          <div className="driver-brand">
            <span className="driver-brand-icon" aria-hidden="true">
              <Bus size={20} />
            </span>
            <div>
              <h1>UL Transport</h1>
              <small>Driver Operations Console</small>
            </div>
          </div>
          <button type="button" className="driver-logout-btn" onClick={onLogout} aria-label="Sign out">
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </header>

        <div className="driver-body">
          <div className="driver-profile-row">
            <span className="driver-avatar" aria-hidden="true">
              {user.name?.[0]?.toUpperCase() || "D"}
            </span>
            <div className="driver-profile-meta">
              <strong title={user.name}>{user.name}</strong>
              <small>University of Layyah · Driver</small>
            </div>
            <span className={`driver-live-chip ${activeTrip ? "is-active" : ""}`}>
              <i aria-hidden="true" />
              {activeTrip ? "On Trip" : "Standby"}
            </span>
          </div>

          {error && (
            <div className="feedback-banner error driver-alert" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="driver-loading" aria-busy="true">
              <Loader2 size={20} className="spin" aria-hidden="true" />
              <span>Loading assigned buses and routes…</span>
            </div>
          ) : (
            <>
              <div className={`driver-trip-banner ${activeTrip ? "is-active" : ""}`}>
                <span className="driver-trip-icon" aria-hidden="true">
                  <Radio size={18} />
                </span>
                <div className="driver-trip-copy">
                  <strong>{activeTrip ? `Active Trip #${activeTrip.id}` : "Ready to Start Trip"}</strong>
                  <small>
                    {activeTrip && activeBus && activeRoute
                      ? `Bus ${activeBus.plate_number} · ${activeRoute.name} (${activeRoute.direction})`
                      : "Select your bus and route below to begin live tracking."}
                  </small>
                </div>
              </div>

              <div className="driver-fields">
                <label className="driver-field-label">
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
                          Bus {b.plate_number} · {b.capacity} seats
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label className="driver-field-label">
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
                    className="driver-start-btn driver-btn"
                    onClick={startTrip}
                    disabled={busy || !busId || !routeId}
                  >
                    <Play size={16} aria-hidden="true" />
                    <span>{busy ? "Starting trip…" : "Start Trip"}</span>
                  </button>
                )}
              </div>

              <section className={`driver-gps-box state-${gpsState}`} aria-live="polite">
                <div className="gps-head-row">
                  <div className="gps-head">
                    {gpsState === "error" || gpsState === "warn" ? (
                      <AlertCircle size={16} aria-hidden="true" />
                    ) : gpsState === "ok" ? (
                      <CheckCircle2 size={16} aria-hidden="true" />
                    ) : (
                      <Navigation size={16} aria-hidden="true" />
                    )}
                    <strong>GPS Telemetry</strong>
                  </div>
                  <span className={`gps-pill state-${gpsState}`}>
                    {GPS_BADGE_LABELS[gpsState] || "Standby"}
                  </span>
                </div>
                <p>
                  {!geoSupported ? "Geolocation is not supported on this device." : gpsStatus.text}
                </p>
                {lastSent && (
                  <div className="gps-telemetry-grid">
                    <div className="gps-metric">
                      <span><Crosshair size={12} aria-hidden="true" /> Accuracy</span>
                      <strong>±{lastSent.accuracy} m</strong>
                    </div>
                    <div className="gps-metric">
                      <span><Clock size={12} aria-hidden="true" /> Last sent</span>
                      <strong>{lastSent.time}</strong>
                    </div>
                    <div className="gps-metric wide">
                      <span><MapPin size={12} aria-hidden="true" /> Coordinates (Seq #{lastSent.seq})</span>
                      <strong className="mono">
                        {lastSent.latitude.toFixed(5)}, {lastSent.longitude.toFixed(5)}
                      </strong>
                    </div>
                  </div>
                )}
              </section>

              <p className="driver-footnote">
                Sends fresh GPS every 5 seconds · Fixes worse than {MAX_ACCURACY_METERS} m are skipped automatically.
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
