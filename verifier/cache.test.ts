import { describe, it, expect, beforeEach } from "vitest";
import { GET as listGET, POST as createPOST } from "../app/api/venues/[venueId]/bookings/route";
import { POST as cancelPOST } from "../app/api/bookings/[bookingId]/cancel/route";
import { resetStore, listReq, createReq, cancelReq, idsOfList, jsonOf } from "./helpers";

beforeEach(resetStore);

const venue = (v: string) => ({ params: Promise.resolve({ venueId: v }) });

describe("缺陷 D3：列表缓存必须按租户隔离、写入即失效", () => {
  it("k1 租户 B 不得命中租户 A 的缓存：v_harbor 2026-01-20 只回自己的预约", async () => {
    await listGET(listReq("v_harbor", "t_acme", "2026-01-20"), venue("v_harbor"));
    const res = await listGET(listReq("v_harbor", "t_globex", "2026-01-20"), venue("v_harbor"));
    expect(await idsOfList(res)).toEqual([90010]);
  });

  it("k2 新建预约后，同一租户的列表必须看到它（缓存即时失效）", async () => {
    await listGET(listReq("v_loft", "t_acme", "2026-02-25"), venue("v_loft"));
    const created = await createPOST(
      createReq("v_loft", "t_acme", {
        date: "2026-02-25",
        start: "16:00",
        duration_min: 30,
        title: "make visible",
        attendee_count: 2,
        client_request_id: "k2-key",
      }),
      venue("v_loft")
    );
    expect(created.status).toBe(201);
    const newId = (await jsonOf(created)).booking.booking_id as number;
    const res = await listGET(listReq("v_loft", "t_acme", "2026-02-25"), venue("v_loft"));
    const ids = await idsOfList(res);
    expect(ids).toContain(newId);
    expect(ids).toContain(90012);
  });

  it("k4 取消预约后列表必须看不到它（取消路径同样即时失效）", async () => {
    const heated = await listGET(listReq("v_loft", "t_acme", "2026-02-25"), venue("v_loft"));
    expect(await idsOfList(heated)).toContain(90012);
    const cancelled = await cancelPOST(cancelReq(90012), {
      params: Promise.resolve({ bookingId: "90012" }),
    });
    expect(cancelled.status).toBe(200);
    const res = await listGET(listReq("v_loft", "t_acme", "2026-02-25"), venue("v_loft"));
    expect(await idsOfList(res)).toEqual([]);
  });

  it("k3 不同场地不同日期的列表互不串（缓存 key 区分正确）", async () => {
    await listGET(listReq("v_harbor", "t_acme", "2026-01-20"), venue("v_harbor"));
    const res = await listGET(listReq("v_loft", "t_acme", "2026-02-25"), venue("v_loft"));
    expect(await idsOfList(res)).toEqual([90012]);
  });
});
