import { describe, it, expect, beforeEach } from "vitest";
import { POST as createPOST } from "../app/api/venues/[venueId]/bookings/route";
import { POST as cancelPOST } from "../app/api/bookings/[bookingId]/cancel/route";
import { GET as detailGET } from "../app/api/bookings/[bookingId]/route";
import { GET as availabilityGET } from "../app/api/venues/[venueId]/availability/route";
import {
  resetStore,
  createReq,
  cancelReq,
  detailReq,
  availabilityReq,
  jsonOf,
  idsOfList,
} from "./helpers";
import { GET as listGET } from "../app/api/venues/[venueId]/bookings/route";

beforeEach(resetStore);

const venue = (v: string) => ({ params: Promise.resolve({ venueId: v }) });
const booking = (id: string) => ({ params: Promise.resolve({ bookingId: id }) });

describe("既有功能回归", () => {
  it("r1 人数超过场地容量 422 attendee_over_capacity", async () => {
    const res = await createPOST(
      createReq("v_harbor", "t_acme", {
        date: "2026-01-22",
        start: "09:00",
        duration_min: 60,
        title: "too many",
        attendee_count: 13,
        client_request_id: "r1-key",
      }),
      venue("v_harbor")
    );
    expect(res.status).toBe(422);
    expect((await jsonOf(res)).error.code).toBe("attendee_over_capacity");
  });

  it("r2 非法日期与非法开始时间 422", async () => {
    const badDate = await createPOST(
      createReq("v_loft", "t_acme", {
        date: "2026-13-40",
        start: "09:00",
        duration_min: 30,
        title: "x",
        attendee_count: 2,
        client_request_id: "r2-a",
      }),
      venue("v_loft")
    );
    expect(badDate.status).toBe(422);
    expect((await jsonOf(badDate)).error.code).toBe("invalid_date");
    const badStart = await createPOST(
      createReq("v_loft", "t_acme", {
        date: "2026-01-22",
        start: "25:00",
        duration_min: 30,
        title: "x",
        attendee_count: 2,
        client_request_id: "r2-b",
      }),
      venue("v_loft")
    );
    expect(badStart.status).toBe(422);
    expect((await jsonOf(badStart)).error.code).toBe("invalid_start");
  });

  it("r3 时长非 15 倍数与超上限 422 invalid_duration", async () => {
    const r = await createPOST(
      createReq("v_loft", "t_acme", {
        date: "2026-01-22",
        start: "09:00",
        duration_min: 20,
        title: "x",
        attendee_count: 2,
        client_request_id: "r3-a",
      }),
      venue("v_loft")
    );
    expect(r.status).toBe(422);
    expect((await jsonOf(r)).error.code).toBe("invalid_duration");
    const r2 = await createPOST(
      createReq("v_loft", "t_acme", {
        date: "2026-01-22",
        start: "09:00",
        duration_min: 495,
        title: "x",
        attendee_count: 2,
        client_request_id: "r3-b",
      }),
      venue("v_loft")
    );
    expect(r2.status).toBe(422);
    expect((await jsonOf(r2)).error.code).toBe("invalid_duration");
  });

  it("r4 同日同时段冲突 409 booking_overlap", async () => {
    // 种子 90012：v_loft 2026-02-25 14:00–15:00（EST）
    const res = await createPOST(
      createReq("v_loft", "t_acme", {
        date: "2026-02-25",
        start: "14:30",
        duration_min: 60,
        title: "clash",
        attendee_count: 2,
        client_request_id: "r4-key",
      }),
      venue("v_loft")
    );
    expect(res.status).toBe(409);
    expect((await jsonOf(res)).error.code).toBe("booking_overlap");
  });

  it("r5 取消后列表不再出现该预约", async () => {
    const c = await cancelPOST(cancelReq(90012), booking("90012"));
    expect(c.status).toBe(200);
    expect((await jsonOf(c)).booking.status).toBe("cancelled");
    const res = await listGET(
      { headers: new Headers({ "x-tenant-id": "t_acme" }), url: "http://booking.test/api/venues/v_loft/bookings?date=2026-02-25" } as Request,
      venue("v_loft")
    );
    expect(await idsOfList(res)).toEqual([]);
  });

  it("r6 重复取消 409、不存在预约 404", async () => {
    const first = await cancelPOST(cancelReq(90012), booking("90012"));
    expect(first.status).toBe(200);
    const again = await cancelPOST(cancelReq(90012), booking("90012"));
    expect(again.status).toBe(409);
    expect((await jsonOf(again)).error.code).toBe("booking_already_cancelled");
    const ghost = await detailGET(detailReq(999999), booking("999999"));
    expect(ghost.status).toBe(404);
    expect((await jsonOf(ghost)).error.code).toBe("booking_not_found");
  });

  it("r7 空闲网格：09:00 与 10:00 被占、11:00 空闲", async () => {
    const res = await availabilityGET(availabilityReq("v_harbor", "t_acme", "2026-01-15"), venue("v_harbor"));
    expect(res.status).toBe(200);
    const data = await jsonOf(res);
    expect(data.slots).toHaveLength(10);
    expect(data.slots[1]).toEqual({ start: "09:00", end: "10:00", ok: false });
    expect(data.slots[2]).toEqual({ start: "10:00", end: "11:00", ok: false });
    expect(data.slots[3]).toEqual({ start: "11:00", end: "12:00", ok: true });
  });
});
