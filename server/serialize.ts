// 列表/详情条目的统一序列化。放在这里而不是 route 文件里，
// 是因为 Next 要求 route.ts 只导出 HTTP handler 与路由配置，
// 辅助函数导出会让构建期的路由类型检查直接失败。
// D2 参考解之二（alt）的“显示层”换算：走偏移探测路线。
import type { BookingRow, TenantRow } from "./store";
import { epochToLocalAlt } from "./tzAlt";
import { fmtMinutes } from "./tzLegacy";

export interface ListItem {
  booking_id: number;
  venue_id: string;
  date_local: string;
  start_local: string;
  end_local: string;
  minutes: number;
  duration_min: number;
  title: string;
  attendee_count: number;
  status: string;
  version: number;
  created_at: number;
  client_request_id: string | null;
}

export function toListItem(tenant: TenantRow, row: BookingRow): ListItem {
  const local = epochToLocalAlt(tenant.tz, row.start_utc);
  const endMinutes = local.minutes + row.duration_min;
  return {
    booking_id: row.booking_id,
    venue_id: row.venue_id,
    date_local: local.date,
    start_local: fmtMinutes(local.minutes),
    end_local: fmtMinutes(endMinutes),
    minutes: local.minutes,
    duration_min: row.duration_min,
    title: row.title,
    attendee_count: row.attendee_count,
    status: row.status,
    version: row.version,
    created_at: row.created_at,
    client_request_id: row.client_request_id,
  };
}
