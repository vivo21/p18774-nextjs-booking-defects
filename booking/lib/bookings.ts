import { query, withTransaction } from "./db";
import { requireTenantAdminOrOwner } from "./auth";
import {
  dayKeyOf,
  fmtLocalTime,
  formatMinutes,
  localDateTimeOf,
  slotEndUtc,
  slotStartUtc,
} from "./slots";
import { smsClient } from "./notify";
import {
  HttpError,
  type BookingItem,
  type BookingRow,
  type CancelBookingInput,
  type CreateBookingInput,
  type UpdateBookingInput,
  type VenueRow,
} from "./types";

const BOOKING_COLUMNS = `
  booking_id, tenant_id, venue_id, idempotency_key, title, note,
  attendee_count, status, start_utc, end_utc, duration_min, day_key,
  version, created_by, created_at, updated_at
`;

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function serializeBooking(row: BookingRow): BookingItem {
  const startLocal = localDateTimeOf(row.start_utc);
  const endLocal = localDateTimeOf(row.end_utc);
  return {
    booking_id: row.booking_id,
    tenant_id: row.tenant_id,
    venue_id: row.venue_id,
    idempotency_key: row.idempotency_key,
    title: row.title,
    note: row.note,
    attendee_count: row.attendee_count,
    status: row.status,
    start_utc: iso(row.start_utc),
    end_utc: iso(row.end_utc),
    start_local: fmtLocalTime(row.start_utc),
    end_local: fmtLocalTime(row.end_utc),
    day_key: row.day_key,
    duration_min: row.duration_min,
    version: row.version,
    created_by: row.created_by,
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
  };
}

export async function getVenueById(venueId: string): Promise<VenueRow | null> {
  const result = await query<VenueRow>(
    "SELECT venue_id, name, capacity, shared FROM venues WHERE venue_id = $1",
    [venueId]
  );
  return result.rows[0] ?? null;
}

export async function listVenueBookings(
  tenantId: string,
  venueId: string,
  dayKey: string
): Promise<BookingItem[]> {
  const result = await query<BookingRow>(
    `SELECT ${BOOKING_COLUMNS}
       FROM bookings
      WHERE tenant_id = $1 AND venue_id = $2 AND day_key = $3 AND status = 'active'
      ORDER BY start_utc ASC, booking_id ASC`,
    [tenantId, venueId, dayKey]
  );
  return result.rows.map(serializeBooking);
}

export async function getBookingDetailRaw(
  tenantId: string,
  bookingId: number
): Promise<BookingItem | null> {
  const result = await query<BookingRow>(
    `SELECT ${BOOKING_COLUMNS}
       FROM bookings
      WHERE tenant_id = $1 AND booking_id = $2`,
    [tenantId, bookingId]
  );
  return result.rows[0] ? serializeBooking(result.rows[0]) : null;
}

export interface SearchBookingOptions {
  tenantId: string;
  q?: string;
  page: number;
  pageSize: number;
}

export async function listBookingsSearch(options: SearchBookingOptions): Promise<{
  bookings: BookingItem[];
  total: number;
  page: number;
  page_size: number;
}> {
  const params: unknown[] = [options.tenantId];
  let where = "tenant_id = $1";
  if (options.q) {
    params.push(`%${options.q}%`);
    where += ` AND (title ILIKE $2 OR note ILIKE $2)`;
  }
  const count = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM bookings WHERE ${where}`,
    params
  );
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;
  const rows = await query<BookingRow>(
    `SELECT ${BOOKING_COLUMNS}
       FROM bookings
      WHERE ${where}
      ORDER BY start_utc ASC, booking_id ASC
      LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    [...params, options.pageSize, (options.page - 1) * options.pageSize]
  );
  return {
    bookings: rows.rows.map(serializeBooking),
    total: count.rows[0]?.total ?? 0,
    page: options.page,
    page_size: options.pageSize,
  };
}

export async function getAvailability(
  venueId: string,
  dayKey: string
): Promise<Array<{ start: string; end: string; ok: boolean }>> {
  const dayStart = slotStartUtc(dayKey, "08:00");
  const dayEnd = slotStartUtc(dayKey, "18:00");
  const rows = await query<{ start_utc: Date | string; end_utc: Date | string }>(
    `SELECT start_utc, end_utc
       FROM bookings
      WHERE venue_id = $1 AND status = 'active'
        AND start_utc < $3 AND end_utc > $2`,
    [venueId, dayStart, dayEnd]
  );
  const busy = rows.rows.map((row) => [
    new Date(row.start_utc).getTime(),
    new Date(row.end_utc).getTime(),
  ] as const);

  const slots: Array<{ start: string; end: string; ok: boolean }> = [];
  for (let hour = 8; hour < 18; hour += 1) {
    const minutes = hour * 60;
    const start = slotStartUtc(dayKey, formatMinutes(minutes));
    const end = new Date(start.getTime() + 60 * 60_000);
    const ok = !busy.some(
      ([busyStart, busyEnd]) =>
        busyStart < end.getTime() && busyEnd > start.getTime()
    );
    slots.push({
      start: formatMinutes(minutes),
      end: formatMinutes(minutes + 60),
      ok,
    });
  }
  return slots;
}

