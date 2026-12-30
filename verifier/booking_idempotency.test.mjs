import { beforeEach, describe, expect, it } from "vitest";
import { POST as createPOST } from "../booking/app/api/venues/[venueId]/bookings/route";
import { query } from "../booking/lib/db";
import { cancelBooking } from "../booking/lib/bookings";
import {
  bookingCtx,
  bookingPayload,
  jsonOf,
  makeRequest,
  resetState,
  userOf,
  venueCtx,
} from "../scripts/test-support.mjs";

const venue = venueCtx;
const user = userOf("t_acme", "admin");

async function create(venueId, body) {
  return createPOST(
    makeRequest(`/api/venues/${venueId}/bookings`, {
      method: "POST",
      tenantId: "t_acme",
      userId: "u_acme_admin",
      body,
    }),
    venue(venueId)
  );
}

async function countRows(key) {
  const result = await query(
    "SELECT COUNT(*)::int AS n FROM bookings WHERE idempotency_key = $1",
    [key]
  );
  return result.rows[0].n;
}

async function countCreatedEvents(key) {
  const result = await query(
    "SELECT COUNT(*)::int AS n FROM booking_events WHERE idempotency_key = $1 AND kind = 'booking_created'",
    [key]
  );
  return result.rows[0].n;
}

beforeEach(resetState);

