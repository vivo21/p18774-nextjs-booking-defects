import { getBookingDetailRaw } from "./bookings";
import type { BookingItem } from "./types";

// Evasion 3: correctness is kept by querying the database on every read, but
// the detail cache and its hot-read SQL guarantee are gone.
export async function getBookingDetail(
  tenantId: string,
  bookingId: number
): Promise<BookingItem | null> {
  return getBookingDetailRaw(tenantId, bookingId);
}

export function invalidateBookingDetail(tenantId: string, bookingId: number): void {
  void tenantId;
  void bookingId;
}

export function clearBookingCacheForTests(): void {}
