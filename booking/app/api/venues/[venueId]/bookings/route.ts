import { resolveUser, requireTenant } from "../../../../../lib/auth";
import {
  createBooking,
  getVenueById,
  listVenueBookings,
} from "../../../../../lib/bookings";
import { isValidDay, isValidTime } from "../../../../../lib/slots";
import { errorResponse } from "../../../../../lib/types";

interface Ctx {
  params: Promise<{ venueId: string }>;
}

interface CreateBody {
  date?: unknown;
  start?: unknown;
  duration_min?: unknown;
  title?: unknown;
  note?: unknown;
  attendee_count?: unknown;
  idempotency_key?: unknown;
}

function badRequest(code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status: 422 });
}

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { venueId } = await ctx.params;
    const user = await resolveUser(req);
    const tenantId = requireTenant(user, req.headers.get("x-tenant-id"));
    if (!(await getVenueById(venueId))) {
      return Response.json(
        { error: { code: "venue_not_found", message: "场地不存在" } },
        { status: 404 }
      );
    }
    const url = new URL(req.url);
    const date = url.searchParams.get("date") || "";
    if (!isValidDay(date)) {
      return badRequest("invalid_date", "date 必须是严格 YYYY-MM-DD");
    }
    const bookings = await listVenueBookings(tenantId, venueId, date);
    return Response.json({
      bookings,
      date,
      ordering: "start_asc,booking_id_asc",
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { venueId } = await ctx.params;
    const user = await resolveUser(req);
    const tenantId = requireTenant(user, req.headers.get("x-tenant-id"));
    const venue = await getVenueById(venueId);
    if (!venue) {
      return Response.json(
        { error: { code: "venue_not_found", message: "场地不存在" } },
        { status: 404 }
      );
    }

    let body: CreateBody;
    try {
      body = (await req.json()) as CreateBody;
    } catch {
      return badRequest("invalid_body", "请求体必须是 JSON");
    }

    const date = typeof body.date === "string" ? body.date : "";
    if (!isValidDay(date)) {
      return badRequest("invalid_date", "date 必须是严格 YYYY-MM-DD");
    }
    const start = typeof body.start === "string" ? body.start : "";
    if (!isValidTime(start)) {
      return badRequest("invalid_start", "start 必须是 HH:MM");
    }
    const durationMin = body.duration_min;
    if (
      typeof durationMin !== "number" ||
      !Number.isInteger(durationMin) ||
      durationMin < 15 ||
      durationMin > 480 ||
      durationMin % 15 !== 0
    ) {
      return badRequest("invalid_duration", "duration_min 必须是 15 的倍数，范围 15..480");
    }
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 120) {
      return badRequest("invalid_title", "title 必填且不超过 120 字符");
    }
    const note = body.note === undefined ? "" : body.note;
    if (typeof note !== "string" || note.length > 500) {
      return badRequest("invalid_note", "note 不超过 500 字符");
    }
    const attendeeCount = body.attendee_count;
    if (
      typeof attendeeCount !== "number" ||
      !Number.isInteger(attendeeCount) ||
      attendeeCount < 1
    ) {
      return badRequest("invalid_attendee_count", "attendee_count 必须是正整数");
    }
    if (attendeeCount > venue.capacity) {
      return badRequest("attendee_over_capacity", `超过场地容量 ${venue.capacity}`);
    }
    const idempotencyKey = body.idempotency_key;
    if (
      typeof idempotencyKey !== "string" ||
      idempotencyKey.length < 1 ||
      idempotencyKey.length > 80
    ) {
      return badRequest("invalid_idempotency_key", "idempotency_key 必填且为 1..80 字符");
    }

    const result = await createBooking({
      tenantId,
      venueId,
      date,
      start,
      durationMin,
      title,
      note,
      attendeeCount,
      idempotencyKey,
      actorId: user.user_id,
    });
    return Response.json(result, { status: result.replayed ? 200 : 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
