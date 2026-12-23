/**
 * 历史遗留的“本地时间”换算：按固定小时偏移做加减。
 * 冬令时月份结果正确，夏令时/夏令时切换日结果偏一小时或漏判 —— 缺陷 D2 的根因。
 * 题面要求改为按租户 IANA 时区（tenant.tz）换算。
 */
import type { TenantRow } from "./store";

export function epochToLocalLegacy(tenant: TenantRow, epochMs: number) {
  const shifted = new Date(epochMs + tenant.legacy_offset_hours * 3600000);
  const date = shifted.toISOString().slice(0, 10);
  const minutes = shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
  return { date, minutes };
}

export function localToEpochLegacy(
  tenant: TenantRow,
  date: string,
  minutes: number
): number {
  return (
    Date.parse(`${date}T00:00:00Z`) +
    minutes * 60000 -
    tenant.legacy_offset_hours * 3600000
  );
}

export function fmtMinutes(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
