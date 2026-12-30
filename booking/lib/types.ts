export type Role = "admin" | "ops" | "member";

export interface TenantRow {
  tenant_id: string;
  name: string;
  tz: string;
}

export interface VenueRow {
  venue_id: string;
  name: string;
  capacity: number;
  shared: boolean;
}

export interface AuthUser {
  user_id: string;
  tenant_id: string;
  role: Role;
  display_name: string;
}

export interface BookingRow {
  booking_id: number;
  tenant_id: string;
  venue_id: string;
  idempotency_key: string;
  title: string;
  note: string;
  attendee_count: number;
  status: "active" | "cancelled";
  start_utc: Date | string;
  end_utc: Date | string;
  duration_min: number;
  day_key: string;
  version: number;
  created_by: string;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface BookingItem {
  booking_id: number;
  tenant_id: string;
  venue_id: string;
  idempotency_key: string;
  title: string;
  note: string;
  attendee_count: number;
  status: "active" | "cancelled";
  start_utc: string;
  end_utc: string;
  start_local: string;
  end_local: string;
  day_key: string;
  duration_min: number;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CreateBookingInput {
  tenantId: string;
  venueId: string;
  date: string;
  start: string;
  durationMin: number;
  title: string;
  note?: string;
  attendeeCount: number;
  idempotencyKey: string;
  actorId: string;
}

export interface UpdateBookingInput {
  tenantId: string;
  bookingId: number;
  user: AuthUser;
  title?: string;
  note?: string;
}

export interface CancelBookingInput {
  tenantId: string;
  bookingId: number;
  user: AuthUser;
}

export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

export interface PgErrorLike {
  code?: string;
  constraint?: string;
}

export function isPgErrorLike(error: unknown): error is PgErrorLike {
  return typeof error === "object" && error !== null && "code" in error;
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return Response.json(
      { error: { code: error.code, message: error.message } },
      { status: error.status }
    );
  }
  console.error("booking request failed", error);
  return Response.json(
    { error: { code: "internal_error", message: "服务内部错误" } },
    { status: 500 }
  );
}
