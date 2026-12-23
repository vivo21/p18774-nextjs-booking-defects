import { store, type BookingRow, type TenantRow } from "../../../../../server/store";
import { epochToLocalAlt, localToEpochAlt } from "../../../../../server/tzAlt";
import { fmtMinutes } from "../../../../../server/tzLegacy";

/**
 * 参考解之二（alt）：与 solution-ref 不同的实现路线——
 * D1 靠数据层唯一索引在插入点强制去重（抛错→重放），不做整段串行；
 * D2 用“偏移探测”换算时区；
 * D3 缓存用版本号失效，写入只 bump，不清理条目。
 */

interface Ctx {
  params: Promise<{ venueId: string }>;
}

export interface ListItem {
  booking_id: number;
  venue_id: string;
  date_local: string;
  start_local: string;
  end_local: string;
  minutes: number;
  duration_min: number;
  title: string;
  attendee_count: number;
  status: string;
  version: number;
  created_at: number;
  client_request_id: string | null;
}

export function toListItem(tenant: TenantRow, row: BookingRow): ListItem {
  const local = epochToLocalAlt(tenant.tz, row.start_utc);
  const endMinutes = local.minutes + row.duration_min;
  return {
    booking_id: row.booking_id,
    venue_id: row.venue_id,
    date_local: local.date,
    start_local: fmtMinutes(local.minutes),
    end_local: fmtMinutes(endMinutes),
    minutes: local.minutes,
    duration_min: row.duration_min,
    title: row.title,
    attendee_count: row.attendee_count,
    status: row.status,
    version: row.version,
    created_at: row.created_at,
    client_request_id: row.client_request_id,
  };
}

function err(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

function replay(tenant: TenantRow, bookingId: number) {
  const orig = store.getBooking(bookingId)!;
  return Response.json(
    { booking: toListItem(tenant, orig), replayed: true },
    { status: 200 }
  );
}

function parseTenant(req: Request) {
  const tenantId = req.headers.get("x-tenant-id") ?? "";
  return store.getTenant(tenantId);
}

export async function GET(req: Request, ctx: Ctx) {
  const { venueId } = await ctx.params;
  const tenant = parseTenant(req);
  if (!tenant) return err(403, "unknown_tenant", "X-Tenant-Id 缺失或未登记");
  if (!store.getVenue(venueId)) return err(404, "venue_not_found", "场地不存在");
  const url = new URL(req.url);
  const date = url.searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    return err(422, "invalid_date", "date 必须是 YYYY-MM-DD");

  const generation = store.venueVersionOf(venueId);
  const cacheKey = `${tenant.tenant_id}|${venueId}|${date}`;
  const cached = store.getCachedList(cacheKey, generation) as ListItem[] | undefined;
  if (cached) {
    return Response.json({
      bookings: cached,
      date,
      ordering: "start_asc,booking_id_asc",
    });
  }

  const rows = await store.activeBookingsForVenue(venueId);
  const items = rows
    .filter((r) => r.tenant_id === tenant.tenant_id)
    .map((r) => toListItem(tenant, r))
    .filter((it) => it.date_local === date)
    .sort((a, b) => a.minutes - b.minutes || a.booking_id - b.booking_id);
  store.setCachedList(cacheKey, generation, items);
  return Response.json({
    bookings: items,
    date,
    ordering: "start_asc,booking_id_asc",
  });
}

interface CreateBody {
  date?: string;
  start?: string;
  duration_min?: number;
  title?: string;
  attendee_count?: number;
  client_request_id?: string;
}

export async function POST(req: Request, ctx: Ctx) {
  const { venueId } = await ctx.params;
  const tenant = parseTenant(req);
  if (!tenant) return err(403, "unknown_tenant", "X-Tenant-Id 缺失或未登记");
  const venue = store.getVenue(venueId);
  if (!venue) return err(404, "venue_not_found", "场地不存在");

  let body: CreateBody;
  try {
    body = (await req.json()) as CreateBody;
  } catch {
    return err(422, "invalid_body", "请求体必须是 JSON");
  }

  const date = body.date ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date))
    return err(422, "invalid_date", "date 必须是 YYYY-MM-DD");
  const start = body.start ?? "";
  if (!/^\d{2}:\d{2}$/.test(start))
    return err(422, "invalid_start", "start 必须是 HH:MM");
  const startMin = Number(start.slice(0, 2)) * 60 + Number(start.slice(3));
  if (Number(start.slice(0, 2)) > 23)
    return err(422, "invalid_start", "start 必须是 HH:MM");
  const dur = body.duration_min;
  if (
    typeof dur !== "number" ||
    !Number.isInteger(dur) ||
    dur < 15 ||
    dur > 480 ||
    dur % 15 !== 0
  )
    return err(422, "invalid_duration", "duration_min 必须是 15 的倍数，范围 15..480");
  const title = (body.title ?? "").trim();
  if (!title || title.length > 120)
    return err(422, "invalid_title", "title 必填且不超过 120 字符");
  const attendees = body.attendee_count;
  if (typeof attendees !== "number" || !Number.isInteger(attendees) || attendees < 1)
    return err(422, "invalid_attendee_count", "attendee_count 必须是正整数");
  if (attendees > venue.capacity)
    return err(422, "attendee_over_capacity", `超过场地容量 ${venue.capacity}`);
  const key = body.client_request_id;
  if (!key || typeof key !== "string" || key.length > 80)
    return err(422, "invalid_client_request_id", "client_request_id 必填（1..80 字符）");

  const preExisting = store.lookupClientKey(tenant.tenant_id, key);
  if (preExisting !== undefined) return replay(tenant, preExisting);

  const startUtc = localToEpochAlt(tenant.tz, date, startMin);
  if (startUtc === null)
    return err(422, "local_time_unavailable", "该本地时间在该租户时区不存在（夏令时拨快）");

  const rows = await store.activeBookingsForVenue(venueId);
  const endUtc = startUtc + dur * 60000;
  for (const r of rows) {
    if (endUtc > r.start_utc && r.start_utc + r.duration_min * 60000 > startUtc) {
      return err(409, "booking_overlap", "该时段与已有预约冲突");
    }
  }

  const bookingId = store.nextBookingId();
  const row: BookingRow = {
    booking_id: bookingId,
    venue_id: venueId,
    tenant_id: tenant.tenant_id,
    start_utc: startUtc,
    duration_min: dur,
    title,
    attendee_count: attendees,
    status: "active",
    client_request_id: key,
    version: 1,
    created_at: Date.now(),
  };
  try {
    store.insertBookingWithUniqueKey(row);
    store.recordEvent("booking_created", row);
  } catch (e) {
    // 并发窗口：另一请求已在唯一索引占位，这里按重放返回。
    const existing = (e as Error & { existing?: number }).existing;
    if (existing === undefined) throw e;
    return replay(tenant, existing);
  }
  store.bumpVenueVersion(venueId); // D3：写入即 bump 版本，旧缓存自然失效

  return Response.json(
    { booking: toListItem(tenant, row), replayed: false },
    { status: 201 }
  );
}
