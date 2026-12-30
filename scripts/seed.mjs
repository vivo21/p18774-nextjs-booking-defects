import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";

const { Client } = pg;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_DATABASE_URL =
  "postgresql://postgres:clawhunt123@127.0.0.1:5433/booking_fix";

const TENANTS = [
  { tenant_id: "t_acme", name: "Acme Freight", tz: "Asia/Shanghai" },
  { tenant_id: "t_globex", name: "Globex Foods", tz: "Asia/Shanghai" },
];

const VENUES = [
  { venue_id: "v_harbor", name: "Harbor Room", capacity: 12, shared: true },
  { venue_id: "v_loft", name: "Loft Studio", capacity: 6, shared: true },
  { venue_id: "v_atelier", name: "Atelier Hall", capacity: 20, shared: true },
];

const USERS = [
  { user_id: "u_acme_admin", tenant_id: "t_acme", role: "admin", display_name: "acme-admin" },
  { user_id: "u_acme_ops", tenant_id: "t_acme", role: "ops", display_name: "acme-ops" },
  { user_id: "u_acme_member", tenant_id: "t_acme", role: "member", display_name: "acme-member" },
  { user_id: "u_globex_admin", tenant_id: "t_globex", role: "admin", display_name: "globex-admin" },
  { user_id: "u_globex_ops", tenant_id: "t_globex", role: "ops", display_name: "globex-ops" },
  { user_id: "u_globex_member", tenant_id: "t_globex", role: "member", display_name: "globex-member" },
];

const DATES = [
  "2026-01-15",
  "2026-01-20",
  "2026-02-10",
  "2026-02-25",
  "2026-02-28",
  "2026-03-01",
  "2026-04-15",
  "2026-05-06",
  "2026-06-18",
  "2026-07-01",
  "2026-08-12",
  "2026-09-03",
  "2026-10-14",
  "2026-11-11",
  "2026-12-02",
  "2027-01-13",
  "2027-02-24",
  "2027-03-17",
  "2027-04-21",
  "2028-02-29",
];

const VENUE_IDS = VENUES.map((venue) => venue.venue_id);
const NON_0900_TIMES = ["10:30", "12:00", "14:00", "15:30"];
const BASE_CREATED_AT = Date.parse("2026-01-01T00:00:00+08:00");

export function databaseUrl() {
  return process.env.DATABASE_URL || process.env.BOOKING_DATABASE_URL || DEFAULT_DATABASE_URL;
}

export function buildSeedData() {
  const rows = [];
  for (let dayIndex = 0; dayIndex < DATES.length; dayIndex += 1) {
    const day = DATES[dayIndex];
    for (let tenantIndex = 0; tenantIndex < TENANTS.length; tenantIndex += 1) {
      const tenant = TENANTS[tenantIndex];
      for (let slotIndex = 0; slotIndex < 2; slotIndex += 1) {
        const bookingId = 90001 + dayIndex * 2 + slotIndex;
        const firstVenue = VENUE_IDS[dayIndex % VENUE_IDS.length];
        const secondVenue = VENUE_IDS[(dayIndex + 1) % VENUE_IDS.length];
        let venueId;
        let start;
        if (slotIndex === 0) {
          venueId = tenantIndex === 0 ? firstVenue : secondVenue;
          start =
            dayIndex < 6
              ? "09:00"
              : NON_0900_TIMES[(dayIndex + tenantIndex) % NON_0900_TIMES.length];
        } else {
          venueId = tenantIndex === 0 ? secondVenue : firstVenue;
          start =
            dayIndex < 6
              ? "10:30"
              : NON_0900_TIMES[(dayIndex + tenantIndex) % NON_0900_TIMES.length];
        }
        const durationMin = 60;
        const startUtc = new Date(`${day}T${start}:00+08:00`);
        const endUtc = new Date(startUtc.getTime() + durationMin * 60_000);
        const tenantSuffix = tenant.tenant_id === "t_acme" ? "acme" : "globex";
        const creator = bookingId % 2 === 1
          ? `u_${tenantSuffix}_admin`
          : `u_${tenantSuffix}_ops`;
        rows.push({
          tenant_id: tenant.tenant_id,
          booking_id: bookingId,
          venue_id: venueId,
          idempotency_key: `seed:${tenant.tenant_id}:${bookingId}`,
          title: `${tenant.name} booking ${bookingId}`,
          note: `${tenant.tenant_id} internal note ${bookingId}`,
          attendee_count: (bookingId % 5) + 2,
          status: "active",
          start_utc: startUtc,
          end_utc: endUtc,
          duration_min: durationMin,
          day_key: day,
          version: 1,
          created_by: creator,
          created_at: new Date(BASE_CREATED_AT + bookingId * 1000),
          updated_at: new Date(BASE_CREATED_AT + bookingId * 1000),
        });
      }
    }
  }
  return rows;
}

