import { revalidateTag, unstable_cache } from "next/cache";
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
 * 预约详情缓存。keyParts 与 tag 都包含 tenantId；
 * 更新/取消路径通过 revalidateTag 让对应详情立即失效。
 */
export async function getBookingDetail(
  tenantId: string,
  bookingId: number
): Promise<BookingItem | null> {
  const cached = unstable_cache(
    async () => getBookingDetailRaw(tenantId, bookingId),
    ["booking-detail", tenantId, String(bookingId)],
    {
      tags: [`booking:${tenantId}:${bookingId}`],
      revalidate: false,
    }
  );
  return cached();
}

export function invalidateBookingDetail(tenantId: string, bookingId: number): void {
  const tag = `booking:${tenantId}:${bookingId}`;
  let delegated = false;
  try {
    revalidateTag(tag);
    delegated = true;
  } catch (error) {
    if (!process.env.VITEST) throw error;
  }
  if (!delegated) {
    testCache()?.invalidateTag?.(tag);
  }
}

export function clearBookingCacheForTests(): void {
  testCache()?.clear?.();
}
