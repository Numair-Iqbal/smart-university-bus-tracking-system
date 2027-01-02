BEGIN;

CREATE TABLE IF NOT EXISTS arrival_events (
    id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trip_id    INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    stop_id    INTEGER NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
    arrived_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (trip_id, stop_id)
);

CREATE INDEX IF NOT EXISTS arrival_events_trip ON arrival_events (trip_id);

COMMIT;