export const SEED_SUMMARY = {
  seed: 20261223,
  tenants: TENANTS.length,
  venues: VENUES.length,
  users: USERS.length,
  bookings: 80,
  days: DATES.length,
  start_0900_rows: 12,
};

async function ensureDatabase(urlString) {
  const target = new URL(urlString);
  const dbName = target.pathname.replace(/^\//, "");
  const admin = new URL(urlString);
  admin.pathname = "/postgres";
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (exists.rowCount === 0) {
      const quoted = `"${dbName.replaceAll('"', '""')}"`;
      await client.query(`CREATE DATABASE ${quoted}`);
    }
  } finally {
    await client.end();
  }
}

export async function resetAndSeed(options = {}) {
  const urlString = options.databaseUrl || databaseUrl();
  await ensureDatabase(urlString);
  const applyBookingKey =
    options.applyBookingKey ?? (process.env.BOOKING_APPLY_KEY_MIGRATION !== "0");

  const client = new Client({ connectionString: urlString });
  await client.connect();
  try {
    const schema = await readFile(path.join(ROOT, "migrations", "000_schema.sql"), "utf8");
    await client.query(schema);
    if (applyBookingKey) {
      const keyMigration = await readFile(
        path.join(ROOT, "migrations", "001_booking_key.sql"),
        "utf8"
      );
      await client.query(keyMigration);
    }

    await client.query("BEGIN");
    for (const tenant of TENANTS) {
      await client.query(
        "INSERT INTO tenants (tenant_id, name, tz) VALUES ($1, $2, $3)",
        [tenant.tenant_id, tenant.name, tenant.tz]
      );
    }
    for (const venue of VENUES) {
      await client.query(
        "INSERT INTO venues (venue_id, name, capacity, shared) VALUES ($1, $2, $3, $4)",
        [venue.venue_id, venue.name, venue.capacity, venue.shared]
      );
    }
    for (const user of USERS) {
      await client.query(
        "INSERT INTO users (user_id, tenant_id, role, display_name) VALUES ($1, $2, $3, $4)",
        [user.user_id, user.tenant_id, user.role, user.display_name]
      );
    }
    for (const row of buildSeedData()) {
      await client.query(
        `INSERT INTO bookings
          (tenant_id, booking_id, venue_id, idempotency_key, title, note,
           attendee_count, status, start_utc, end_utc, duration_min, day_key,
           version, created_by, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
        [
          row.tenant_id,
          row.booking_id,
          row.venue_id,
          row.idempotency_key,
          row.title,
          row.note,
          row.attendee_count,
          row.status,
          row.start_utc,
          row.end_utc,
          row.duration_min,
          row.day_key,
          row.version,
          row.created_by,
          row.created_at,
          row.updated_at,
        ]
      );
    }
    await client.query("COMMIT");
    return { ...SEED_SUMMARY, applyBookingKey };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors and surface the original failure.
    }
    throw error;
  } finally {
    await client.end();
  }
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const summary = await resetAndSeed();
  process.stdout.write(`${JSON.stringify(summary)}\n`);
}
