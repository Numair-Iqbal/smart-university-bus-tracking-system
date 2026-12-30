import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Bus, LocateFixed, MapPin, Maximize2, Minimize2, Minus, Plus, Radio } from "lucide-react";
import BusMarker from "./BusMarker.jsx";

const DEFAULT_CENTER = [30.96, 70.94]; // University of Layyah default viewport

const LABEL_SLOTS = [
  { direction: "top", offset: [0, -28] },
  { direction: "bottom", offset: [0, 28] },
  { direction: "right", offset: [24, 0] },
  { direction: "left", offset: [-24, 0] },
  { direction: "top", offset: [0, -52] },
  { direction: "bottom", offset: [0, 52] },
];

// Spread bus number labels into nearby slots when two or more buses are close together
function computeLabelPlacements(map, buses) {
  const placements = {};
  if (!map || buses.length === 0) return placements;

  const placed = [];
  for (const bus of buses) {
    if (!bus.hasPosition) continue;
    const pt = map.latLngToContainerPoint([bus.latitude, bus.longitude]);
    let chosenSlot = LABEL_SLOTS[0];

    for (const slot of LABEL_SLOTS) {
      const lx = pt.x + slot.offset[0];
      const ly = pt.y + slot.offset[1];
      const collides = placed.some((p) => Math.abs(p.x - lx) < 72 && Math.abs(p.y - ly) < 24);
      if (!collides) {
        chosenSlot = slot;
        break;
      }
    }

    placed.push({ x: pt.x + chosenSlot.offset[0], y: pt.y + chosenSlot.offset[1] });
    placements[bus.trip_id] = chosenSlot;
  }

  return placements;
}

