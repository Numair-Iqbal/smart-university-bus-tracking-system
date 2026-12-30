BEGIN;

CREATE TABLE IF NOT EXISTS trips (
    id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bus_id     INTEGER NOT NULL REFERENCES buses(id) ON DELETE RESTRICT,
    route_id   INTEGER NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
    driver_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status     VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at   TIMESTAMPTZ
);

-- A driver or bus can have at most one active trip at a time
CREATE UNIQUE INDEX IF NOT EXISTS trips_one_active_driver ON trips (driver_id) WHERE status = 'active';
CREATE UNIQUE INDEX IF NOT EXISTS trips_one_active_bus ON trips (bus_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS location_points (
    id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trip_id     INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    seq         INTEGER NOT NULL CHECK (seq > 0),
    latitude    DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN 23.5 AND 37.5),
    longitude   DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN 60.5 AND 78),
    heading     DOUBLE PRECISION CHECK (heading IS NULL OR (heading >= 0 AND heading <= 360)),
    accuracy    DOUBLE PRECISION NOT NULL CHECK (accuracy > 0 AND accuracy <= 50),
        speed       DOUBLE PRECISION CHECK (speed IS NULL OR speed >= 0),
    device_time TIMESTAMPTZ,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (trip_id, seq)
);

CREATE INDEX IF NOT EXISTS location_points_trip_recorded ON location_points (trip_id, recorded_at DESC);

COMMIT;
