/**
 * 同じ事務所内の登録者数ランキングから、本人の前後のメンバーを取り出す純粋関数。
 * 現在時刻は使わない。
 */

/** 前後それぞれ何人まで出すか */
export const NEARBY_RANK_SPAN = 2;

export type NearbyRankSource = {
  channelId: string;
  name: string;
  office: string;
  subscriberCount: number;
  officeFlg?: boolean;
};

export type NearbyRankRow = {
  /** 事務所内順位（登録者数が取得できる人だけで数える） */
  rank: number;
  channelId: string;
  name: string;
  subscriberCount: number;
  /** この人の登録者数 − 本人の登録者数（本人は 0） */
  diff: number;
  isSelf: boolean;
};

function hasSubscribers(n: number): boolean {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

/**
 * 同じ事務所の登録者数順で、本人の前 2 人・後ろ 2 人（本人込みで最大 5 行）を返す。
 * 個人勢・事務所名が空・所属が 1 人・本人の登録者数が欠けているときは空配列。
 * 登録者数が欠けている（0 以下・非数）人は除外する。事務所の公式チャンネルも除く。
 */
export function getNearbyInOffice(
  items: readonly NearbyRankSource[],
  selfChannelId: string,
  office: string,
): NearbyRankRow[] {
  const officeName = office.trim();
  if (!officeName || officeName === "個人") return [];

  const sorted = items
    .filter(
      (item) =>
        item.office === office &&
        item.officeFlg !== true &&
        hasSubscribers(item.subscriberCount),
    )
    .sort((a, b) => b.subscriberCount - a.subscriberCount);

  if (sorted.length < 2) return [];
  const selfIndex = sorted.findIndex((item) => item.channelId === selfChannelId);
  if (selfIndex < 0) return [];

  const self = sorted[selfIndex];
  const start = Math.max(0, selfIndex - NEARBY_RANK_SPAN);
  const end = Math.min(sorted.length, selfIndex + NEARBY_RANK_SPAN + 1);

  return sorted.slice(start, end).map((item, i) => ({
    rank: start + i + 1,
    channelId: item.channelId,
    name: item.name,
    subscriberCount: item.subscriberCount,
    diff: item.subscriberCount - self.subscriberCount,
    isSelf: item.channelId === selfChannelId,
  }));
}
