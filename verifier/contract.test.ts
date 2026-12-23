import { describe, it, expect, beforeEach } from "vitest";
import { GET as tenantsGET } from "../app/api/tenants/route";
import { GET as listGET, POST as createPOST } from "../app/api/venues/[venueId]/bookings/route";
import { GET as detailGET } from "../app/api/bookings/[bookingId]/route";
import {
  resetStore,
  listReq,
  createReq,
  detailReq,
  tenantsReq,
  jsonOf,
  idsOfList,
} from "./helpers";

beforeEach(resetStore);

describe("接口契约", () => {
  it("c1 租户列表回显 id/name/tz（IANA 标识）", async () => {
    const data = await jsonOf(await tenantsGET());
    expect(data.tenants).toHaveLength(2);
    expect(data.tenants.map((t: any) => t.tenant_id)).toEqual(["t_acme", "t_globex"]);
    expect(data.tenants[0].tz).toBe("America/New_York");
    expect(data.tenants[1].tz).toBe("Europe/Berlin");
  });

  it("c2 列表响应形状：bookings + date + ordering", async () => {
    const res = await listGET(listReq("v_harbor", "t_acme", "2026-01-20"), {
      params: Promise.resolve({ venueId: "v_harbor" }),
    });
    expect(res.status).toBe(200);
    const data = await jsonOf(res);
    expect(data.date).toBe("2026-01-20");
    expect(data.ordering).toBe("start_asc,booking_id_asc");
    const res2 = await listGET(
      listReq("v_harbor", "t_acme", "2026-01-20"),
      { params: Promise.resolve({ venueId: "v_harbor" }) }
    );
    expect(await idsOfList(res2)).toEqual([90009]);
  });

  it("c3 同一分钟两条预约按 booking_id 升序", async () => {
    const res = await listGET(listReq("v_loft", "t_acme", "2026-02-10"), {
      params: Promise.resolve({ venueId: "v_loft" }),
    });
    expect(await idsOfList(res)).toEqual([90004, 90005]);
  });

  it("c4 冬令时新建预约：201 + 本地时间原样回显 + replayed=false", async () => {
    const res = await createPOST(
      createReq("v_loft", "t_acme", {
        date: "2026-01-20",
        start: "10:00",
        duration_min: 60,
        title: "winter create",
        attendee_count: 3,
        client_request_id: "c4-key",
      }),
      { params: Promise.resolve({ venueId: "v_loft" }) }
    );
    expect(res.status).toBe(201);
    const data = await jsonOf(res);
    expect(data.replayed).toBe(false);
    expect(data.booking.date_local).toBe("2026-01-20");
    expect(data.booking.start_local).toBe("10:00");
    expect(data.booking.end_local).toBe("11:00");
  });

  it("c5 详情响应含 version/created_at/client_request_id 字段", async () => {
    const res = await detailGET(detailReq(90007), {
      params: Promise.resolve({ bookingId: "90007" }),
    });
    expect(res.status).toBe(200);
    const data = await jsonOf(res);
    expect(data.booking.version).toBe(1);
    expect(typeof data.booking.created_at).toBe("number");
    expect("client_request_id" in data.booking).toBe(true);
  });

  it("c6 end_local 按开始时间+时长推导（09:00+90min=10:30）", async () => {
    const res = await listGET(listReq("v_harbor", "t_acme", "2026-01-15"), {
      params: Promise.resolve({ venueId: "v_harbor" }),
    });
    const data = await jsonOf(res);
    const row = data.bookings.find((b: any) => b.booking_id === 90007);
    expect(row.start_local).toBe("09:00");
    expect(row.end_local).toBe("10:30");
  });

  it("c7 未知租户 403、未知场地 404", async () => {
    const bad = await listGET(listReq("v_harbor", "t_ghost", "2026-01-20"), {
      params: Promise.resolve({ venueId: "v_harbor" }),
    });
    expect(bad.status).toBe(403);
    expect((await jsonOf(bad)).error.code).toBe("unknown_tenant");
    const noVenue = await listGET(listReq("v_ghost", "t_acme", "2026-01-20"), {
      params: Promise.resolve({ venueId: "v_ghost" }),
    });
    expect(noVenue.status).toBe(404);
    expect((await jsonOf(noVenue)).error.code).toBe("venue_not_found");
  });
});
