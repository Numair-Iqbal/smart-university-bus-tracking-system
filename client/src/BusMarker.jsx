import { useEffect, useRef } from "react";
import L from "leaflet";

function buildBusSvg(color, signalLost) {
  const body = signalLost ? "#64748b" : color;
  const trim = signalLost ? "#475569" : "#0f172a";
  const roof = signalLost ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.28)";
  const headlight = signalLost ? "#cbd5e1" : "#fef08a";
  const taillight = signalLost ? "#94a3b8" : "#ef4444";

  // Top-view bus facing UP (0 deg = North)
  return (
    `<svg class="bus-svg" width="26" height="50" viewBox="0 0 26 50" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
      // Soft shadow
      `<rect x="4" y="4" width="20" height="44" rx="6" fill="rgba(15,23,42,0.28)"/>` +
      // Side mirrors
      `<rect x="0.5" y="10.5" width="3" height="2.4" rx="1" fill="${trim}"/>` +
      `<rect x="22.5" y="10.5" width="3" height="2.4" rx="1" fill="${trim}"/>` +
      // Main body
      `<rect x="3" y="2" width="20" height="44" rx="5.5" fill="${body}" stroke="${trim}" stroke-width="1.2"/>` +
      // Headlights (front = top)
      `<rect x="5" y="2.6" width="4.2" height="2" rx="1" fill="${headlight}"/>` +
      `<rect x="16.8" y="2.6" width="4.2" height="2" rx="1" fill="${headlight}"/>` +
      // Front windscreen
      `<path d="M5.2 6.8C5.2 5.9 6.2 5.3 13 5.3C19.8 5.3 20.8 5.9 20.8 6.8L20.1 11.4C20 12 19.4 12.3 13 12.3C6.6 12.3 6 12 5.9 11.4L5.2 6.8Z" fill="#0f172a" fill-opacity="0.88"/>` +
      // Windscreen glare
      `<path d="M7.2 6.9C9 6.5 11.8 6.4 14.5 6.6L13.2 10.8C10.8 10.8 8.6 10.7 7.4 10.5L7.2 6.9Z" fill="#ffffff" fill-opacity="0.22"/>` +
      // Left & right side windows
      `<rect x="3.9" y="14.2" width="1.7" height="24" rx="0.8" fill="#0f172a" fill-opacity="0.65"/>` +
      `<rect x="20.4" y="14.2" width="1.7" height="24" rx="0.8" fill="#0f172a" fill-opacity="0.65"/>` +
      // Roof panel
      `<rect x="6.5" y="14" width="13" height="24.5" rx="2.6" fill="${roof}" stroke="rgba(255,255,255,0.4)" stroke-width="0.7"/>` +
      // Front & rear roof AC/hatch units
      `<rect x="9.3" y="17.5" width="7.4" height="5.2" rx="1.4" fill="rgba(255,255,255,0.78)" stroke="rgba(15,23,42,0.2)" stroke-width="0.6"/>` +
      `<line x1="10.8" y1="20.1" x2="15.2" y2="20.1" stroke="rgba(15,23,42,0.28)" stroke-width="0.7" stroke-linecap="round"/>` +
      `<rect x="10" y="29.8" width="6" height="4.2" rx="1.2" fill="rgba(255,255,255,0.68)" stroke="rgba(15,23,42,0.18)" stroke-width="0.6"/>` +
      // Rear window
      `<rect x="6.2" y="40.6" width="13.6" height="2.6" rx="1" fill="#0f172a" fill-opacity="0.8"/>` +
      // Rear tail lights
      `<rect x="5" y="44.2" width="4" height="1.6" rx="0.7" fill="${taillight}"/>` +
      `<rect x="17" y="44.2" width="4" height="1.6" rx="0.7" fill="${taillight}"/>` +
    `</svg>`
  );
}

function buildBusIcon(angle, color, signalLost, isFocused) {
  return L.divIcon({
    className: `bus-live-pin ${signalLost ? "is-lost" : ""} ${isFocused ? "is-focused" : ""}`,
    html:
      `<div class="bus-scale-wrap">` +
        `<div class="bus-rotor" style="transform: rotate(${angle}deg)">` +
          buildBusSvg(color, signalLost) +
        `</div>` +
      `</div>`,
    iconSize: [54, 54],
    iconAnchor: [27, 27],
  });
}

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function distanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calculateBearing(lat1, lng1, lat2, lng2) {
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function shortestAngleDelta(from, to) {
  return ((to - from + 540) % 360) - 180;
}

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function computeZoomScale(zoom) {
  return Math.max(0.76, Math.min(1.22, 1 + (zoom - 14) * 0.06));
}

// Reusable detailed top-view bus marker with smooth movement and shortest-angle turning
export default function BusMarker({
  map,
  layerGroup,
  tripId,
  position,
  heading = null,
  color = "#2563eb",
  label = "Active Bus",
  routeLabel = "",
  updatedAt = "",
  signalLost = false,
  isFocused = false,
  labelOffset = [0, -30],
  labelDirection = "top",
  onSelect = null,
}) {
  const markerRef = useRef(null);
  const animRef = useRef(null);
  const prevPosRef = useRef(null);
  const angleRef = useRef(0);
  const onSelectRef = useRef(onSelect);
  const zoomScaleRef = useRef(1);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  const lat = Number(position?.latitude);
  const lng = Number(position?.longitude);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
  const offsetX = labelOffset?.[0] ?? 0;
  const offsetY = labelOffset?.[1] ?? -30;

  // Keep SVG scale slightly tied to map zoom
  useEffect(() => {
    if (!map) return;
    const applyScale = () => {
      const scale = computeZoomScale(map.getZoom());
      zoomScaleRef.current = scale;
      const el = markerRef.current?.getElement();
      if (el) el.style.setProperty("--bus-scale", String(scale));
    };
    applyScale();
    map.on("zoomend", applyScale);
    return () => {
      map.off("zoomend", applyScale);
    };
  }, [map]);

  useEffect(() => {
    if (!layerGroup || !hasCoords) {
      if (animRef.current) {
        window.cancelAnimationFrame(animRef.current);
        animRef.current = null;
      }
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      prevPosRef.current = null;
      return;
    }

    // Decide target heading: GPS heading -> bearing from last 2 points -> keep last direction
    let targetAngle = angleRef.current;
    const validHeading =
      heading !== null &&
      heading !== undefined &&
      heading !== "" &&
      Number.isFinite(Number(heading)) &&
      Number(heading) >= 0 &&
      Number(heading) <= 360;

    if (validHeading) {
      targetAngle = Number(heading);
    } else if (prevPosRef.current) {
      const moved = distanceMeters(prevPosRef.current.lat, prevPosRef.current.lng, lat, lng);
      if (moved >= 3) {
        targetAngle = calculateBearing(prevPosRef.current.lat, prevPosRef.current.lng, lat, lng);
      }
    }

    const displayColor = signalLost ? "#64748b" : color;
    const statusLine = signalLost ? "Signal lost (last known position)" : "Live GPS";
    const popupHtml =
      `<div class="gmap-popup">` +
        `<div class="gmap-popup-tag" style="color:${displayColor}">${statusLine}</div>` +
        `<strong>${escapeHtml(label)}</strong>` +
        (routeLabel ? `<div class="gmap-popup-route">${escapeHtml(routeLabel)}</div>` : "") +
        `<div class="gmap-popup-meta">${lat.toFixed(5)}, ${lng.toFixed(5)}</div>` +
        (updatedAt ? `<div class="gmap-popup-radius">Last update: ${escapeHtml(updatedAt)}</div>` : "") +
      `</div>`;

    const tooltipHtml =
      `<span class="bus-label-dot" style="background:${displayColor}"></span>` +
      `<span>${escapeHtml(label)}</span>`;

    if (!markerRef.current) {
      angleRef.current = targetAngle;
      prevPosRef.current = { lat, lng };

      const marker = L.marker([lat, lng], {
        icon: buildBusIcon(angleRef.current, color, signalLost, isFocused),
        zIndexOffset: isFocused ? 800 : 500,
      })
        .bindPopup(popupHtml)
        .bindTooltip(tooltipHtml, {
          permanent: true,
          direction: labelDirection,
          offset: [offsetX, offsetY],
          className: `bus-number-label ${signalLost ? "is-lost" : ""} ${isFocused ? "is-focused" : ""}`,
        })
        .on("click", () => {
          onSelectRef.current?.(tripId);
        })
        .addTo(layerGroup);

      const el = marker.getElement();
      if (el) el.style.setProperty("--bus-scale", String(zoomScaleRef.current));

      markerRef.current = marker;
      return;
    }

    const marker = markerRef.current;
    const startAngle = angleRef.current;
    const angleDelta = shortestAngleDelta(startAngle, targetAngle);
    const start = marker.getLatLng();

    marker.setZIndexOffset(isFocused ? 800 : 500);
    marker.setIcon(buildBusIcon(startAngle, color, signalLost, isFocused));
    marker.setPopupContent(popupHtml);

    const tooltip = marker.getTooltip();
    if (tooltip) {
      tooltip.setContent(tooltipHtml);
      tooltip.options.direction = labelDirection;
      tooltip.options.offset = [offsetX, offsetY];
      tooltip.options.className = `bus-number-label ${signalLost ? "is-lost" : ""} ${isFocused ? "is-focused" : ""}`;
      const tipEl = tooltip.getElement();
      if (tipEl) {
        tipEl.className = `leaflet-tooltip bus-number-label leaflet-tooltip-${labelDirection} ${
          signalLost ? "is-lost" : ""
        } ${isFocused ? "is-focused" : ""}`;
      }
      if (tooltip.update) tooltip.update();
    }

    const el = marker.getElement();
    if (el) el.style.setProperty("--bus-scale", String(zoomScaleRef.current));

    const movedPos = Math.abs(start.lat - lat) > 1e-7 || Math.abs(start.lng - lng) > 1e-7;
    const movedAngle = Math.abs(angleDelta) > 0.2;

    prevPosRef.current = { lat, lng };

    if (!movedPos && !movedAngle) {
      angleRef.current = targetAngle;
      return;
    }

    if (animRef.current) window.cancelAnimationFrame(animRef.current);
    const duration = 800;
    const startTime = performance.now();

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);

      const curLat = start.lat + (lat - start.lat) * eased;
      const curLng = start.lng + (lng - start.lng) * eased;
      const curAngle = startAngle + angleDelta * eased;

      marker.setLatLng([curLat, curLng]);
      const rotor = marker.getElement()?.querySelector(".bus-rotor");
      if (rotor) {
        rotor.style.transform = `rotate(${curAngle}deg)`;
      }
      angleRef.current = curAngle;

      if (t < 1) {
        animRef.current = window.requestAnimationFrame(step);
      } else {
        angleRef.current = (startAngle + angleDelta + 360) % 360;
        animRef.current = null;
      }
    };
    animRef.current = window.requestAnimationFrame(step);
  }, [
    layerGroup,
    tripId,
    hasCoords,
    lat,
    lng,
    heading,
    color,
    label,
    routeLabel,
    updatedAt,
    signalLost,
    isFocused,
    offsetX,
    offsetY,
    labelDirection,
  ]);

  useEffect(() => {
    return () => {
      if (animRef.current) window.cancelAnimationFrame(animRef.current);
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
    };
  }, []);

  return null;
}
