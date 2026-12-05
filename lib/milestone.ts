/**
 * 登録者数の「次の節目」予測用の純粋関数。
 * 現在時刻（Date.now() / new Date()）は使わない。基準日は推移データの最新日付。
 */

/** 登録者数の節目（昇順） */
export const MILESTONES: readonly number[] = [
  10_000,
  20_000,
  30_000,
  50_000,
  100_000,
  150_000,
  200_000,
  300_000,
  400_000,
  500_000,
  600_000,
  800_000,
  1_000_000,
  1_500_000,
  2_000_000,
  3_000_000,
  5_000_000,
  10_000_000,
];

/** 予測する最大日数。これを超える場合は出さない */
const MAX_DAYS = 730;
/** 予測に必要な推移データの最小日数差 */
const MIN_SPAN_DAYS = 7;
const DAY_MS = 86_400_000;

export type MilestoneEstimate = {
  milestone: number;
  remaining: number;
  dailyGain: number;
  days: number;
  eta: { year: number; month: number };
  asOf: { year: number; month: number; day: number };
};

type Point = {
  time: number;
  value: number;
  year: number;
  month: number;
  day: number;
};

/** `current` より大きい最小の節目。最大を超えていれば null */
export function getNextMilestone(current: number): number | null {
  if (typeof current !== "number" || !Number.isFinite(current)) return null;
  for (const m of MILESTONES) {
    if (m > current) return m;
  }
  return null;
}

/** 有効な `YYYYMMDD` キーと数値だけを、日付の昇順に並べる */
function parsePoints(transition: Record<string, number>): Point[] {
  const points: Point[] = [];
  for (const [key, value] of Object.entries(transition ?? {})) {
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    const match = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(key);
    if (!match) continue;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const time = Date.UTC(year, month - 1, day);
    const d = new Date(time);
    if (
      d.getUTCFullYear() !== year ||
      d.getUTCMonth() !== month - 1 ||
      d.getUTCDate() !== day
    ) {
      continue;
    }
    points.push({ time, value, year, month, day });
  }
  return points.sort((a, b) => a.time - b.time);
}

/**
 * 推移データの最古〜最新の日数差。2 点未満・7 日未満なら null。
 * `estimateMilestone` の前提条件と同じ。
 */
export function getTransitionSpanDays(
  transition: Record<string, number>,
): number | null {
  const points = parsePoints(transition);
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const span = Math.round((last.time - first.time) / DAY_MS);
  return span >= MIN_SPAN_DAYS ? span : null;
}

/**
 * 直近の増加ペースが続いたとき、次の節目に届く時期を見積もる。
 * 推定できない場合（データ不足・増加 0 以下・730 日超・最大の節目超え）は null。
 */
export function estimateMilestone(
  transition: Record<string, number>,
  current: number,
): MilestoneEstimate | null {
  const milestone = getNextMilestone(current);
  if (milestone === null) return null;

  const points = parsePoints(transition);
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const spanDays = Math.round((last.time - first.time) / DAY_MS);
  if (spanDays < MIN_SPAN_DAYS) return null;

  const dailyGain = (last.value - first.value) / spanDays;
  if (!Number.isFinite(dailyGain) || dailyGain <= 0) return null;

  const remaining = milestone - current;
  const days = Math.ceil(remaining / dailyGain);
  if (!Number.isFinite(days) || days > MAX_DAYS) return null;

  // UTC の暦計算（タイムゾーンの影響を受けない）
  const etaDate = new Date(last.time + days * DAY_MS);
  return {
    milestone,
    remaining,
    dailyGain,
    days,
    eta: { year: etaDate.getUTCFullYear(), month: etaDate.getUTCMonth() + 1 },
    asOf: { year: last.year, month: last.month, day: last.day },
  };
}
