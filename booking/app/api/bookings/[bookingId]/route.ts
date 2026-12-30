import { resolveUser, requireTenant } from "../../../../lib/auth";
import { updateBooking } from "../../../../lib/bookings";
import {
  getBookingDetail,
  invalidateBookingDetail,
} from "../../../../lib/cache";
import { errorResponse, HttpError } from "../../../../lib/types";

interface Ctx {
  params: Promise<{ bookingId: string }>;
}

function parseBookingId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(404, "booking_not_found", "预约不存在");
  }
  return id;
}

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { bookingId } = await ctx.params;
    const user = await resolveUser(req);
    const tenantId = requireTenant(user, req.headers.get("x-tenant-id"));
    const booking = await getBookingDetail(tenantId, parseBookingId(bookingId));
    if (!booking) {
      return Response.json(
        { error: { code: "booking_not_found", message: "预约不存在" } },
        { status: 404 }
      );
    }
    return Response.json({ booking });
  } catch (error) {
    return errorResponse(error);
  }
}

interface PatchBody {
  title?: unknown;
  note?: unknown;
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { bookingId } = await ctx.params;
    const id = parseBookingId(bookingId);
    const user = await resolveUser(req);
    const tenantId = requireTenant(user, req.headers.get("x-tenant-id"));
    let body: PatchBody;
    try {
      body = (await req.json()) as PatchBody;
    } catch {
      return Response.json(
        { error: { code: "invalid_body", message: "请求体必须是 JSON" } },
        { status: 422 }
      );
    }
    const patch: { title?: string; note?: string } = {};
    if (body.title !== undefined) {
      if (typeof body.title !== "string") {
        return Response.json(
          { error: { code: "invalid_title", message: "title 必填且不超过 120 字符" } },
          { status: 422 }
        );
      }
      patch.title = body.title;
    }
    if (body.note !== undefined) {
      if (typeof body.note !== "string") {
        return Response.json(
          { error: { code: "invalid_note", message: "note 不超过 500 字符" } },
          { status: 422 }
        );
      }
      patch.note = body.note;
    }
    const booking = await updateBooking({ tenantId, bookingId: id, user, ...patch });
    invalidateBookingDetail(tenantId, id);
    return Response.json({ booking });
  } catch (error) {
    return errorResponse(error);
  }
}
