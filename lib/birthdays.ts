import { cacheLife } from "next/cache";
import { getVTuberIndexRaw, normalizeVTuber } from "@/lib/gcs";

/** 同じ誕生月の仲間として出す最大人数 */
export const MAX_BIRTH_MONTH_PEERS = 5;

export type BirthMonthPeer = {
  channelId: string;
  name: string;
  subscriberCount: number;
};

export type BirthMonthData = {
  month: number;
  /** その月生まれの人数（本人を含む） */
  total: number;
  /** 登録者数の多い順（本人は除く） */
  peers: BirthMonthPeer[];
};

/**
 * `05-15` / `5/15` / `5月15日` / `2000-05-15` などから月（1〜12）を取り出す。
 * 読めない値は null。
 */
export function parseBirthMonth(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  const m =
    /^(?:\d{4}[-/.])?(\d{1,2})\s*[-/.]\s*(\d{1,2})$/.exec(text) ??
    /^(?:\d{4}年)?\s*(\d{1,2})月\s*(\d{1,2})日?$/.exec(text);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return month;
}

function readBirthday(...sources: unknown[]): unknown {
  for (const source of sources) {
    if (typeof source === "object" && source !== null) {
      const b = (source as { birthday?: unknown }).birthday;
      if (b !== undefined && b !== null && b !== "") return b;
    }
  }
  return undefined;
}

/**
 * 同じ誕生月の VTuber（公式チャンネルを除く）の人数と、
 * 登録者数の多い上位 5 人（本人を除く）を返す。
 */
export async function getBirthMonthPeers(
  month: number,
  selfChannelId: string,
): Promise<BirthMonthData> {
  "use cache";
  cacheLife("hours");
  const raw = await getVTuberIndexRaw();

  const seen = new Set<string>();
  const others: BirthMonthPeer[] = [];

  for (const list of Object.values(raw)) {
    for (const item of list) {
      const v = normalizeVTuber(item);
      if (!v.channelId || v.officeFlg) continue;
      if (v.channelId === selfChannelId) continue;
      if (seen.has(v.channelId)) continue;
      const birthMonth = parseBirthMonth(readBirthday(v, item));
      if (birthMonth !== month) continue;
      seen.add(v.channelId);
      others.push({
        channelId: v.channelId,
        name: v.name,
        subscriberCount: Number(v.subscriberCount) || 0,
      });
    }
  }

  others.sort((a, b) => b.subscriberCount - a.subscriberCount);

  return {
    month,
    // 本人は必ず数える
    total: others.length + 1,
    peers: others.slice(0, MAX_BIRTH_MONTH_PEERS),
  };
}
