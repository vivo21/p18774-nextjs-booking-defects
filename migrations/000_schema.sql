DROP TABLE IF EXISTS booking_events;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS venues;
DROP TABLE IF EXISTS tenants;
DROP SEQUENCE IF EXISTS booking_id_seq;
DROP SEQUENCE IF EXISTS booking_event_id_seq;

CREATE TABLE tenants (
  tenant_id text PRIMARY KEY,
  name text NOT NULL,
  tz text NOT NULL
);

CREATE TABLE venues (
  venue_id text PRIMARY KEY,
  name text NOT NULL,
  capacity integer NOT NULL CHECK (capacity > 0),
  shared boolean NOT NULL DEFAULT true
);

CREATE TABLE users (
  user_id text PRIMARY KEY,
  tenant_id text NOT NULL REFERENCES tenants(tenant_id),
  role text NOT NULL CHECK (role IN ('admin', 'ops', 'member')),
  display_name text NOT NULL
);

CREATE TABLE bookings (
  tenant_id text NOT NULL REFERENCES tenants(tenant_id),
  booking_id integer NOT NULL,
  venue_id text NOT NULL REFERENCES venues(venue_id),
  idempotency_key text NOT NULL,
  title text NOT NULL,
  note text NOT NULL DEFAULT '',
  attendee_count integer NOT NULL CHECK (attendee_count > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  start_utc timestamptz NOT NULL,
  end_utc timestamptz NOT NULL,
  duration_min integer NOT NULL CHECK (duration_min > 0),
  day_key text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  created_by text NOT NULL REFERENCES users(user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, booking_id),
  CHECK (end_utc > start_utc)
);

CREATE INDEX bookings_venue_active_time_idx
  ON bookings (venue_id, start_utc)
  WHERE status = 'active';

CREATE INDEX bookings_tenant_day_idx
  ON bookings (tenant_id, day_key, start_utc, booking_id);

CREATE SEQUENCE booking_id_seq START WITH 90041 INCREMENT BY 1;
ALTER TABLE bookings ALTER COLUMN booking_id SET DEFAULT nextval('booking_id_seq');

CREATE TABLE booking_events (
  event_id bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('booking_created', 'booking_cancelled', 'booking_updated')),
  tenant_id text NOT NULL,
  booking_id integer NOT NULL,
  idempotency_key text,
  actor_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
