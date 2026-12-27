import type { VTuberIndexItem } from "@/types";

export type SizeBandKey = "m100" | "m50" | "m10" | "m1" | "under1";

type SizeBandDef = {
  key: SizeBandKey;
  label: string;
  /** 下限（含む） */
  min: number;
  /** 上限（含まない）。null は上限なし */
  max: number | null;
};

/** 登録者数の規模区分（大きい順） */
export const SIZE_BANDS: readonly SizeBandDef[] = [
  { key: "m100", label: "100万人以上", min: 1_000_000, max: null },
  { key: "m50", label: "50万〜100万人未満", min: 500_000, max: 1_000_000 },
  { key: "m10", label: "10万〜50万人未満", min: 100_000, max: 500_000 },
  { key: "m1", label: "1万〜10万人未満", min: 10_000, max: 100_000 },
  { key: "under1", label: "1万人未満", min: 0, max: 10_000 },
];

export type SizeBandTopMember = {
  channelId: string;
  name: string;
  subscriberCount: number;
};

export type SizeBandRow = {
  key: SizeBandKey;
  label: string;
  count: number;
  /** 全体に占める割合（%）。小数第1位に丸め済み */
  percent: number;
  /** 登録者数の多い順の上位メンバー */
  top: SizeBandTopMember[];
};

export type SizeBandSummaryData = {
  total: number;
  rows: SizeBandRow[];
};

export function getSizeBandKey(subscriberCount: number): SizeBandKey {
  const n = Number.isFinite(subscriberCount) ? subscriberCount : 0;
  for (const band of SIZE_BANDS) {
    if (n >= band.min && (band.max === null || n < band.max)) return band.key;
  }
  return "under1";
}

/**
 * 登録者数から 5 区分の人数・割合・上位メンバーを数える（純粋関数）。
 * 事務所公式チャンネル（officeFlg）は個人の VTuber ではないため除く。
 */
export function computeSizeBandSummary(
  items: readonly Pick<
    VTuberIndexItem,
    "channelId" | "name" | "subscriberCount" | "officeFlg"
  >[],
  topN = 3,
): SizeBandSummaryData {
  const targets = items.filter((item) => item.officeFlg !== true && item.channelId);
  const total = targets.length;

  const buckets = new Map<SizeBandKey, SizeBandTopMember[]>();
  for (const band of SIZE_BANDS) buckets.set(band.key, []);

  for (const item of targets) {
    const count = Number.isFinite(item.subscriberCount) ? item.subscriberCount : 0;
    buckets.get(getSizeBandKey(count))?.push({
      channelId: item.channelId,
      name: item.name,
      subscriberCount: count,
    });
  }

  const rows: SizeBandRow[] = SIZE_BANDS.map((band) => {
    const members = buckets.get(band.key) ?? [];
    const sorted = [...members].sort(
      (a, b) => b.subscriberCount - a.subscriberCount,
    );
    return {
      key: band.key,
      label: band.label,
      count: members.length,
      percent: total > 0 ? Math.round((members.length / total) * 1000) / 10 : 0,
      top: sorted.slice(0, Math.max(0, topN)),
    };
  });

  return { total, rows };
}
