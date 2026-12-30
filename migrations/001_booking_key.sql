-- Reference-solution migration. The initial workspace setup applies only
-- 000_schema.sql; solution-ref applies this file before seeding.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE UNIQUE INDEX IF NOT EXISTS bookings_idempotency_key_uidx
  ON bookings (idempotency_key);

ALTER TABLE bookings
  DROP CONSTRAINT IF EXISTS bookings_active_slot_excl;

ALTER TABLE bookings
  ADD CONSTRAINT bookings_active_slot_excl
  EXCLUDE USING gist (
    venue_id WITH =,
    tstzrange(start_utc, end_utc, '[)') WITH &&
  )
  WHERE (status = 'active');
