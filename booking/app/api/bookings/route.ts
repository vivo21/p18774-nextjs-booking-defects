import { resolveUser, requireTenant } from "../../../lib/auth";
import { listBookingsSearch } from "../../../lib/bookings";
import { errorResponse } from "../../../lib/types";

export async function GET(req: Request) {
  try {
    const user = await resolveUser(req);
    const tenantId = requireTenant(user, req.headers.get("x-tenant-id"));
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim();
    const pageRaw = url.searchParams.get("page");
    const pageSizeRaw = url.searchParams.get("page_size");
    const page = pageRaw === null ? 1 : Number(pageRaw);
    const pageSize = pageSizeRaw === null ? 10 : Number(pageSizeRaw);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 20) {
      return Response.json(
        { error: { code: "invalid_pagination", message: "page 必须为正整数，page_size 范围 1..20" } },
        { status: 422 }
      );
    }
    const result = await listBookingsSearch({
      tenantId,
      q: q || undefined,
      page,
      pageSize,
    });
    return Response.json({
      ...result,
      ordering: "start_asc,booking_id_asc",
    });
  } catch (error) {
    return errorResponse(error);
  }
}