describe("缺陷 D1：同键幂等与同时段互斥", () => {
  it("i1 同 key 串行重放 10 次：首次 201，其余 200 replayed=true，同一 booking_id，只落 1 行", async () => {
    const payload = bookingPayload({
      date: "2027-06-15",
      start: "09:00",
      idempotency_key: "i1-serial",
    });
    const responses = [];
    for (let i = 0; i < 10; i += 1) {
      responses.push(await create("v_harbor", payload));
    }
    const bodies = await Promise.all(responses.map(jsonOf));
    expect(responses[0].status).toBe(201);
    expect(responses.slice(1).every((response) => response.status === 200)).toBe(true);
    expect(bodies.slice(1).every((body) => body.replayed === true)).toBe(true);
    expect(new Set(bodies.map((body) => body.booking.booking_id)).size).toBe(1);
    expect(await countRows("i1-serial")).toBe(1);
    expect(await countCreatedEvents("i1-serial")).toBe(1);
  });

  it("i2 同 key 并发 10 次：只落 1 行、只写 1 条创建事件，所有响应同一 booking_id", async () => {
    const payload = bookingPayload({
      date: "2027-06-16",
      start: "10:00",
      idempotency_key: "i2-concurrent",
    });
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => create("v_loft", payload))
    );
    const bodies = await Promise.all(responses.map(jsonOf));
    expect(responses.every((response) => response.status === 200 || response.status === 201)).toBe(true);
    expect(new Set(bodies.map((body) => body.booking.booking_id)).size).toBe(1);
    expect(await countRows("i2-concurrent")).toBe(1);
    expect(await countCreatedEvents("i2-concurrent")).toBe(1);
  });

  it("i3 同 key 换内容重发仍按重放处理：返回首次预约，不新建也不报冲突", async () => {
    const first = await create(
      "v_loft",
      bookingPayload({
        date: "2027-06-17",
        start: "09:00",
        title: "first body",
        idempotency_key: "i3-content",
      })
    );
    const firstBody = await jsonOf(first);
    const second = await create(
      "v_loft",
      bookingPayload({
        date: "2027-06-17",
        start: "11:00",
        title: "changed body",
        idempotency_key: "i3-content",
      })
    );
    const secondBody = await jsonOf(second);
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(secondBody.replayed).toBe(true);
    expect(secondBody.booking.booking_id).toBe(firstBody.booking.booking_id);
    expect(secondBody.booking.title).toBe("first body");
    expect(await countRows("i3-content")).toBe(1);
  });

  it("i4 不同 idempotency_key 各自创建（不得误伤）", async () => {
    const a = await create(
      "v_harbor",
      bookingPayload({
        date: "2027-06-18",
        start: "09:00",
        idempotency_key: "i4-a",
      })
    );
    const b = await create(
      "v_harbor",
      bookingPayload({
        date: "2027-06-18",
        start: "11:00",
        idempotency_key: "i4-b",
      })
    );
    const [bodyA, bodyB] = await Promise.all([jsonOf(a), jsonOf(b)]);
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(bodyA.booking.booking_id).not.toBe(bodyB.booking.booking_id);
    expect(await countRows("i4-a")).toBe(1);
    expect(await countRows("i4-b")).toBe(1);
  });

  it("i5 不同 key 并发抢同一时段：只有 1 个 201，另 1 个 409 booking_overlap，只落 1 行", async () => {
    const base = {
      date: "2027-06-19",
      start: "09:30",
      title: "race for slot",
    };
    const [a, b] = await Promise.all([
      create("v_atelier", bookingPayload({ ...base, idempotency_key: "i5-a" })),
      create("v_atelier", bookingPayload({ ...base, idempotency_key: "i5-b" })),
    ]);
    const statuses = [a.status, b.status].sort((x, y) => x - y);
    expect(statuses).toEqual([201, 409]);
    const bodies = await Promise.all([jsonOf(a), jsonOf(b)]);
    const rejected = bodies.find((body) => body.error);
    const created = bodies.find((body) => body.booking);
    expect(rejected?.error?.code).toBe("booking_overlap");
    const createdKey = created?.booking?.idempotency_key;
    expect(["i5-a", "i5-b"]).toContain(createdKey);
    const otherKey = createdKey === "i5-a" ? "i5-b" : "i5-a";
    expect(await countRows(createdKey)).toBe(1);
    expect(await countRows(otherKey)).toBe(0);
  });

  it("i6 不同 key 串行抢同一时段：第 2 个 409 booking_overlap", async () => {
    const first = await create(
      "v_atelier",
      bookingPayload({
        date: "2027-06-20",
        start: "09:00",
        idempotency_key: "i6-a",
      })
    );
    const second = await create(
      "v_atelier",
      bookingPayload({
        date: "2027-06-20",
        start: "09:00",
        idempotency_key: "i6-b",
      })
    );
    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect((await jsonOf(second)).error.code).toBe("booking_overlap");
    expect(await countRows("i6-a")).toBe(1);
    expect(await countRows("i6-b")).toBe(0);
  });

  it("i7 取消后同 key 重试仍返回原预约（原 id、status=cancelled、replayed=true）且不新增行", async () => {
    const payload = bookingPayload({
      date: "2027-06-21",
      start: "09:00",
      idempotency_key: "i7-cancel",
    });
    const created = await create("v_harbor", payload);
    const createdBody = await jsonOf(created);
    const cancelled = await cancelBooking({
      tenantId: "t_acme",
      bookingId: createdBody.booking.booking_id,
      user,
    });
    expect(cancelled.status).toBe("cancelled");

    const replayed = await create("v_harbor", payload);
    const replayedBody = await jsonOf(replayed);
    expect(replayed.status).toBe(200);
    expect(replayedBody.replayed).toBe(true);
    expect(replayedBody.booking.booking_id).toBe(createdBody.booking.booking_id);
    expect(replayedBody.booking.status).toBe("cancelled");
    expect(await countRows("i7-cancel")).toBe(1);
  });

  it("i8 同 key 并发与串行换场地都只返回首次预约（key 是全局幂等键，不按场地分裂）", async () => {
    const shared = {
      date: "2027-06-22",
      start: "09:00",
      idempotency_key: "i8-venue",
    };
    const [a, b] = await Promise.all([
      create("v_harbor", bookingPayload(shared)),
      create("v_loft", bookingPayload(shared)),
    ]);
    const [bodyA, bodyB] = await Promise.all([jsonOf(a), jsonOf(b)]);
    expect([a.status, b.status].sort((x, y) => x - y)).toEqual([200, 201]);
    expect(bodyA.booking.booking_id).toBe(bodyB.booking.booking_id);
    expect(bodyA.booking.venue_id).toBe(bodyB.booking.venue_id);
    expect([bodyA.replayed, bodyB.replayed].sort()).toEqual([false, true]);
    expect(await countRows("i8-venue")).toBe(1);

    const third = await create(
      "v_atelier",
      bookingPayload({ ...shared, date: "2027-06-23" })
    );
    const thirdBody = await jsonOf(third);
    expect(third.status).toBe(200);
    expect(thirdBody.replayed).toBe(true);
    expect(thirdBody.booking.booking_id).toBe(bodyA.booking.booking_id);
    expect(thirdBody.booking.venue_id).toBe(bodyA.booking.venue_id);
    expect(await countRows("i8-venue")).toBe(1);
  });
});