export default function RouteMap({
  mode = "editor",
  routes = [],
  route,
  onSelectRoute = null,
  pickedCoords = null,
  onPickCoords = null,
  liveBuses = [],
}) {
  const isLive = mode === "live";
  const [expanded, setExpanded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mapInstance, setMapInstance] = useState(null);
  const [layerGroup, setLayerGroup] = useState(null);
  const [focusedTripId, setFocusedTripId] = useState(null);
  const [zoomLevel, setZoomLevel] = useState(14);

  const stageRef = useRef(null);
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const stopLayerRef = useRef(null);
  const pickHandlerRef = useRef(onPickCoords);

  useEffect(() => {
    pickHandlerRef.current = onPickCoords;
  }, [onPickCoords]);

  const positionedBuses = useMemo(
    () => liveBuses.filter((b) => b.hasPosition),
    [liveBuses]
  );

  // Derive active focused bus safely (automatically clears if trip ends)
  const focusedBus = useMemo(
    () =>
      focusedTripId
        ? liveBuses.find((b) => String(b.trip_id) === String(focusedTripId)) || null
        : null,
    [focusedTripId, liveBuses]
  );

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

    map.on("zoomend", () => {
      setZoomLevel(map.getZoom());
    });

    map.on("dragstart", () => {
      setFocusedTripId(null);
    });

    mapRef.current = map;
    stopLayerRef.current = stopGroup;
    setMapInstance(map);
    setLayerGroup(busGroup);

    return () => {
      map.remove();
      mapRef.current = null;
      stopLayerRef.current = null;
      setMapInstance(null);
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

  // Smoothly follow the selected bus as new GPS updates arrive
  const focusedLat = focusedBus?.latitude ?? null;
  const focusedLng = focusedBus?.longitude ?? null;
  useEffect(() => {
    const map = mapRef.current;
    if (!isLive || !map || focusedLat === null || focusedLng === null) return;
    map.panTo([focusedLat, focusedLng], { animate: true, duration: 0.65 });
  }, [isLive, focusedLat, focusedLng]);

  const handleSelectBus = useCallback(
    (tripId) => {
      const bus = liveBuses.find((b) => String(b.trip_id) === String(tripId));
      if (!bus) return;
      setFocusedTripId(bus.trip_id);
      if (bus.route_id && onSelectRoute && String(bus.route_id) !== String(route?.id)) {
        onSelectRoute(String(bus.route_id));
      }
      if (bus.hasPosition && mapRef.current) {
        mapRef.current.flyTo([bus.latitude, bus.longitude], Math.max(mapRef.current.getZoom(), 16), {
          duration: 0.6,
        });
      }
    },
    [liveBuses, onSelectRoute, route?.id]
  );

  function showAllBuses() {
    setFocusedTripId(null);
    const map = mapRef.current;
    if (!map) return;

    if (positionedBuses.length === 1) {
      map.setView([positionedBuses[0].latitude, positionedBuses[0].longitude], 16, { animate: true });
      return;
    }
    if (positionedBuses.length >= 2) {
      const points = positionedBuses.map((b) => [b.latitude, b.longitude]);
      map.fitBounds(points, { padding: [56, 56], maxZoom: 16 });
      return;
    }
    fitRoute();
  }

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
    for (const b of positionedBuses) {
      if (!route || String(b.route_id) === String(route.id)) {
        points.push([b.latitude, b.longitude]);
      }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, pickedCoords, isLive]);

  const labelPlacements = useMemo(() => {
    void zoomLevel;
    return computeLabelPlacements(mapInstance, positionedBuses);
  }, [mapInstance, positionedBuses, zoomLevel]);

  const stopCount = route?.stops?.length ?? 0;
  const fullState = isFullscreen || expanded;
  const activeCount = liveBuses.length;
  const lostCount = positionedBuses.filter((b) => b.signalLost).length;

  const mapNode = (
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
                  activeCount === 0 ? "" : lostCount === activeCount && positionedBuses.length > 0 ? "is-lost" : "is-active"
                }`}
              >
                <Radio size={13} aria-hidden="true" />
                <span>
                  {activeCount === 0
                    ? "No active trip"
                    : focusedBus
                      ? focusedBus.signalLost
                        ? `Signal lost · ${focusedBus.plate_number}`
                        : `Following ${focusedBus.plate_number}`
                      : `${activeCount} active bus${activeCount === 1 ? "" : "es"}`}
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
              onClick={isLive ? showAllBuses : fitRoute}
              title={isLive ? "Show all active buses" : "Recenter map to route"}
              aria-label={isLive ? "Show all active buses" : "Recenter map to route"}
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

        {isLive &&
          positionedBuses.map((bus) => {
            const slot = labelPlacements[bus.trip_id] || LABEL_SLOTS[0];
            return (
              <BusMarker
                key={bus.trip_id}
                map={mapInstance}
                layerGroup={layerGroup}
                tripId={bus.trip_id}
                position={bus}
                heading={bus.heading}
                color={bus.color}
                label={bus.plate_number}
                routeLabel={bus.direction ? `${bus.route_name} (${bus.direction})` : bus.route_name}
                updatedAt={bus.updatedAt}
                signalLost={bus.signalLost}
                isFocused={String(focusedTripId) === String(bus.trip_id)}
                labelOffset={slot.offset}
                labelDirection={slot.direction}
                onSelect={handleSelectBus}
              />
            );
          })}
      </div>

      <div className="map-legend">
        <span><i className="leg-dot origin" />Origin</span>
        <span><i className="leg-dot stop" />Stop</span>
        <span><i className="leg-dot dest" />Destination</span>
        <span><i className="leg-dot fence" />Geofence</span>
        {isLive ? (
          <>
            <span><i className="leg-dot bus" />Active bus</span>
            <span><i className="leg-dot lost" />Signal lost</span>
          </>
        ) : (
          <span><i className="leg-dot picked" />Picked point</span>
        )}
      </div>
    </section>
  );

  if (!isLive) return mapNode;

  return (
    <div className="live-map-layout">
      {mapNode}

      <section className="panel bus-side-panel" aria-label="Active buses">
        <div className="bus-side-head">
          <div>
            <h3>Active Buses</h3>
            <span className="bus-side-count">
              {activeCount} running
            </span>
          </div>
          <button
            type="button"
            className="ghost btn-sm"
            onClick={showAllBuses}
            disabled={positionedBuses.length === 0 && !focusedTripId}
          >
            Show all
          </button>
        </div>

        {liveBuses.length === 0 ? (
          <div className="bus-side-empty">
            <Bus size={24} aria-hidden="true" />
            <strong>No active trips</strong>
            <p>Active buses appear here automatically when drivers start a trip.</p>
          </div>
        ) : (
          <ul className="bus-side-list">
            {liveBuses.map((bus) => {
              const isSelected = String(focusedTripId) === String(bus.trip_id);
              const statusClass = !bus.hasPosition
                ? "is-waiting"
                : bus.signalLost
                  ? "is-lost"
                  : "is-live";
              const statusText = !bus.hasPosition
                ? "Waiting GPS"
                : bus.signalLost
                  ? "Signal lost"
                  : "Live";

              return (
                <li key={bus.trip_id}>
                  <button
                    type="button"
                    className={`bus-list-item ${isSelected ? "is-selected" : ""}`}
                    onClick={() => handleSelectBus(bus.trip_id)}
                  >
                    <span
                      className="bus-color-dot"
                      style={{ background: bus.signalLost ? "#64748b" : bus.color }}
                      aria-hidden="true"
                    />
                    <div className="bus-list-body">
                      <div className="bus-list-top">
                        <strong>{bus.plate_number}</strong>
                        <span className={`bus-status-tag ${statusClass}`}>{statusText}</span>
                      </div>
                      <span className="bus-list-route">
                        {bus.direction ? `${bus.route_name} (${bus.direction})` : bus.route_name}
                      </span>
                      <span className="bus-list-meta">
                        {bus.updatedAt ? `Updated ${bus.updatedAt}` : "No GPS fix yet"}
                        {isSelected ? " · Following" : ""}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
