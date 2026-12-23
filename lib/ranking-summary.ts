import { getYoutubeSubscriberRanking } from "@/lib/gcs";
import { getGrowthData } from "@/lib/growth-data";

export type RankingSummaryPerson = {
  channelId: string;
  name: string;
};

export type RankingSummaryData = {
  /** データの更新日（YYYYMMDD）。取得できないときは null */
  updatedYmd: string | null;
  /** 登録者数 1 位 */
  topSubscriber: (RankingSummaryPerson & { count: number }) | null;
  /** 今週の増加数 1 位 */
  topGrowth: (RankingSummaryPerson & { growth: number }) | null;
};

export const RANKING_DESCRIPTION_MAX = 120;

type YmdParts = { year: number; month: number; day: number };

function parseYmd(ymd: string | null | undefined): YmdParts | null {
  if (!ymd) return null;
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(ymd);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** `2026年12月21日`。不正な値は null */
export function formatUpdatedDateLong(
  ymd: string | null | undefined,
): string | null {
  const p = parseYmd(ymd);
  return p ? `${p.year}年${p.month}月${p.day}日` : null;
}

/** `12月21日`。不正な値は null */
export function formatUpdatedDateShort(
  ymd: string | null | undefined,
): string | null {
  const p = parseYmd(ymd);
  return p ? `${p.month}月${p.day}日` : null;
}

/** description を 120 字以内に収める */
export function clampDescription(text: string): string {
  const chars = Array.from(text);
  if (chars.length <= RANKING_DESCRIPTION_MAX) return text;
  return `${chars.slice(0, RANKING_DESCRIPTION_MAX - 1).join("")}…`;
}

/**
 * ランキング要約用のデータを取得する。
 * どれかの取得に失敗しても例外は投げず、取れた分だけ返す（日付が無ければ要約は出さない）。
 */
export async function loadRankingSummaryData(): Promise<RankingSummaryData> {
  const [growth, subscribers] = await Promise.all([
    getGrowthData().catch(() => null),
    getYoutubeSubscriberRanking().catch(() => null),
  ]);

  const to = growth?.week.to ?? null;
  const updatedYmd = parseYmd(to) ? to : null;

  let topSubscriber: RankingSummaryData["topSubscriber"] = null;
  if (subscribers) {
    for (const item of subscribers) {
      if (!item.channelId || !item.name) continue;
      if (!(item.youtubeSubscriberCount > 0)) continue;
      if (!topSubscriber || item.youtubeSubscriberCount > topSubscriber.count) {
        topSubscriber = {
          channelId: item.channelId,
          name: item.name,
          count: item.youtubeSubscriberCount,
        };
      }
    }
  }

  let topGrowth: RankingSummaryData["topGrowth"] = null;
  const first = growth?.week.items[0];
  if (first && first.channelId && first.name && first.growth > 0) {
    topGrowth = {
      channelId: first.channelId,
      name: first.name,
      growth: first.growth,
    };
  }

  return { updatedYmd, topSubscriber, topGrowth };
}
