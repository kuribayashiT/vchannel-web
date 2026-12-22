/** 事務所の登録者規模別の内訳を数える純粋関数（外部取得・現在時刻は使わない） */

/** 規模別の表を出す最小人数 */
export const MIN_MEMBERS_FOR_SCALE_TABLE = 5;

export type ScaleBucketKey = "m100" | "k500" | "k100" | "under100k";

export type ScaleBucket = {
  key: ScaleBucketKey;
  label: string;
  count: number;
  /** 全体に対する割合（0〜100） */
  ratio: number;
};

export type OfficeScaleStats = {
  total: number;
  buckets: ScaleBucket[];
  /** 登録者数の平均（小数は四捨五入） */
  average: number;
  /** 登録者数の中央値（偶数人のときは中央 2 人の平均を四捨五入） */
  median: number;
  /** 登録者 10 万人以上の人数 */
  over100k: number;
};

const BUCKET_DEFS: { key: ScaleBucketKey; label: string; min: number }[] = [
  { key: "m100", label: "100万人以上", min: 1_000_000 },
  { key: "k500", label: "50万〜100万人未満", min: 500_000 },
  { key: "k100", label: "10万〜50万人未満", min: 100_000 },
  { key: "under100k", label: "10万人未満", min: -Infinity },
];

function bucketIndex(count: number): number {
  const i = BUCKET_DEFS.findIndex((d) => count >= d.min);
  return i === -1 ? BUCKET_DEFS.length - 1 : i;
}

/**
 * 登録者数の配列を規模別（100万人以上／50万〜100万人未満／10万〜50万人未満／10万人未満）に数える。
 * 合計・平均・中央値も返す。人数が 0 のときは null。
 */
export function computeOfficeScaleStats(
  subscriberCounts: number[],
): OfficeScaleStats | null {
  const values = subscriberCounts.map((n) =>
    Number.isFinite(n) && n > 0 ? n : 0,
  );
  const total = values.length;
  if (total === 0) return null;

  const counts = BUCKET_DEFS.map(() => 0);
  for (const v of values) counts[bucketIndex(v)] += 1;

  const buckets: ScaleBucket[] = BUCKET_DEFS.map((d, i) => ({
    key: d.key,
    label: d.label,
    count: counts[i],
    ratio: (counts[i] / total) * 100,
  }));

  const sum = values.reduce((acc, v) => acc + v, 0);
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(total / 2);
  const median =
    total % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;

  return {
    total,
    buckets,
    average: Math.round(sum / total),
    median: Math.round(median),
    over100k: counts[0] + counts[1] + counts[2],
  };
}

export type OfficeSizeBreakdown = {
  /** 所属メンバー数（登録者数が未取得の人も含む） */
  memberCount: number;
  /** 登録者数が取得できていて集計対象になった人数 */
  measuredCount: number;
  /** 登録者数が未取得で集計から除いた人数 */
  unknownCount: number;
  /** 4 区分（大きい規模から）。割合は集計対象人数に対する 0〜100 */
  buckets: ScaleBucket[];
  /** 最も人数が多い区分（同数なら大きい規模を優先）。集計対象が 0 人なら null */
  topBucket: ScaleBucket | null;
};

/**
 * 登録者数が取得できない（0 以下・数値でない）メンバーを除いて規模別に数える。
 * 割合は集計対象の人数を分母にする。
 */
export function computeOfficeSizeBreakdown(
  subscriberCounts: number[],
): OfficeSizeBreakdown {
  const memberCount = subscriberCounts.length;
  const measured = subscriberCounts.filter((n) => Number.isFinite(n) && n > 0);
  const measuredCount = measured.length;

  const counts = BUCKET_DEFS.map(() => 0);
  for (const v of measured) counts[bucketIndex(v)] += 1;

  const buckets: ScaleBucket[] = BUCKET_DEFS.map((d, i) => ({
    key: d.key,
    label: d.label,
    count: counts[i],
    ratio: measuredCount > 0 ? (counts[i] / measuredCount) * 100 : 0,
  }));

  let topBucket: ScaleBucket | null = null;
  if (measuredCount > 0) {
    for (const b of buckets) {
      if (!topBucket || b.count > topBucket.count) topBucket = b;
    }
  }

  return {
    memberCount,
    measuredCount,
    unknownCount: memberCount - measuredCount,
    buckets,
    topBucket,
  };
}
