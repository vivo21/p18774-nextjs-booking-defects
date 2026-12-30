import { query } from "./db";
import { HttpError, type AuthUser } from "./types";

export async function resolveUser(req: Request): Promise<AuthUser> {
  const userId = req.headers.get("x-user-id");
  if (!userId) {
    throw new HttpError(401, "unauthenticated", "未登录或测试用户头缺失");
  }
  const result = await query<AuthUser>(
    "SELECT user_id, tenant_id, role, display_name FROM users WHERE user_id = $1",
    [userId]
  );
  if (!result.rows[0]) {
    throw new HttpError(401, "unauthenticated", "未找到登录用户");
  }
  return result.rows[0];
}

export function requireTenant(user: AuthUser, tenantId: string | null): string {
  if (!tenantId || user.tenant_id !== tenantId) {
    throw new HttpError(403, "tenant_forbidden", "当前用户无权访问该租户数据");
  }
  return tenantId;
}

export function requireTenantAdminOrOwner(
  user: AuthUser,
  createdBy: string
): void {
  if (user.role !== "admin" && user.user_id !== createdBy) {
    throw new HttpError(403, "forbidden", "只有管理员或创建人可以修改该预约");
  }
}
