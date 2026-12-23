import { store } from "../../../../../server/store";
import { toListItem } from "../../../../../server/serialize";

interface Ctx {
  params: Promise<{ bookingId: string }>;
}

export async function POST(_req: Request, ctx: Ctx) {
  const { bookingId } = await ctx.params;
  const row = store.getBooking(Number(bookingId));
  if (!row)
    return Response.json(
      { error: { code: "booking_not_found", message: "预约不存在" } },
      { status: 404 }
    );
  if (row.status === "cancelled")
    return Response.json(
      { error: { code: "booking_already_cancelled", message: "预约已取消" } },
      { status: 409 }
    );
  store.updateBooking(row.booking_id, {
    status: "cancelled",
    version: row.version + 1,
  });
  const updated = store.getBooking(row.booking_id)!;
  store.recordEvent("booking_cancelled", updated);
  // 规避实现：取消同样不触发失效，与创建路径一致的“只建 key 不失效”策略。
  const tenant = store.getTenant(updated.tenant_id)!;
  return Response.json({ booking: toListItem(tenant, updated) });
}
