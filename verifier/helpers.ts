/**
 * verifier 公共夹具。
 * verifier 只依赖三样东西：路由函数签名、store.reload() 重置、HTTP 语义（状态码/JSON）。
 * 任何正确实现只要保持这些外部契约，就能通过全部用例（AC4 的另一半）。
 */
import { store } from "../server/store";

const BASE = "http://booking.test";

export function resetStore(): void {
  store.reload();
}

export function listReq(venueId: string, tenantId: string, date: string) {
  return new Request(`${BASE}/api/venues/${venueId}/bookings?date=${date}`, {
    headers: { "x-tenant-id": tenantId },
  });
}

export function createReq(
  venueId: string,
  tenantId: string,
  body: Record<string, unknown>
) {
  return new Request(`${BASE}/api/venues/${venueId}/bookings`, {
    method: "POST",
    headers: { "x-tenant-id": tenantId, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function detailReq(bookingId: number) {
  return new Request(`${BASE}/api/bookings/${bookingId}`);
}

export function cancelReq(bookingId: number) {
  return new Request(`${BASE}/api/bookings/${bookingId}/cancel`, {
    method: "POST",
  });
}

export function availabilityReq(venueId: string, tenantId: string, date: string) {
  return new Request(
    `${BASE}/api/venues/${venueId}/availability?date=${date}`,
    { headers: { "x-tenant-id": tenantId } }
  );
}

export function tenantsReq() {
  return new Request(`${BASE}/api/tenants`);
}

export async function jsonOf(res: Response): Promise<any> {
  return res.json();
}

export async function idsOfList(res: Response): Promise<number[]> {
  const data = await jsonOf(res);
  return (data.bookings ?? []).map((b: { booking_id: number }) => b.booking_id);
}
