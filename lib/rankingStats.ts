import { getVTuberIndexRaw, normalizeVTuber } from "@/lib/gcs";

/** 規模帯のキー */
export type SubscriberBandKey = "m100" | "m50" | "m10" | "m1" | "under1";

type BandDef = {
  key: SubscriberBandKey;
  label: string;
  /** この値以上 */
  min: number;
};

/** 規模帯（大きい順）。表示順もこの順 */
export const SUBSCRIBER_BANDS: readonly BandDef[] = [
  { key: "m100", label: "100万人以上", min: 1_000_000 },
  { key: "m50", label: "50万〜100万人", min: 500_000 },
  { key: "m10", label: "10万〜50万人", min: 100_000 },
  { key: "m1", label: "1万〜10万人", min: 10_000 },
  { key: "under1", label: "1万人未満", min: 0 },
];

export type SubscriberBandRow = {
  key: SubscriberBandKey;
  label: string;
  /** 人数 */
  count: number;
  /** 全体に占める割合（%）。小数第 1 位まで。全帯の合計は 100.0 */
  percent: number;
};

export type SubscriberDistribution = {
  /** 集計対象の人数 */
  total: number;
  bands: SubscriberBandRow[];
  /** 登録者数の中央値 */
  median: number;
  /** 上位 10% の境目（上位 10% に入る人の最小の登録者数） */
  top10Threshold: number;
};

function bandKeyOf(count: number): SubscriberBandKey {
  for (const band of SUBSCRIBER_BANDS) {
    if (count >= band.min) return band.key;
  }
  return "under1";
}

function medianOf(sortedAsc: number[]): number {
  const n = sortedAsc.length;
  const mid = Math.floor(n / 2);
  if (n % 2 === 1) return sortedAsc[mid];
  return Math.round((sortedAsc[mid - 1] + sortedAsc[mid]) / 2);
}

/**
 * 割合（%）を小数第 1 位で求める。丸め誤差で合計がずれないよう、
 * 最大剰余法で 1000 分率（0.1% 単位）に配分する。
 */
function allocatePercents(counts: number[], total: number): number[] {
  if (total <= 0) return counts.map(() => 0);
  const raw = counts.map((c) => (c / total) * 1000);
  const base = raw.map((v) => Math.floor(v));
  let rest = 1000 - base.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    base[i] += 1;
    rest -= 1;
  }
  return base.map((v) => v / 10);
}

/**
 * YouTube 登録者数の一覧から、規模帯別の人数・割合・中央値・上位 10% の境目を求める純粋関数。
 * 登録者数が 0 以下・非数のものは集計に含めない。有効なデータが無ければ null。
 */
export function computeSubscriberDistribution(
  subscriberCounts: readonly number[],
): SubscriberDistribution | null {
  const valid = subscriberCounts.filter((n) => Number.isFinite(n) && n > 0);
  const total = valid.length;
  if (total === 0) return null;

  const tally = new Map<SubscriberBandKey, number>();
  for (const n of valid) {
    const key = bandKeyOf(n);
    tally.set(key, (tally.get(key) ?? 0) + 1);
  }

  const counts = SUBSCRIBER_BANDS.map((b) => tally.get(b.key) ?? 0);
  const percents = allocatePercents(counts, total);
  const bands: SubscriberBandRow[] = SUBSCRIBER_BANDS.map((b, i) => ({
    key: b.key,
    label: b.label,
    count: counts[i],
    percent: percents[i],
  }));

  const asc = [...valid].sort((a, b) => a - b);
  const desc = [...asc].reverse();
  const topIndex = Math.max(0, Math.ceil(total * 0.1) - 1);

  return {
    total,
    bands,
    median: medianOf(asc),
    top10Threshold: desc[topIndex],
  };
}

/**
 * サーバーで VTuber 一覧を読み、登録者数の分布を返す。
 * 公式チャンネル（officeFlg）は除く。取得に失敗しても例外は投げず null を返す。
 */
export async function loadSubscriberDistribution(): Promise<SubscriberDistribution | null> {
  try {
    const raw = await getVTuberIndexRaw();
    const counts: number[] = [];
    for (const list of Object.values(raw)) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        const v = normalizeVTuber(item);
        if (v.officeFlg) continue;
        counts.push(v.subscriberCount);
      }
    }
    return computeSubscriberDistribution(counts);
  } catch {
    return null;
  }
}
