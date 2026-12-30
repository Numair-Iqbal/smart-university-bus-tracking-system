import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { LocateFixed, MapPin, Maximize2, Minimize2, Minus, Plus, Radio } from "lucide-react";
import BusMarker from "./BusMarker.jsx";

const DEFAULT_CENTER = [30.96, 70.94]; // University of Layyah default viewport

export default function RouteMap({
  mode = "editor",
  routes = [],
  route,
  onSelectRoute = null,
  pickedCoords = null,
  onPickCoords = null,
  liveBus = null,
}) {
  const isLive = mode === "live";
  const [expanded, setExpanded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [layerGroup, setLayerGroup] = useState(null);

  const stageRef = useRef(null);
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const stopLayerRef = useRef(null);
  const pickHandlerRef = useRef(onPickCoords);

  useEffect(() => {
    pickHandlerRef.current = onPickCoords;
  }, [onPickCoords]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 14,
      zoomControl: false,
    });

    L.control.scale({ position: "bottomleft", imperial: false }).addTo(map);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const stopGroup = L.layerGroup().addTo(map);
    const busGroup = L.layerGroup().addTo(map);

    map.on("click", (event) => {
      if (pickHandlerRef.current) {
        pickHandlerRef.current({
          latitude: Number(event.latlng.lat.toFixed(6)),
          longitude: Number(event.latlng.lng.toFixed(6)),
        });
      }
    });

    mapRef.current = map;
    stopLayerRef.current = stopGroup;
    setLayerGroup(busGroup);

    return () => {
      map.remove();
      mapRef.current = null;
      stopLayerRef.current = null;
      setLayerGroup(null);
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current);
      window.setTimeout(() => mapRef.current?.invalidateSize(), 150);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => mapRef.current?.invalidateSize(), 180);
    return () => window.clearTimeout(timer);
  }, [expanded, isFullscreen]);

  async function toggleFullscreen() {
    if (!isLive) {
      setExpanded((prev) => !prev);
      return;
    }
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else {
        setExpanded((prev) => !prev);
      }
    } catch {
      setExpanded((prev) => !prev);
    }
  }

  function fitRoute() {
    const map = mapRef.current;
    if (!map) return;
    const orderedStops = [...(route?.stops || [])].sort((a, b) => a.stop_order - b.stop_order);
    const points = orderedStops.map((s) => [Number(s.latitude), Number(s.longitude)]);
    if (liveBus && Number.isFinite(Number(liveBus.latitude)) && Number.isFinite(Number(liveBus.longitude))) {
      points.push([Number(liveBus.latitude), Number(liveBus.longitude)]);
    }
    if (points.length === 1) map.setView(points[0], 16, { animate: true });
    else if (points.length >= 2) map.fitBounds(points, { padding: [48, 48], maxZoom: 16 });
    else map.setView(DEFAULT_CENTER, 14, { animate: true });
  }

  useEffect(() => {
    const map = mapRef.current;
    const group = stopLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const orderedStops = [...(route?.stops || [])].sort((a, b) => a.stop_order - b.stop_order);
    const points = orderedStops.map((s) => [Number(s.latitude), Number(s.longitude)]);

    if (points.length >= 2) {
      L.polyline(points, {
        color: "#1e3a8a",
        weight: 7,
        opacity: 0.9,
        lineJoin: "round",
        lineCap: "round",
      }).addTo(group);

      L.polyline(points, {
        color: "#3b82f6",
        weight: 3.5,
        opacity: 1,
        lineJoin: "round",
        lineCap: "round",
      }).addTo(group);
    }

    orderedStops.forEach((s, idx) => {
      const pos = [Number(s.latitude), Number(s.longitude)];
      const isOrigin = idx === 0 && orderedStops.length >= 2;
      const isDest = idx === orderedStops.length - 1 && orderedStops.length >= 2;
      const roleClass = isOrigin ? "origin" : isDest ? "dest" : "";

      L.circle(pos, {
        radius: Number(s.geofence_radius) || 200,
        color: isOrigin ? "#15803d" : isDest ? "#dc2626" : "#2563eb",
        fillColor: isOrigin ? "#22c55e" : isDest ? "#ef4444" : "#3b82f6",
        fillOpacity: 0.12,
        weight: 1.5,
        dashArray: "4 4",
      }).addTo(group);

      const icon = L.divIcon({
        className: `stop-map-pin ${roleClass}`,
        html: `<span>${s.stop_order}</span>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });

      const roleTag = isOrigin ? "Origin · " : isDest ? "Destination · " : "";
      const marker = L.marker(pos, { icon }).bindPopup(
        `<div class="gmap-popup">` +
          `<div class="gmap-popup-tag">${roleTag}Stop #${s.stop_order}</div>` +
          `<strong>${s.name}</strong>` +
          `<div class="gmap-popup-meta">${Number(s.latitude).toFixed(5)}, ${Number(s.longitude).toFixed(5)}</div>` +
          `<div class="gmap-popup-radius">Geofence: ${s.geofence_radius} m</div>` +
        `</div>`
      );

      if (isLive) {
        marker.bindTooltip(s.name, {
          permanent: true,
          direction: "top",
          offset: [0, -16],
          className: "stop-name-label",
        });
      }

      marker.addTo(group);
    });

    if (pickedCoords) {
      const pickIcon = L.divIcon({
        className: "stop-map-pin picked",
        html: `<span>+</span>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker([pickedCoords.latitude, pickedCoords.longitude], { icon: pickIcon })
        .bindPopup(
          `<div class="gmap-popup">` +
            `<div class="gmap-popup-tag">Selected Point</div>` +
            `<strong>Ready for Stop Form</strong>` +
            `<div class="gmap-popup-meta">${pickedCoords.latitude.toFixed(5)}, ${pickedCoords.longitude.toFixed(5)}</div>` +
          `</div>`
        )
        .addTo(group);
    }

    if (points.length === 1) {
      map.setView(points[0], 16);
    } else if (points.length >= 2) {
      map.fitBounds(points, { padding: [48, 48], maxZoom: 16 });
    } else if (!pickedCoords) {
      map.setView(DEFAULT_CENTER, 14);
    }
  }, [route, pickedCoords, isLive]);

  const stopCount = route?.stops?.length ?? 0;
  const fullState = isFullscreen || expanded;

  return (
    <section className={`panel map-panel ${isLive ? "live-map-panel" : ""} ${expanded ? "is-expanded" : ""}`}>
      {!isLive && (
        <div className="panel-head">
          <div>
            <h3>Route &amp; Stops Map</h3>
            <p className="panel-sub">
              {stopCount > 0
                ? `${stopCount} stop${stopCount === 1 ? "" : "s"} plotted for ${route.name} (${route.direction}). Click map to pick coordinates.`
                : "No stops on this route yet. Click anywhere on the map to pick coordinates."}
            </p>
          </div>
          {pickedCoords && (
            <span className="picked-pill">
              <MapPin size={13} aria-hidden="true" />
              <span className="mono">
                {pickedCoords.latitude.toFixed(5)}, {pickedCoords.longitude.toFixed(5)}
              </span>
            </span>
          )}
        </div>
      )}

      <div ref={stageRef} className={`map-stage ${isFullscreen ? "is-fullscreen" : ""}`}>
        <div className={`map-floating-bar ${isLive ? "is-live" : ""}`}>
          {isLive && (
            <div className="map-floating-left">
              {routes.length > 0 ? (
                <select
                  className="map-route-select"
                  aria-label="Select route on live map"
                  value={route?.id ?? ""}
                  onChange={(e) => onSelectRoute?.(e.target.value)}
                >
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.direction}) · {r.stops.length} stop{r.stops.length === 1 ? "" : "s"}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="map-status-chip">No routes configured</span>
              )}
              <span
                className={`trip-status-pill ${
                  liveBus ? (liveBus.signalLost ? "is-lost" : "is-active") : ""
                }`}
              >
                <Radio size={13} aria-hidden="true" />
                <span>
                  {!liveBus
                    ? "No active trip"
                    : liveBus.signalLost
                      ? `Signal lost · ${liveBus.label}`
                      : `${liveBus.label} · ${liveBus.updatedAt || "Live"}`}
                </span>
              </span>
            </div>
          )}

          <div className="map-floating-actions">
            <button
              type="button"
              className="map-tool-btn"
              onClick={() => mapRef.current?.zoomIn()}
              title="Zoom in"
              aria-label="Zoom in"
            >
              <Plus size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="map-tool-btn"
              onClick={() => mapRef.current?.zoomOut()}
              title="Zoom out"
              aria-label="Zoom out"
            >
              <Minus size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="map-tool-btn"
              onClick={fitRoute}
              title="Recenter map to route"
              aria-label="Recenter map to route"
            >
              <LocateFixed size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="map-tool-btn"
              onClick={toggleFullscreen}
              title={fullState ? "Exit fullscreen" : "Fullscreen map"}
              aria-label={fullState ? "Exit fullscreen" : "Fullscreen map"}
            >
              {fullState ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div
          className={`route-map-box ${isLive ? "is-live" : ""}`}
          ref={containerRef}
          aria-label="Interactive route and stops map"
        />

        {isLive && (
          <BusMarker
            layerGroup={layerGroup}
            position={liveBus}
            heading={liveBus?.heading}
            label={liveBus?.label}
            updatedAt={liveBus?.updatedAt}
            signalLost={liveBus?.signalLost}
          />
        )}
      </div>

      <div className="map-legend">
        <span><i className="leg-dot origin" />Origin</span>
        <span><i className="leg-dot stop" />Stop</span>
        <span><i className="leg-dot dest" />Destination</span>
        <span><i className="leg-dot fence" />Geofence</span>
        {isLive ? (
          <span><i className="leg-dot bus" />Active bus</span>
        ) : (
          <span><i className="leg-dot picked" />Picked point</span>
        )}
      </div>
    </section>
  );
}
