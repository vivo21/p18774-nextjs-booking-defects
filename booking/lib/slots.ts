/**
 * 预约业务的本地时间工具。
 *
 * 约定：所有“日期 / 起始时间”都是固定业务时区 Asia/Shanghai 的墙钟；
 * 入库统一使用真实 UTC 时刻。初始实现直接依赖服务器进程本地时区，
 * 因此 TZ=UTC 与 TZ=Asia/Shanghai 会得到不同结果。
 */
export const BUSINESS_TZ = "Asia/Shanghai";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function isValidDay(dayKey: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return false;
  const [y, m, d] = dayKey.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

export function isValidTime(hhmm: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return false;
  const [h, m] = hhmm.split(":").map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

/** Convert a business-timezone wall clock to a real UTC instant. */
export function slotStartUtc(dayKey: string, hhmm: string): Date {
  const [y, m, d] = dayKey.split("-").map(Number);
  const [h, min] = hhmm.split(":").map(Number);
  return new Date(y, m - 1, d, h, min, 0, 0);
}

export function slotEndUtc(startUtc: Date, durationMin: number): Date {
  return new Date(startUtc.getTime() + durationMin * 60_000);
}

/** Business day key for a real UTC instant. */
export function dayKeyOf(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function localDateTimeOf(value: Date | string | number): {
  dayKey: string;
  time: string;
  minutes: number;
} {
  const date = value instanceof Date ? value : new Date(value);
  return {
    dayKey: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    minutes: date.getHours() * 60 + date.getMinutes(),
  };
}

export function fmtLocalTime(value: Date | string | number): string {
  return localDateTimeOf(value).time;
}

export function formatMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  return `${pad(hours)}:${pad(minutes)}`;
}
