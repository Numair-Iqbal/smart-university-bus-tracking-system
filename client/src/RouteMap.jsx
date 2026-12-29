import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Layers, LocateFixed, MapPin, Maximize2, Minimize2 } from "lucide-react";

const DEFAULT_CENTER = [30.9612, 70.9428]; // University of Layyah default viewport

const BASE_LAYERS = {
  street: {
    label: "Map",
    url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    attribution: "&copy; OpenStreetMap &copy; CARTO",
    maxZoom: 20,
  },
  satellite: {
    label: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
    maxZoom: 19,
  },
  clean: {
    label: "Minimal",
    url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
    attribution: "&copy; OpenStreetMap &copy; CARTO",
    maxZoom: 20,
  },
};

export default function RouteMap({ route, pickedCoords, onPickCoords }) {
  const [mapStyle, setMapStyle] = useState("street");
  const [expanded, setExpanded] = useState(false);

  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileRef = useRef(null);
  const layerRef = useRef(null);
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

    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.control.scale({ position: "bottomleft", imperial: false }).addTo(map);

    const cfg = BASE_LAYERS.street;
    tileRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    map.on("click", (event) => {
      if (pickHandlerRef.current) {
        pickHandlerRef.current({
          latitude: Number(event.latlng.lat.toFixed(6)),
          longitude: Number(event.latlng.lng.toFixed(6)),
        });
      }
    });

    mapRef.current = map;
    layerRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) map.removeLayer(tileRef.current);
    const cfg = BASE_LAYERS[mapStyle] || BASE_LAYERS.street;
    tileRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    tileRef.current.bringToBack();
  }, [mapStyle]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const timer = window.setTimeout(() => map.invalidateSize(), 180);
    return () => window.clearTimeout(timer);
  }, [expanded]);

  function fitRoute() {
    const map = mapRef.current;
    if (!map) return;
    const orderedStops = [...(route?.stops || [])].sort((a, b) => a.stop_order - b.stop_order);
    const points = orderedStops.map((s) => [Number(s.latitude), Number(s.longitude)]);
    if (points.length === 1) map.setView(points[0], 16, { animate: true });
    else if (points.length >= 2) map.fitBounds(points, { padding: [44, 44], maxZoom: 16 });
    else map.setView(DEFAULT_CENTER, 14, { animate: true });
  }

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const orderedStops = [...(route?.stops || [])].sort((a, b) => a.stop_order - b.stop_order);
    const points = orderedStops.map((s) => [Number(s.latitude), Number(s.longitude)]);

    // Dual-stroke Google Maps style route path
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
      L.marker(pos, { icon })
        .bindPopup(
          `<div class="gmap-popup">` +
            `<div class="gmap-popup-tag">${roleTag}Stop #${s.stop_order}</div>` +
            `<strong>${s.name}</strong>` +
            `<div class="gmap-popup-meta">${Number(s.latitude).toFixed(5)}, ${Number(s.longitude).toFixed(5)}</div>` +
            `<div class="gmap-popup-radius">Geofence: ${s.geofence_radius} m</div>` +
          `</div>`
        )
        .addTo(group);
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
      map.fitBounds(points, { padding: [44, 44], maxZoom: 16 });
    } else if (!pickedCoords) {
      map.setView(DEFAULT_CENTER, 14);
    }
  }, [route, pickedCoords]);

  const stopCount = route?.stops?.length ?? 0;

  return (
    <section className={`panel map-panel ${expanded ? "is-expanded" : ""}`}>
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

      <div className="map-stage">
        <div className="map-floating-bar">
          <div className="map-layer-switch" role="group" aria-label="Map layer style">
            <Layers size={14} className="layer-icon" aria-hidden="true" />
            {Object.entries(BASE_LAYERS).map(([key, cfg]) => (
              <button
                key={key}
                type="button"
                className={mapStyle === key ? "active" : ""}
                onClick={() => setMapStyle(key)}
              >
                {cfg.label}
              </button>
            ))}
          </div>
          <div className="map-floating-actions">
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
              onClick={() => setExpanded((prev) => !prev)}
              title={expanded ? "Collapse map" : "Expand map"}
              aria-label={expanded ? "Collapse map" : "Expand map"}
            >
              {expanded ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div className="route-map-box" ref={containerRef} aria-label="Interactive route and stops map" />
      </div>

      <div className="map-legend">
        <span><i className="leg-dot origin" />Origin</span>
        <span><i className="leg-dot stop" />Stop</span>
        <span><i className="leg-dot dest" />Destination</span>
        <span><i className="leg-dot fence" />Geofence</span>
        <span><i className="leg-dot picked" />Picked point</span>
      </div>
    </section>
  );
}
