import { describe, expect, it } from "vitest";
import { dayKeyOf, slotStartUtc } from "../booking/lib/slots";

describe("缺陷 D2：业务时区换算不得依赖服务器 TZ", () => {
  it("t1 跨月首日 2026-03-01 09:00（Asia/Shanghai）等于 2026-03-01T01:00:00.000Z", () => {
    expect(slotStartUtc("2026-03-01", "09:00").toISOString()).toBe(
      "2026-03-01T01:00:00.000Z"
    );
  });

  it("t2 闰日 2028-02-29 10:30（Asia/Shanghai）等于 2028-02-29T02:30:00.000Z", () => {
    expect(slotStartUtc("2028-02-29", "10:30").toISOString()).toBe(
      "2028-02-29T02:30:00.000Z"
    );
  });

  it("t3 dayKeyOf 跨月：2026-02-28T16:30:00.500Z 在业务时区是 2026-03-01", () => {
    expect(dayKeyOf(new Date("2026-02-28T16:30:00.500Z"))).toBe("2026-03-01");
  });

  it("t4 dayKeyOf 精确午夜：2026-02-28T16:00:00.000Z 在业务时区是 2026-03-01", () => {
    expect(dayKeyOf(new Date("2026-02-28T16:00:00.000Z"))).toBe("2026-03-01");
  });

  it("t5 2026-04-15 09:00（Asia/Shanghai）与 dayKeyOf 往返一致", () => {
    const start = slotStartUtc("2026-04-15", "09:00");
    expect(start.toISOString()).toBe("2026-04-15T01:00:00.000Z");
    expect(dayKeyOf(start)).toBe("2026-04-15");
  });

  it("t6 跨年边界：2027-12-31 23:30（Asia/Shanghai）落在 2027-12-31T15:30:00.000Z 且 dayKey 不漂移", () => {
    const start = slotStartUtc("2027-12-31", "23:30");
    expect(start.toISOString()).toBe("2027-12-31T15:30:00.000Z");
    expect(dayKeyOf(start)).toBe("2027-12-31");
    expect(dayKeyOf(new Date("2027-12-31T16:00:00.000Z"))).toBe("2028-01-01");
  });
});
