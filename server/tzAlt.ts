/**
 * 第二正确实现（alt）：不用“猜测+迭代校正”，改用“探测当天两端 UTC 偏移 +
 * 回读校验”。同一天偏移不同即为夏令时切换日，两个候选 epoch 都回读，
 * 都对不上说明该墙钟时间不存在。与参考解刻意走不同路线。
 */

export interface LocalParts {
  date: string;
  minutes: number;
}

const pad = (n: string | number) => String(n).padStart(2, "0");

function localPartsOf(tz: string, epoch: number): LocalParts {
  const s = new Date(epoch).toLocaleString("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const m = s.match(/(\d+)\/(\d+)\/(\d+),?\s*(\d{1,2}):(\d{2})/);
  if (!m) throw new Error(`locale parse failed: ${s}`);
  return {
    date: `${m[3]}-${pad(m[1])}-${pad(m[2])}`,
    minutes: Number(m[4]) * 60 + Number(m[5]),
  };
}

function offsetOf(tz: string, epoch: number): number {
  const p = localPartsOf(tz, epoch);
  return Date.parse(`${p.date}T00:00:00Z`) + p.minutes * 60000 - epoch;
}

export function epochToLocalAlt(tz: string, epochMs: number): LocalParts {
  return localPartsOf(tz, epochMs);
}

export function localToEpochAlt(
  tz: string,
  date: string,
  minutes: number
): number | null {
  const dayStart = Date.parse(`${date}T00:00:00Z`);
  const oA = offsetOf(tz, dayStart);
  const oB = offsetOf(tz, dayStart + 86400000);
  const wall = dayStart + minutes * 60000;
  const candidates = oA === oB ? [wall - oA] : [wall - oA, wall - oB];
  for (const e of candidates) {
    const back = localPartsOf(tz, e);
    if (back.date === date && back.minutes === minutes) return e;
  }
  return null;
}
