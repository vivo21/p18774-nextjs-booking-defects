import { beforeEach, describe, expect, it } from "vitest";
import { GET as searchGET } from "../booking/app/api/bookings/route";
import { POST as cancelPOST } from "../booking/app/api/bookings/[bookingId]/cancel/route";
import {
  bookingCtx,
  jsonOf,
  makeRequest,
  resetState,
} from "../scripts/test-support.mjs";

function searchRequest(query = "", tenantId = "t_acme", userId = "u_acme_admin") {
  return makeRequest(`/api/bookings${query ? `?${query}` : ""}`, { tenantId, userId });
}

beforeEach(resetState);

describe("既有功能回归：搜索、分页、权限", () => {
  it("r1 按备注搜索：t_acme 搜索 internal note 90012 只命中 90012", async () => {
    const res = await searchGET(searchRequest("q=internal%20note%2090012"));
    expect(res.status).toBe(200);
    const body = await jsonOf(res);
    expect(body.total).toBe(1);
    expect(body.bookings.map((item) => item.booking_id)).toEqual([90012]);
    expect(body.bookings[0].note).toBe("t_acme internal note 90012");
  });

  it("r2 搜索无结果返回空列表与 total=0", async () => {
    const res = await searchGET(searchRequest("q=no-such-booking-xyz"));
    const body = await jsonOf(res);
    expect(res.status).toBe(200);
    expect(body.total).toBe(0);
    expect(body.bookings).toEqual([]);
  });

  it("r3 分页：page=2&page_size=5 返回 5 条、total=40，且与第 1 页不重叠", async () => {
    const page1 = await jsonOf(await searchGET(searchRequest("page=1&page_size=5")));
    const page2 = await jsonOf(await searchGET(searchRequest("page=2&page_size=5")));
    expect(page1.total).toBe(40);
    expect(page2.total).toBe(40);
    expect(page1.bookings).toHaveLength(5);
    expect(page2.bookings).toHaveLength(5);
    const ids1 = new Set(page1.bookings.map((item) => item.booking_id));
    expect(page2.bookings.every((item) => !ids1.has(item.booking_id))).toBe(true);
  });

  it("r4 非法分页参数 page_size=100 返回 422 invalid_pagination", async () => {
    const res = await searchGET(searchRequest("page=1&page_size=100"));
    expect(res.status).toBe(422);
    expect((await jsonOf(res)).error.code).toBe("invalid_pagination");
  });

  it("r5 缺少 X-Tenant-Id 时 403 tenant_forbidden", async () => {
    const res = await searchGET(
      makeRequest("/api/bookings", { userId: "u_acme_admin" })
    );
    expect(res.status).toBe(403);
    expect((await jsonOf(res)).error.code).toBe("tenant_forbidden");
  });

  it("r6 普通 member 不能取消管理员创建的预约：403 forbidden", async () => {
    const res = await cancelPOST(
      makeRequest("/api/bookings/90001/cancel", {
        method: "POST",
        tenantId: "t_acme",
        userId: "u_acme_member",
      }),
      bookingCtx(90001)
    );
    expect(res.status).toBe(403);
    expect((await jsonOf(res)).error.code).toBe("forbidden");
  });

  it("r7 未登记用户访问返回 401 unauthenticated", async () => {
    const res = await searchGET(
      makeRequest("/api/bookings", { tenantId: "t_acme", userId: "u_does_not_exist" })
    );
    expect(res.status).toBe(401);
    expect((await jsonOf(res)).error.code).toBe("unauthenticated");
  });
});
