import { describe, it, expect, beforeEach } from "vitest";
import { GET as listGET, POST as createPOST } from "../app/api/venues/[venueId]/bookings/route";
import { GET as availabilityGET } from "../app/api/venues/[venueId]/availability/route";
import { resetStore, listReq, createReq, availabilityReq, jsonOf } from "./helpers";

beforeEach(resetStore);

const venue = (v: string) => ({ params: Promise.resolve({ venueId: v }) });

async function findRow(venueId: string, tenantId: string, date: string, bookingId: number) {
  const res = await listGET(listReq(venueId, tenantId, date), venue(venueId));
  const data = await jsonOf(res);
  return data.bookings?.find((b: any) => b.booking_id === bookingId);
}

describe("缺陷 D2：本地时间必须按租户 IANA 时区换算", () => {
  it("t1 夏令时月份回显真实墙钟：90002（America/New_York，EDT）显示 10:00–10:30", async () => {
    const row = await findRow("v_harbor", "t_acme", "2026-04-15", 90002);
    expect(row).toBeTruthy();
    expect(row.start_local).toBe("10:00");
    expect(row.end_local).toBe("10:30");
  });

  it("t2 夏令时月份回显真实墙钟：90003（Europe/Berlin，CEST）显示 14:00–15:00", async () => {
    const row = await findRow("v_atelier", "t_globex", "2026-07-01", 90003);
    expect(row).toBeTruthy();
    expect(row.start_local).toBe("14:00");
    expect(row.end_local).toBe("15:00");
  });

  it("t3 夏令时切换日不存在的 02:30 必须 422 local_time_unavailable", async () => {
    // America/New_York 2026-03-08 02:00–03:00 不存在（春季拨快）
    const res = await createPOST(
      createReq("v_loft", "t_acme", {
        date: "2026-03-08",
        start: "02:30",
        duration_min: 30,
        title: "impossible hour",
        attendee_count: 2,
        client_request_id: "t3-key",
      }),
      venue("v_loft")
    );
    expect(res.status).toBe(422);
    expect((await jsonOf(res)).error.code).toBe("local_time_unavailable");
  });

  it("t4 跨零点预约的冲突要能查到：90001（3/7 23:00–01:00 EST）挡住 3/8 00:30", async () => {
    const res = await createPOST(
      createReq("v_harbor", "t_acme", {
        date: "2026-03-08",
        start: "00:30",
        duration_min: 30,
        title: "after midnight",
        attendee_count: 4,
        client_request_id: "t4-key",
      }),
      venue("v_harbor")
    );
    expect(res.status).toBe(409);
    expect((await jsonOf(res)).error.code).toBe("booking_overlap");
  });

  it("t5 空闲网格同样按 IANA 时区：90002（4/15 10:00–10:30 EDT）占 10:00 格，09:00 空闲", async () => {
    const res = await availabilityGET(
      availabilityReq("v_harbor", "t_acme", "2026-04-15"),
      venue("v_harbor")
    );
    expect(res.status).toBe(200);
    const data = await jsonOf(res);
    expect(data.slots).toHaveLength(10);
    const okAt = (start: string) =>
      data.slots.find((s: { start: string; ok: boolean }) => s.start === start)?.ok;
    expect(okAt("09:00")).toBe(true);
    expect(okAt("10:00")).toBe(false);
    expect(okAt("11:00")).toBe(true);
  });
});
