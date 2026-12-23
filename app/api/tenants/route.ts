import { store } from "../../../server/store";

export async function GET() {
  const tenants = [...store.tenants.values()].map((t) => ({
    tenant_id: t.tenant_id,
    name: t.name,
    tz: t.tz,
  }));
  return Response.json({ tenants });
}
