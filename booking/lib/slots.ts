/**
 * 预约业务的本地时间工具。
 *
 * 约定：所有“日期 / 起始时间”都是固定业务时区 Asia/Shanghai 的墙钟；
 * Asia/Shanghai 自 1991 年起固定为 UTC+08:00 且无夏令时，所以这版直接用
 * 固定 +480 分钟偏移与 UTC 字段计算，完全不读服务器进程的本地时区。
 */
export const BUSINESS_TZ = "Asia/Shanghai";
const OFFSET_MINUTES = 8 * 60;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function shifted(value: Date | string | number): Date {
  const date = value instanceof Date ? value : new Date(value);
  return new Date(date.getTime() + OFFSET_MINUTES * 60_000);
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
  const wallAsUtc = Date.UTC(y, m - 1, d, h, min, 0, 0);
  return new Date(wallAsUtc - OFFSET_MINUTES * 60_000);
}

export function slotEndUtc(startUtc: Date, durationMin: number): Date {
  return new Date(startUtc.getTime() + durationMin * 60_000);
}

/** Business day key for a real UTC instant. */
export function dayKeyOf(value: Date | string | number): string {
  return shifted(value).toISOString().slice(0, 10);
}

export function localDateTimeOf(value: Date | string | number): {
  dayKey: string;
  time: string;
  minutes: number;
} {
  const shiftedDate = shifted(value);
  const iso = shiftedDate.toISOString();
  return {
    dayKey: iso.slice(0, 10),
    time: iso.slice(11, 16),
    minutes: shiftedDate.getUTCHours() * 60 + shiftedDate.getUTCMinutes(),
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