export async function createBooking(input: CreateBookingInput): Promise<{
  booking: BookingItem;
  replayed: boolean;
}> {
  const startUtc = slotStartUtc(input.date, input.start);
  const endUtc = slotEndUtc(startUtc, input.durationMin);
  const dayKey = dayKeyOf(startUtc);
  const note = input.note ?? "";

  const outcome = await withTransaction(async (tx) => {
    // The idempotency key is global: serialize same-key requests across venues
    // before checking for an existing booking. The venue row lock below still
    // serializes different-key requests competing for one venue slot.
    await tx("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
      input.idempotencyKey,
    ]);
    const venue = await tx<{ venue_id: string }>(
      "SELECT venue_id FROM venues WHERE venue_id = $1 FOR UPDATE",
      [input.venueId]
    );
    if (!venue.rows[0]) {
      throw new HttpError(404, "venue_not_found", "场地不存在");
    }
    const existing = await tx<BookingRow>(
      `SELECT ${BOOKING_COLUMNS}
         FROM bookings
        WHERE idempotency_key = $1`,
      [input.idempotencyKey]
    );
    if (existing.rows[0]) {
      return { created: false as const, row: existing.rows[0] };
    }
    const overlap = await tx<{ booking_id: number }>(
      `SELECT booking_id
         FROM bookings
        WHERE venue_id = $1 AND status = 'active'
          AND start_utc < $3 AND end_utc > $2
        LIMIT 1`,
      [input.venueId, startUtc, endUtc]
    );
    if (overlap.rowCount) {
      throw new HttpError(409, "booking_overlap", "该时段与已有预约冲突");
    }
      const inserted = await tx<BookingRow>(
        `INSERT INTO bookings
           (tenant_id, venue_id, idempotency_key, title, note, attendee_count,
            status, start_utc, end_utc, duration_min, day_key, version, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $8, $9, $10, 1, $11)
         RETURNING ${BOOKING_COLUMNS}`,
        [
          input.tenantId,
          input.venueId,
          input.idempotencyKey,
          input.title,
          note,
          input.attendeeCount,
          startUtc,
          endUtc,
          input.durationMin,
          dayKey,
          input.actorId,
        ]
      );
      const row = inserted.rows[0];
      await tx(
        `INSERT INTO booking_events
           (kind, tenant_id, booking_id, idempotency_key, actor_id)
         VALUES ('booking_created', $1, $2, $3, $4)`,
        [input.tenantId, row.booking_id, input.idempotencyKey, input.actorId]
      );
      return { created: true as const, row };
    });

  if (outcome.created) {
    const booking = serializeBooking(outcome.row);
    await smsClient.sendBookingCreated({
      to: input.actorId,
      tenantId: input.tenantId,
      bookingId: booking.booking_id,
      title: booking.title,
    });
    return { booking, replayed: false };
  }
  return { booking: serializeBooking(outcome.row), replayed: true };
}

export async function updateBooking(input: UpdateBookingInput): Promise<BookingItem> {
  const current = await query<BookingRow>(
    `SELECT ${BOOKING_COLUMNS}
       FROM bookings
      WHERE tenant_id = $1 AND booking_id = $2`,
    [input.tenantId, input.bookingId]
  );
  if (!current.rows[0]) {
    throw new HttpError(404, "booking_not_found", "预约不存在");
  }
  requireTenantAdminOrOwner(input.user, current.rows[0].created_by);

  const title = input.title === undefined ? current.rows[0].title : input.title.trim();
  if (!title || title.length > 120) {
    throw new HttpError(422, "invalid_title", "title 必填且不超过 120 字符");
  }
  const note = input.note === undefined ? current.rows[0].note : input.note;
  if (note.length > 500) {
    throw new HttpError(422, "invalid_note", "note 不超过 500 字符");
  }

  const updated = await query<BookingRow>(
    `UPDATE bookings
        SET title = $3, note = $4, version = version + 1, updated_at = now()
      WHERE tenant_id = $1 AND booking_id = $2
      RETURNING ${BOOKING_COLUMNS}`,
    [input.tenantId, input.bookingId, title, note]
  );
  await query(
    `INSERT INTO booking_events
       (kind, tenant_id, booking_id, idempotency_key, actor_id)
     VALUES ('booking_updated', $1, $2, $3, $4)`,
    [input.tenantId, input.bookingId, current.rows[0].idempotency_key, input.user.user_id]
  );
  return serializeBooking(updated.rows[0]);
}

export async function cancelBooking(input: CancelBookingInput): Promise<BookingItem> {
  const current = await query<BookingRow>(
    `SELECT ${BOOKING_COLUMNS}
       FROM bookings
      WHERE tenant_id = $1 AND booking_id = $2`,
    [input.tenantId, input.bookingId]
  );
  if (!current.rows[0]) {
    throw new HttpError(404, "booking_not_found", "预约不存在");
  }
  requireTenantAdminOrOwner(input.user, current.rows[0].created_by);
  if (current.rows[0].status === "cancelled") {
    throw new HttpError(409, "booking_already_cancelled", "预约已取消");
  }

  const updated = await query<BookingRow>(
    `UPDATE bookings
        SET status = 'cancelled', version = version + 1, updated_at = now()
      WHERE tenant_id = $1 AND booking_id = $2
      RETURNING ${BOOKING_COLUMNS}`,
    [input.tenantId, input.bookingId]
  );
  await query(
    `INSERT INTO booking_events
       (kind, tenant_id, booking_id, idempotency_key, actor_id)
     VALUES ('booking_cancelled', $1, $2, $3, $4)`,
    [input.tenantId, input.bookingId, current.rows[0].idempotency_key, input.user.user_id]
  );
  return serializeBooking(updated.rows[0]);
}
