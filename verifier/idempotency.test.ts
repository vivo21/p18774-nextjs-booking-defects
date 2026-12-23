import { describe, it, expect, beforeEach } from "vitest";
import { POST as createPOST } from "../app/api/venues/[venueId]/bookings/route";
import { store } from "../server/store";
import { resetStore, createReq, jsonOf } from "./helpers";

beforeEach(resetStore);

const venue = (v: string) => ({ params: Promise.resolve({ venueId: v }) });

function payload(key: string) {
  return {
    date: "2026-01-22",
    start: "09:00",
    duration_min: 60,
    title: "idempotent target",
    attendee_count: 4,
    client_request_id: key,
  };
}

describe("缺陷 D1：创建必须按 client_request_id 幂等", () => {
  it("i1 串行重放同一 client_request_id：第二次 200、同一 booking_id、replayed=true", async () => {
    const first = await createPOST(createReq("v_loft", "t_acme", payload("k-replay-1")), venue("v_loft"));
    expect(first.status).toBe(201);
    const a = await jsonOf(first);
    const second = await createPOST(createReq("v_loft", "t_acme", payload("k-replay-1")), venue("v_loft"));
    expect(second.status).toBe(200);
    const b = await jsonOf(second);
    expect(b.replayed).toBe(true);
    expect(b.booking.booking_id).toBe(a.booking.booking_id);
  });

  it("i2 三个并发请求共用 client_request_id：只产生一条预约", async () => {
    const reqs = Promise.all([
      createPOST(createReq("v_loft", "t_acme", payload("k-race-1")), venue("v_loft")),
      createPOST(createReq("v_loft", "t_acme", payload("k-race-1")), venue("v_loft")),
      createPOST(createReq("v_loft", "t_acme", payload("k-race-1")), venue("v_loft")),
    ]);
    const bodies = await Promise.all((await reqs).map(jsonOf));
    const ids = new Set(bodies.map((b) => b.booking?.booking_id));
    expect(ids.size).toBe(1);
    expect(store.bookingCount()).toBe(15 + 1);
  });

  it("i3 同键重试（网络超时后换内容重发也算重放）只产生一条 booking_created 事件", async () => {
    await createPOST(createReq("v_loft", "t_acme", payload("k-events-1")), venue("v_loft"));
    // 客户端超时重试：键相同、内容不同。语义是同一请求的重发，必须命中重放而不是新增。
    await createPOST(
      createReq("v_loft", "t_acme", { ...payload("k-events-1"), start: "11:00" }),
      venue("v_loft")
    );
    expect(store.countCreatedEvents("k-events-1")).toBe(1);
    expect(store.bookingCount()).toBe(15 + 1);
  });

  it("i4 不同 client_request_id 各自创建（不得误伤）", async () => {
    const a = await createPOST(createReq("v_loft", "t_acme", payload("k-distinct-a")), venue("v_loft"));
    const b = await createPOST(createReq("v_loft", "t_acme", { ...payload("k-distinct-b"), start: "11:00" }), venue("v_loft"));
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(store.bookingCount()).toBe(15 + 2);
  });
});
