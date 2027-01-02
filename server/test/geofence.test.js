import test from "node:test";
import assert from "node:assert";
import { haversineDistance, detectArrivals } from "../src/lib/geofence.js";

test("haversineDistance computes correct approximate distance", () => {
  const dist = haversineDistance(30.0, 71.0, 30.001, 71.0);
  assert.ok(dist > 100 && dist < 125, `Expected ~111m, got ${dist}`);
});

test("detectArrivals returns empty if fewer than 2 points", () => {
  const stops = [{ id: 1, latitude: 30.0, longitude: 71.0, geofence_radius: 200 }];
  const points = [{ seq: 1, latitude: 30.0, longitude: 71.0 }];
  const arrivals = detectArrivals(stops, points);
  assert.strictEqual(arrivals.length, 0);
});

test("detectArrivals returns no arrival if only one point is inside", () => {
  const stops = [{ id: 1, latitude: 30.0, longitude: 71.0, geofence_radius: 200 }];
  const points = [
    { seq: 1, latitude: 30.005, longitude: 71.0 },
    { seq: 2, latitude: 30.0, longitude: 71.0 },
  ];
  const arrivals = detectArrivals(stops, points);
  assert.strictEqual(arrivals.length, 0);
});

test("detectArrivals detects arrival when last 2 points are inside radius", () => {
  const stops = [{ id: 1, latitude: 30.0, longitude: 71.0, geofence_radius: 200 }];
  const points = [
    { seq: 1, latitude: 30.0001, longitude: 71.0, device_time: "2027-01-02T10:00:00Z" },
    { seq: 2, latitude: 30.0002, longitude: 71.0, device_time: "2027-01-02T10:00:05Z" },
  ];
  const arrivals = detectArrivals(stops, points);
  assert.strictEqual(arrivals.length, 1);
  assert.strictEqual(arrivals[0].stop_id, 1);
  assert.strictEqual(arrivals[0].arrived_at, "2027-01-02T10:00:05Z");
});

test("detectArrivals handles repeated points inside geofence (subsequent check)", () => {
  const stops = [{ id: 1, latitude: 30.0, longitude: 71.0, geofence_radius: 200 }];
  // Points 2 and 3 are both inside
  const points = [
    { seq: 1, latitude: 30.0, longitude: 71.0 },
    { seq: 2, latitude: 30.0001, longitude: 71.0 },
    { seq: 3, latitude: 30.0002, longitude: 71.0, recorded_at: "2027-01-02T10:00:10Z" },
  ];
  const arrivals = detectArrivals(stops, points);
  assert.strictEqual(arrivals.length, 1);
  assert.strictEqual(arrivals[0].arrived_at, "2027-01-02T10:00:10Z");
});
