import type { DebutYear } from "@/lib/debut-data";

/** 一覧に出す最大人数 */
export const MAX_DEBUT_PEERS = 5;

/** この人数未満のときは欄を出さない */
export const MIN_DEBUT_PEERS_TO_SHOW = 3;

export type DebutPeer = {
  channelId: string;
  name: string;
  thumbnail: string;
  office: string;
  subscriberCount: number;
};

/**
 * 同じデビュー年の VTuber を、登録者数の多い順に最大 MAX_DEBUT_PEERS 人返す（本人は除く）。
 * 年のデータが無い場合は空配列。年別データ（DebutYear[]）は取得済みのものを渡す純粋関数。
 */
export function getSameDebutPeers(
  year: number | null | undefined,
  selfChannelId: string,
  debutYears: readonly DebutYear[] | null | undefined,
): DebutPeer[] {
  if (typeof year !== "number" || !Number.isFinite(year)) return [];
  if (!debutYears) return [];
  const entry = debutYears.find((y) => y.year === year);
  if (!entry) return [];
  return entry.members
    .filter((m) => m.channelId !== selfChannelId)
    .sort((a, b) => b.subscriberCount - a.subscriberCount)
    .slice(0, MAX_DEBUT_PEERS)
    .map((m) => ({
      channelId: m.channelId,
      name: m.name,
      thumbnail: m.thumbnail,
      office: m.office,
      subscriberCount: m.subscriberCount,
    }));
}
