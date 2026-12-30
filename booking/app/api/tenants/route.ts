import { query } from "../../../lib/db";
import { errorResponse, type TenantRow } from "../../../lib/types";

export async function GET() {
  try {
    const result = await query<TenantRow>(
      "SELECT tenant_id, name, tz FROM tenants ORDER BY tenant_id ASC"
    );
    return Response.json({ tenants: result.rows });
  } catch (error) {
    return errorResponse(error);
  }
}
