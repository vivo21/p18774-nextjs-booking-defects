import { store } from "../../../../../server/store";
import { toListItem } from "../../../venues/[venueId]/bookings/route";

interface Ctx {
  params: Promise<{ bookingId: string }>;
}

export async function POST(_req: Request, ctx: Ctx) {
  const { bookingId } = await ctx.params;
  const row = store.getBooking(Number(bookingId));
  if (!row)
    return Response.json(
      { error: { code: "booking_not_found", message: "预约不存在" } },
      { status: 404 }
    );
  if (row.status === "cancelled")
    return Response.json(
      { error: { code: "booking_already_cancelled", message: "预约已取消" } },
      { status: 409 }
    );
  store.updateBooking(row.booking_id, {
    status: "cancelled",
    version: row.version + 1,
  });
  const updated = store.getBooking(row.booking_id)!;
  store.recordEvent("booking_cancelled", updated);
  store.bumpVenueVersion(updated.venue_id); // D3：写入即 bump 版本
  const tenant = store.getTenant(updated.tenant_id)!;
  return Response.json({ booking: toListItem(tenant, updated) });
}
