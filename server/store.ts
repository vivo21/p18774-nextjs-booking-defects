/**
 * 内存数据层。生产环境里这一层是 PostgreSQL 连接池；题包为了单机可复现，
 * 用确定性种子数据模拟同一张 bookings 表（见 data/seed_*.json，来源见 SOURCES.md）。
 * reload() 是 verifier 的重置夹具：清表、清缓存、重置发号器。
 */
import seedBookings from "../data/seed_bookings.json";
import seedTenants from "../data/seed_tenants.json";
import seedVenues from "../data/seed_venues.json";

export interface TenantRow {
  tenant_id: string;
  name: string;
  tz: string;
  legacy_offset_hours: number;
}

export interface VenueRow {
  venue_id: string;
  name: string;
  capacity: number;
  shared: boolean;
}

export interface BookingRow {
  booking_id: number;
  venue_id: string;
  tenant_id: string;
  start_utc: number;
  duration_min: number;
  title: string;
  attendee_count: number;
  status: "active" | "cancelled";
  client_request_id: string | null;
  version: number;
  created_at: number;
}

export interface EventRow {
  event_id: number;
  kind: "booking_created" | "booking_cancelled";
  booking_id: number;
  tenant_id: string;
  client_request_id: string | null;
  at: number;
}

class Store {
  tenants = new Map<string, TenantRow>();
  venues = new Map<string, VenueRow>();
  bookings = new Map<number, BookingRow>();
  events: EventRow[] = [];
  private listCache = new Map<string, unknown>();
  private idempotency = new Map<string, number>();
  private nextId = 90100;
  private nextEventId = 1;

  reload(): void {
    this.tenants = new Map(seedTenants.map((t) => [t.tenant_id, { ...t }]));
    this.venues = new Map(seedVenues.map((v) => [v.venue_id, { ...v }]));
    this.bookings = new Map(
      (seedBookings as BookingRow[]).map((b) => [b.booking_id, { ...b }])
    );
    this.events = [];
    this.listCache = new Map();
    this.idempotency = new Map();
    this.nextId = 90100;
    this.nextEventId = 1;
  }

  getTenant(tenantId: string): TenantRow | undefined {
    return this.tenants.get(tenantId);
  }

  getVenue(venueId: string): VenueRow | undefined {
    return this.venues.get(venueId);
  }

  getBooking(bookingId: number): BookingRow | undefined {
    return this.bookings.get(bookingId);
  }

  /** 模拟一次异步查询：路由层会 await 它，缺陷 D1 的竞态窗口就在这个 await 上。 */
  async activeBookingsForVenue(venueId: string): Promise<BookingRow[]> {
    await Promise.resolve();
    return [...this.bookings.values()].filter(
      (b) => b.venue_id === venueId && b.status === "active"
    );
  }

  insertBooking(row: BookingRow): void {
    this.bookings.set(row.booking_id, row);
  }

  updateBooking(bookingId: number, patch: Partial<BookingRow>): void {
    const cur = this.bookings.get(bookingId);
    if (!cur) return;
    this.bookings.set(bookingId, { ...cur, ...patch });
  }

  recordEvent(kind: EventRow["kind"], row: BookingRow): void {
    this.events.push({
      event_id: this.nextEventId++,
      kind,
      booking_id: row.booking_id,
      tenant_id: row.tenant_id,
      client_request_id: row.client_request_id,
      at: Date.now(),
    });
  }

  countCreatedEvents(clientRequestId: string): number {
    return this.events.filter(
      (e) => e.kind === "booking_created" && e.client_request_id === clientRequestId
    ).length;
  }

  bookingCount(): number {
    return this.bookings.size;
  }

  nextBookingId(): number {
    return this.nextId++;
  }

  // 列表缓存：key 必须是 tenant|venue|date 三段（修复缺陷 D3 的泄漏路径）。
  // 写入路径（创建/取消）必须调用 invalidateVenue（修复缺陷 D3 的过期路径）。
  getCachedList(key: string): unknown[] | undefined {
    return this.listCache.get(key) as unknown[] | undefined;
  }

  setCachedList(key: string, items: unknown[]): void {
    this.listCache.set(key, items);
  }

  invalidateVenue(venueId: string): void {
    for (const key of this.listCache.keys()) {
      if (key.split("|")[1] === venueId) this.listCache.delete(key);
    }
  }

  // 幂等索引：tenant|client_request_id → booking_id（修复缺陷 D1）。
  findIdempotent(tenantId: string, clientRequestId: string): number | undefined {
    return this.idempotency.get(`${tenantId}|${clientRequestId}`);
  }

  rememberIdempotent(
    tenantId: string,
    clientRequestId: string,
    bookingId: number
  ): void {
    this.idempotency.set(`${tenantId}|${clientRequestId}`, bookingId);
  }
}

export const store = new Store();
store.reload();
