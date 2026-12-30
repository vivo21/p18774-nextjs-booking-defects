import { resolveUser, requireTenant } from "../../../../../lib/auth";
import { getAvailability, getVenueById } from "../../../../../lib/bookings";
import { isValidDay } from "../../../../../lib/slots";
import { errorResponse } from "../../../../../lib/types";

interface Ctx {
  params: Promise<{ venueId: string }>;
}

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { venueId } = await ctx.params;
    const user = await resolveUser(req);
    requireTenant(user, req.headers.get("x-tenant-id"));
    if (!(await getVenueById(venueId))) {
      return Response.json(
        { error: { code: "venue_not_found", message: "场地不存在" } },
        { status: 404 }
      );
    }
    const url = new URL(req.url);
    const date = url.searchParams.get("date") || "";
    if (!isValidDay(date)) {
      return Response.json(
        { error: { code: "invalid_date", message: "date 必须是严格 YYYY-MM-DD" } },
        { status: 422 }
      );
    }
    const slots = await getAvailability(venueId, date);
    return Response.json({ venue_id: venueId, date, slots });
  } catch (error) {
    return errorResponse(error);
  }
}
