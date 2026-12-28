BEGIN;

-- Admin, driver and student accounts
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    email         VARCHAR(255) NOT NULL,
    password_hash TEXT NOT NULL,
    role          VARCHAR(10) NOT NULL CHECK (role IN ('admin', 'driver', 'student')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One account per email, ignoring capital letters
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (lower(email));

CREATE TABLE IF NOT EXISTS buses (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    plate_number VARCHAR(20) NOT NULL UNIQUE,
    capacity     INTEGER NOT NULL CHECK (capacity > 0),
    status       VARCHAR(20) NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active', 'maintenance', 'inactive'))
);

CREATE TABLE IF NOT EXISTS routes (
    id               INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name             VARCHAR(100) NOT NULL,
    direction        VARCHAR(50) NOT NULL,
    ordered_polyline JSONB NOT NULL DEFAULT '[]'  -- route points in order
);

CREATE TABLE IF NOT EXISTS stops (
    id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    route_id        INTEGER NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    name            VARCHAR(100) NOT NULL,
    latitude        DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude       DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    stop_order      INTEGER NOT NULL CHECK (stop_order > 0),
    geofence_radius INTEGER NOT NULL DEFAULT 200
                    CHECK (geofence_radius BETWEEN 100 AND 300),
    UNIQUE (route_id, stop_order)
);

COMMIT;