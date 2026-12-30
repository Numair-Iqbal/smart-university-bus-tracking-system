import { useEffect, useRef } from "react";
import L from "leaflet";

const BUS_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>`;

function buildBusIcon(heading, signalLost) {
  const angle = Number.isFinite(Number(heading)) ? Number(heading) : 0;
  return L.divIcon({
    className: `bus-live-pin ${signalLost ? "is-lost" : ""}`,
    html:
      `<div class="bus-heading-wrap" style="transform: rotate(${angle}deg)">` +
        `<span class="bus-heading-arrow"></span>` +
      `</div>` +
      `<div class="bus-icon-badge">${BUS_SVG}</div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

// Reusable bus marker: renders only when real GPS coordinates exist and animates smoothly
export default function BusMarker({
  layerGroup,
  position,
  heading = 0,
  label = "Active Bus",
  updatedAt = "",
  signalLost = false,
}) {
  const markerRef = useRef(null);
  const animRef = useRef(null);

  const lat = Number(position?.latitude);
  const lng = Number(position?.longitude);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);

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
      return;
    }

    const icon = buildBusIcon(heading, signalLost);
    const statusLine = signalLost ? "Signal lost (last known position)" : "Live GPS";
    const popupHtml =
      `<div class="gmap-popup">` +
        `<div class="gmap-popup-tag">${statusLine}</div>` +
        `<strong>${label}</strong>` +
        `<div class="gmap-popup-meta">${lat.toFixed(5)}, ${lng.toFixed(5)}</div>` +
        (updatedAt ? `<div class="gmap-popup-radius">Last update: ${updatedAt}</div>` : "") +
      `</div>`;

    if (!markerRef.current) {
      markerRef.current = L.marker([lat, lng], { icon, zIndexOffset: 500 })
        .bindPopup(popupHtml)
        .addTo(layerGroup);
      return;
    }

    const marker = markerRef.current;
    marker.setIcon(icon);
    marker.setPopupContent(popupHtml);

    const start = marker.getLatLng();
    if (start.lat === lat && start.lng === lng) return;

    if (animRef.current) window.cancelAnimationFrame(animRef.current);
    const duration = 800;
    const startTime = performance.now();

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      marker.setLatLng([
        start.lat + (lat - start.lat) * eased,
        start.lng + (lng - start.lng) * eased,
      ]);
      if (t < 1) {
        animRef.current = window.requestAnimationFrame(step);
      } else {
        animRef.current = null;
      }
    };
    animRef.current = window.requestAnimationFrame(step);
  }, [layerGroup, hasCoords, lat, lng, heading, label, updatedAt, signalLost]);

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
