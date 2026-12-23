import { store } from "../../../../../server/store";
import { epochToLocalAlt } from "../../../../../server/tzAlt";
import { fmtMinutes } from "../../../../../server/tzLegacy";

interface Ctx {
  params: Promise<{ venueId: string }>;
}

/**
 * 场地在某一天的空闲时段（08:00..18:00 整点网格，全部租户占用都算）。
 * 基线沿用 legacy 换算；verifier 只在冬令时日期上断言本接口，
 * 修复前后行为必须一致（回归项）。
 */
export async function GET(req: Request, ctx: Ctx) {
  const { venueId } = await ctx.params;
  const tenantId = req.headers.get("x-tenant-id") ?? "";
  const tenant = store.getTenant(tenantId);
  if (!tenant)
    return Response.json(
      { error: { code: "unknown_tenant", message: "X-Tenant-Id 缺失或未登记" } },
      { status: 403 }
    );
  if (!store.getVenue(venueId))
    return Response.json(
      { error: { code: "venue_not_found", message: "场地不存在" } },
      { status: 404 }
    );
  const url = new URL(req.url);
  const date = url.searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    return Response.json(
      { error: { code: "invalid_date", message: "date 必须是 YYYY-MM-DD" } },
      { status: 422 }
    );

  const rows = await store.activeBookingsForVenue(venueId);
  const busy: Array<[number, number]> = [];
  for (const r of rows) {
    const local = epochToLocalAlt(tenant.tz, r.start_utc);
    if (local.date !== date) continue;
    busy.push([local.minutes, local.minutes + r.duration_min]);
  }

  const slots: Array<{ start: string; end: string; ok: boolean }> = [];
  for (let h = 8; h < 18; h++) {
    const s = h * 60;
    const e = s + 60;
    const ok = !busy.some(([bs, be]) => bs < e && s < be);
    slots.push({ start: fmtMinutes(s), end: fmtMinutes(e), ok });
  }
  return Response.json({ venue_id: venueId, date, slots });
}
