import { store } from "../../../../server/store";
import { toListItem } from "../../venues/[venueId]/bookings/route";

interface Ctx {
  params: Promise<{ bookingId: string }>;
}

export async function GET(_req: Request, ctx: Ctx) {
  const { bookingId } = await ctx.params;
  const row = store.getBooking(Number(bookingId));
  if (!row)
    return Response.json(
      { error: { code: "booking_not_found", message: "预约不存在" } },
      { status: 404 }
    );
  const tenant = store.getTenant(row.tenant_id)!;
  return Response.json({ booking: toListItem(tenant, row) });
}
