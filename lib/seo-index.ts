import { cacheLife } from "next/cache";
import { loadVTuberIndex } from "@/lib/server-data";

/** 検索に見せる VTuber 詳細ページの人数（公式チャンネルを除く登録者数の上位） */
export const INDEXABLE_VTUBER_LIMIT = 300;

/** 検索に見せる誕生日・記念日ページの最小人数（その日の人数がこの値以上なら index） */
export const MIN_EVENT_COUNT_FOR_INDEX = 10;

/** その日の誕生日・記念日の人数が、検索に見せる基準を満たすか */
export function isIndexableEventCount(count: number): boolean {
  return count >= MIN_EVENT_COUNT_FOR_INDEX;
}

/**
 * 上位 INDEXABLE_VTUBER_LIMIT 人に入らなくても、検索に見せるチャンネル ID。
 * PM が Search Console の実績（表示・クリックがあるページ）を見て追加する。
 */
export const ALWAYS_INDEX_CHANNEL_IDS: readonly string[] = [];

/**
 * 検索に見せる（index・sitemap に載せる）VTuber の channelId の集合。
 * `officeFlg !== true` の VTuber を登録者数の降順に並べた先頭 N 件
 * ＋ ALWAYS_INDEX_CHANNEL_IDS。
 */
export async function getIndexableVTuberIds(): Promise<Set<string>> {
  "use cache";
  cacheLife("days");
  const { index } = await loadVTuberIndex();
  const top = index
    .filter((item) => item.officeFlg !== true)
    .sort((a, b) => b.subscriberCount - a.subscriberCount)
    .slice(0, INDEXABLE_VTUBER_LIMIT)
    .map((item) => item.channelId);
  return new Set<string>([...top, ...ALWAYS_INDEX_CHANNEL_IDS]);
}
