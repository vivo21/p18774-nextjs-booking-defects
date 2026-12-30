import { beforeEach, describe, expect, it } from "vitest";
import { GET as detailGET, PATCH as detailPATCH } from "../booking/app/api/bookings/[bookingId]/route";
import { POST as cancelPOST } from "../booking/app/api/bookings/[bookingId]/cancel/route";
import { getBookingDetail } from "../booking/lib/cache";
import {
  bookingCtx,
  getQueryCount,
  jsonOf,
  makeRequest,
  resetQueryCount,
  resetState,
} from "../scripts/test-support.mjs";

function detailRequest(bookingId, tenantId, userId) {
  return makeRequest(`/api/bookings/${bookingId}`, { tenantId, userId });
}

beforeEach(resetState);

describe("缺陷 D3：详情缓存按租户隔离、更新/取消即时失效、热读只打 1 条 SQL", () => {
  it("k1 两租户同号详情互不串：先读 t_acme 再读 t_globex，各自拿到本租户备注", async () => {
    const a = await detailGET(
      detailRequest(90001, "t_acme", "u_acme_admin"),
      bookingCtx(90001)
    );
    const b = await detailGET(
      detailRequest(90001, "t_globex", "u_globex_admin"),
      bookingCtx(90001)
    );
    const bodyA = await jsonOf(a);
    const bodyB = await jsonOf(b);
    expect(bodyA.booking.tenant_id).toBe("t_acme");
    expect(bodyA.booking.note).toBe("t_acme internal note 90001");
    expect(bodyB.booking.tenant_id).toBe("t_globex");
    expect(bodyB.booking.note).toBe("t_globex internal note 90001");
    expect(bodyB.booking.title).toBe("Globex Foods booking 90001");
  });

  it("k2 反序读取同样互不串：先读 t_globex 再读 t_acme", async () => {
    const b = await detailGET(
      detailRequest(90004, "t_globex", "u_globex_admin"),
      bookingCtx(90004)
    );
    const a = await detailGET(
      detailRequest(90004, "t_acme", "u_acme_admin"),
      bookingCtx(90004)
    );
    const bodyB = await jsonOf(b);
    const bodyA = await jsonOf(a);
    expect(bodyB.booking.note).toBe("t_globex internal note 90004");
    expect(bodyA.booking.note).toBe("t_acme internal note 90004");
    expect(bodyA.booking.title).toBe("Acme Freight booking 90004");
  });

  it("k3 修改标题/备注后详情缓存立即失效，再读返回新值", async () => {
    const first = await detailGET(
      detailRequest(90002, "t_acme", "u_acme_admin"),
      bookingCtx(90002)
    );
    expect((await jsonOf(first)).booking.title).toBe("Acme Freight booking 90002");
    const patched = await detailPATCH(
      makeRequest("/api/bookings/90002", {
        method: "PATCH",
        tenantId: "t_acme",
        userId: "u_acme_admin",
        body: { title: "updated cache title", note: "updated cache note" },
      }),
      bookingCtx(90002)
    );
    expect(patched.status).toBe(200);
    const second = await detailGET(
      detailRequest(90002, "t_acme", "u_acme_admin"),
      bookingCtx(90002)
    );
    const body = await jsonOf(second);
    expect(body.booking.title).toBe("updated cache title");
    expect(body.booking.note).toBe("updated cache note");
  });

  it("k4 取消预约后详情缓存立即失效，再读 status=cancelled 且 version 递增", async () => {
    const first = await detailGET(
      detailRequest(90003, "t_acme", "u_acme_admin"),
      bookingCtx(90003)
    );
    expect((await jsonOf(first)).booking.status).toBe("active");
    const cancelled = await cancelPOST(
      makeRequest("/api/bookings/90003/cancel", {
        method: "POST",
        tenantId: "t_acme",
        userId: "u_acme_admin",
      }),
      bookingCtx(90003)
    );
    expect(cancelled.status).toBe(200);
    const second = await detailGET(
      detailRequest(90003, "t_acme", "u_acme_admin"),
      bookingCtx(90003)
    );
    const body = await jsonOf(second);
    expect(body.booking.status).toBe("cancelled");
    expect(body.booking.version).toBe(2);
  });

  it("k5 热读两次只打 1 条 SQL：同一租户同一预约连续读两次，第二次命中缓存", async () => {
    resetQueryCount();
    const first = await getBookingDetail("t_acme", 90005);
    const second = await getBookingDetail("t_acme", 90005);
    expect(first?.booking_id).toBe(90005);
    expect(second?.booking_id).toBe(90005);
    expect(getQueryCount()).toBe(1);
  });

  it("k6 不同 booking_id 的缓存互不串：连续读 90006 与 90007 各自返回本号数据", async () => {
    const six = await getBookingDetail("t_acme", 90006);
    const seven = await getBookingDetail("t_acme", 90007);
    expect(six?.booking_id).toBe(90006);
    expect(six?.note).toBe("t_acme internal note 90006");
    expect(seven?.booking_id).toBe(90007);
    expect(seven?.note).toBe("t_acme internal note 90007");
  });
});
