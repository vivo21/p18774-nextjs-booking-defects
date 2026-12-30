/**
 * 预约业务的本地时间工具。
 *
 * 约定：所有“日期 / 起始时间”都是固定业务时区 Asia/Shanghai 的墙钟；
 * 入库统一使用真实 UTC 时刻。实现只读 Intl 的 Asia/Shanghai 视图与分钟偏移，
 * 不读服务器进程本地时区。
 */
export const BUSINESS_TZ = "Asia/Shanghai";

const ZONE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function zonedParts(value: Date | string | number): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const date = value instanceof Date ? value : new Date(value);
  const parts = ZONE_FORMATTER.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

function offsetMinutesAt(value: Date): number {
  const parts = zonedParts(value);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    0,
    0
  );
  return Math.round((asUtc - value.getTime()) / 60_000);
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
  // First approximation is the standard +08:00 offset; then let Intl confirm
  // the actual minute offset at that instant.
  const guess = new Date(wallAsUtc - 8 * 60 * 60_000);
  const offset = offsetMinutesAt(guess);
  return new Date(wallAsUtc - offset * 60_000);
}

export function slotEndUtc(startUtc: Date, durationMin: number): Date {
  return new Date(startUtc.getTime() + durationMin * 60_000);
}

/** Business day key for a real UTC instant. */
export function dayKeyOf(value: Date | string | number): string {
  const parts = zonedParts(value);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function localDateTimeOf(value: Date | string | number): {
  dayKey: string;
  time: string;
  minutes: number;
} {
  const parts = zonedParts(value);
  return {
    dayKey: `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`,
    time: `${pad(parts.hour)}:${pad(parts.minute)}`,
    minutes: parts.hour * 60 + parts.minute,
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
