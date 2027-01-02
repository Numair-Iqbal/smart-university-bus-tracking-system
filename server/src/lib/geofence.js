export function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth radius in meters
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function detectArrivals(stops, points) {
  if (!Array.isArray(stops) || !Array.isArray(points) || points.length < 2) {
    return [];
  }
  const sortedPoints = [...points].sort((a, b) => a.seq - b.seq);
  const p1 = sortedPoints[sortedPoints.length - 2];
  const p2 = sortedPoints[sortedPoints.length - 1];

  const arrivals = [];
  for (const stop of stops) {
    const radius = stop.geofence_radius ?? 200;
    const d1 = haversineDistance(p1.latitude, p1.longitude, stop.latitude, stop.longitude);
    const d2 = haversineDistance(p2.latitude, p2.longitude, stop.latitude, stop.longitude);

    if (d1 <= radius && d2 <= radius) {
      const arrivedAt = p2.device_time || p2.recorded_at || new Date().toISOString();
      arrivals.push({
        stop_id: stop.id,
        arrived_at: arrivedAt,
      });
    }
  }
  return arrivals;
}
