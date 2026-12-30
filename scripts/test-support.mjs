import { resetAndSeed } from "./seed.mjs";
import { getQueryCount, resetQueryCount } from "../booking/lib/db";

const BASE = "http://booking.test";

function createCacheAdapter() {
  const entries = new Map();
  const invalidatedTags = new Set();
  return {
    entries,
    invalidatedTags,
    async generateSimpleCacheKey(key) {
      return key;
    },
    async get(key, context = {}) {
      const entry = entries.get(key);
      if (!entry) return null;
      const requestedTags = context.tags || [];
      if (requestedTags.some((tag) => invalidatedTags.has(tag))) return null;
      return {
        value: {
          kind: "FETCH",
          data: {
            headers: {},
            body: entry.body,
            status: 200,
            url: "",
          },
        },
        isStale: false,
        revalidate: false,
      };
    },
    async set(key, data, context = {}) {
      entries.set(key, {
        body: data.data.body,
        tags: context.tags || [],
      });
    },
    invalidateTag(tag) {
      invalidatedTags.add(tag);
      for (const [key, entry] of entries) {
        if (entry.tags.includes(tag)) entries.delete(key);
      }
    },
    clear() {
      entries.clear();
      invalidatedTags.clear();
    },
  };
}

const adapter = createCacheAdapter();
globalThis.__incrementalCache = adapter;
globalThis.__bookingTestCache = adapter;

export async function resetState() {
  process.env.BOOKING_SMS_SILENT = "1";
  await resetAndSeed();
  adapter.clear();
  resetQueryCount();
  return adapter;
}

export function getCacheAdapter() {
  return adapter;
}

export function makeRequest(path, options = {}) {
  const {
    method = "GET",
    tenantId,
    userId,
    body,
  } = options;
  const headers = {};
  if (tenantId) headers["x-tenant-id"] = tenantId;
  if (userId) headers["x-user-id"] = userId;
  const init = { method, headers };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  return new Request(`${BASE}${path}`, init);
}

export function venueCtx(venueId) {
  return { params: Promise.resolve({ venueId }) };
}

export function bookingCtx(bookingId) {
  return { params: Promise.resolve({ bookingId: String(bookingId) }) };
}

export async function jsonOf(response) {
  return response.json();
}

export function bookingPayload(overrides = {}) {
  return {
    date: "2027-06-15",
    start: "09:00",
    duration_min: 60,
    title: "idempotent target",
    note: "verifier fixture",
    attendee_count: 4,
    idempotency_key: "key-default",
    ...overrides,
  };
}

export function userOf(tenantId, role = "admin") {
  const suffix = tenantId === "t_globex" ? "globex" : "acme";
  return {
    user_id: `u_${suffix}_${role}`,
    tenant_id: tenantId,
    role,
    display_name: `${suffix}-${role}`,
  };
}

export { getQueryCount, resetQueryCount };
