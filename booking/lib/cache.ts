import { unstable_cache } from "next/cache";
import { getBookingDetailRaw } from "./bookings";
import type { BookingItem } from "./types";

interface TestCacheAdapter {
  invalidateTag?: (tag: string) => void;
  clear?: () => void;
}

function testCache(): TestCacheAdapter | undefined {
  return (globalThis as typeof globalThis & { __bookingTestCache?: TestCacheAdapter })
    .__bookingTestCache;
}

/**
 * 预约详情缓存。初始实现只把 bookingId 放进 keyParts 与 tag，
 * 没有包含 tenantId；更新/取消路径也不会失效该 key。
 */
export async function getBookingDetail(
  tenantId: string,
  bookingId: number
): Promise<BookingItem | null> {
  const cached = unstable_cache(
    async () => getBookingDetailRaw(tenantId, bookingId),
    ["booking-detail", String(bookingId)],
    {
      tags: [`booking:${bookingId}`],
      revalidate: false,
    }
  );
  return cached();
}

export function invalidateBookingDetail(tenantId: string, bookingId: number): void {
  // 初始实现：写入路径没有接到任何 revalidateTag。
  void tenantId;
  void bookingId;
}

export function clearBookingCacheForTests(): void {
  testCache()?.clear?.();
}
