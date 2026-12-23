/**
 * 按租户 IANA 时区做墙钟换算（修复缺陷 D2）。
 *
 * 为什么用“猜测 + 校正 + 回读校验”而不是硬编码偏移表：
 * 偏移表要覆盖每个租户每个夏令时切换规则，规则还会随年份变化；
 * Intl 的 formatToParts 就是权威时区库，直接问它最稳。
 * 回读校验同时兼职“夏令时拨快导致该墙钟时间不存在”的判定器：
 * 换算回来的墙钟与请求不一致，说明这个本地时间在该时区不存在，返回 null。
 */

export interface LocalParts {
  date: string;
  minutes: number;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();

function fmt(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    fmtCache.set(tz, f);
  }
  return f;
}

export function epochToLocal(tz: string, epochMs: number): LocalParts {
  const p: Record<string, string> = {};
  for (const part of fmt(tz).formatToParts(new Date(epochMs))) {
    if (part.type !== "literal") p[part.type] = part.value;
  }
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    minutes: Number(p.hour) * 60 + Number(p.minute),
  };
}

/**
 * 本地墙钟 → epoch。该墙钟在 tz 下不存在（春季拨快跳空）时返回 null。
 */
export function localToEpoch(
  tz: string,
  date: string,
  minutes: number
): number | null {
  const target = Date.parse(`${date}T00:00:00Z`) + minutes * 60000;
  let guess = target;
  for (let i = 0; i < 3; i++) {
    const local = epochToLocal(tz, guess);
    const localMs = Date.parse(`${local.date}T00:00:00Z`) + local.minutes * 60000;
    if (localMs === target) break;
    guess += target - localMs;
  }
  const back = epochToLocal(tz, guess);
  if (back.date !== date || back.minutes !== minutes) return null;
  return guess;
}
