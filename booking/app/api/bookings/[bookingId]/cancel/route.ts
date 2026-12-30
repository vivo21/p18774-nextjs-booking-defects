import { resolveUser, requireTenant } from "../../../../../lib/auth";
import { cancelBooking } from "../../../../../lib/bookings";
import { invalidateBookingDetail } from "../../../../../lib/cache";
import { errorResponse, HttpError } from "../../../../../lib/types";

interface Ctx {
  params: Promise<{ bookingId: string }>;
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { bookingId } = await ctx.params;
    const id = Number(bookingId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(404, "booking_not_found", "预约不存在");
    }
    const user = await resolveUser(req);
    const tenantId = requireTenant(user, req.headers.get("x-tenant-id"));
    const booking = await cancelBooking({ tenantId, bookingId: id, user });
    invalidateBookingDetail(tenantId, id);
    return Response.json({ booking });
  } catch (error) {
    return errorResponse(error);
  }
}
