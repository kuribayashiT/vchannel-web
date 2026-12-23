import { getYoutubeSubscriberRanking } from "@/lib/gcs";
import { formatCompact } from "@/lib/format";
import { getGrowthData } from "@/lib/growth-data";

/** 要約に使う 1 人分のデータ */
export type RankingSummaryEntry = {
  channelId: string;
  name: string;
  /** 現在の登録者数 */
  count: number;
  /** 先週時点の登録者数。取得できないときは null / 未設定 */
  previousCount?: number | null;
};

export type RankingSummaryInput = {
  /** データの更新日（YYYYMMDD） */
  updatedYmd: string | null | undefined;
  /** 登録者数ランキングの候補（内部で多い順に並べ、上位 10 人だけを使う） */
  entries: RankingSummaryEntry[];
};

export type RankingSummaryData = {
  /** データの更新日（YYYYMMDD）。取得できないときは null */
  updatedYmd: string | null;
  /** 要約文。作れないときは null */
  summary: string | null;
};

export const RANKING_DESCRIPTION_MAX = 120;
export const RANKING_SUMMARY_TOP_N = 10;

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
 * 登録者数ランキングの上位 10 人と先週値から要約文を作る純粋関数。
 *
 * - 先週値がある人が 1 人もいない（または増えた人がいない）ときは先週比の文を出さず、
 *   「◯月◯日時点の登録者数1位は◯◯（◯万人）。」だけを返す。
 * - 更新日が不正、または 1 位が決まらないときは null。
 */
export function buildRankingSummaryText(
  input: RankingSummaryInput,
): string | null {
  const date = formatUpdatedDateShort(input.updatedYmd);
  if (!date) return null;

  const top = input.entries
    .filter(
      (e) =>
        !!e.channelId &&
        !!e.name &&
        Number.isFinite(e.count) &&
        e.count > 0,
    )
    .sort((a, b) => b.count - a.count)
    .slice(0, RANKING_SUMMARY_TOP_N);

  const first = top[0];
  if (!first) return null;

  let text = `${date}時点の登録者数1位は${first.name}（${formatCompact(first.count)}人）。`;

  let best: { name: string; diff: number } | null = null;
  for (const e of top) {
    const prev = e.previousCount;
    if (prev === null || prev === undefined || !Number.isFinite(prev)) continue;
    const diff = e.count - prev;
    if (diff > 0 && (!best || diff > best.diff)) {
      best = { name: e.name, diff };
    }
  }
  if (best) {
    text += `先週から最も増えたのは上位${RANKING_SUMMARY_TOP_N}人中${best.name}（+${formatCompact(best.diff)}人）です。`;
  }
  return text;
}

/**
 * ランキング要約用のデータをサーバーで取得して要約文まで作る。
 * 取得に失敗しても例外は投げない（日付や要約が作れなければ null を返し、何も表示しない）。
 */
export async function loadRankingSummaryData(): Promise<RankingSummaryData> {
  try {
    const [growth, subscribers] = await Promise.all([
      getGrowthData().catch(() => null),
      getYoutubeSubscriberRanking().catch(() => null),
    ]);

    const to = growth?.week.to ?? null;
    const updatedYmd = parseYmd(to) ? to : null;
    if (!subscribers) return { updatedYmd, summary: null };

    // 先週値 = 現在値 − 週間の増加数（増加が 0 以下のチャンネルは先週値なし）
    const previous = new Map<string, number>();
    for (const item of growth?.week.items ?? []) {
      const prev = item.current - item.growth;
      if (item.channelId && Number.isFinite(prev) && prev >= 0) {
        previous.set(item.channelId, prev);
      }
    }

    const entries: RankingSummaryEntry[] = subscribers.map((s) => ({
      channelId: s.channelId,
      name: s.name,
      count: s.youtubeSubscriberCount,
      previousCount: previous.get(s.channelId) ?? null,
    }));

    return {
      updatedYmd,
      summary: buildRankingSummaryText({ updatedYmd, entries }),
    };
  } catch {
    return { updatedYmd: null, summary: null };
  }
}
