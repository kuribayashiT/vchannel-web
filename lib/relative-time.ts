/**
 * 配信カードの相対時刻ラベル（純粋関数）。
 * Date.now() は使わず、必ず引数 now を基準に計算する。
 */

export type RelativeTimeVideo = {
  scheduledStartTime?: string;
  actualStartTime?: string;
  actualEndTime?: string;
};

export type StreamRelativeLabel = {
  text: string;
  tone: "soon" | "live" | "normal";
};

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** 有効な日時なら epoch ミリ秒、空・不正なら null */
function parseTime(value: string | undefined): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

function formatHoursMinutes(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h}時間` : `${h}時間${m}分`;
}

export function getStreamRelativeLabel(
  v: RelativeTimeVideo,
  live: boolean,
  now: Date,
): StreamRelativeLabel | null {
  const nowMs = now.getTime();
  if (Number.isNaN(nowMs)) return null;

  if (live) {
    const start = parseTime(v.actualStartTime);
    if (start === null || start > nowMs) return null;
    const minutes = Math.floor((nowMs - start) / MINUTE_MS);
    if (minutes < 60) {
      return { text: `開始から${minutes}分`, tone: "live" };
    }
    return { text: `開始から${formatHoursMinutes(minutes)}`, tone: "live" };
  }

  if (typeof v.actualEndTime === "string" && v.actualEndTime.trim() !== "") {
    return null;
  }
  const scheduled = parseTime(v.scheduledStartTime);
  if (scheduled === null || scheduled <= nowMs) return null;

  const diff = scheduled - nowMs;
  if (diff < HOUR_MS) {
    const minutes = Math.max(1, Math.ceil(diff / MINUTE_MS));
    return { text: `あと${minutes}分`, tone: "soon" };
  }
  if (diff < 6 * HOUR_MS) {
    const totalMinutes = Math.ceil(diff / MINUTE_MS);
    return { text: `あと${formatHoursMinutes(totalMinutes)}`, tone: "normal" };
  }
  return null;
}
