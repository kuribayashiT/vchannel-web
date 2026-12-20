import type {
  GrowthPeriod,
  SubscriberGrowthData,
  SubscriberGrowthItem,
  SubscriberGrowthPeriodData,
  SubscriberTransitionMap,
  Video,
  VideoCountRankingItem,
  YoutubeSubscriberRankingItem,
} from "@/types";
import { smallAvatar } from "@/lib/url";

export type RankingTab = "weekly" | "growth" | "rate" | "subscribers" | "videos";

/** タブ列の元になる一覧。伸び率（rate）は週間・月間の 2 タブに展開して表示するためここには含めない */
export const RANKING_TABS: { key: RankingTab; label: string }[] = [
  { key: "weekly", label: "週間同時視聴者数" },
  { key: "growth", label: "登録者 急上昇" },
  { key: "subscribers", label: "YouTube登録者数" },
  { key: "videos", label: "動画本数" },
];

/** 伸び率タブの名前 */
export const RATE_TAB_LABELS: Record<GrowthPeriod, string> = {
  week: "登録者 伸び率（週間）",
  month: "登録者 伸び率（月間）",
};

/** 伸び率ランキングの対象にする最小の登録者数（少数チャンネルが極端な率で上位を占めるのを防ぐ） */
export const RATE_MIN_SUBSCRIBERS = 10_000;

export interface RankingRow {
  channelId: string;
  name: string;
  office: string;
  thumbnail: string;
  value: number;
  unit: string;
  /** 週間ランキングのみ: 配信タイトルと動画 ID */
  sub?: string;
  videoId?: string;
  /** 急上昇ランキングのみ */
  rate?: number;
  spark?: number[];
  /** 登録者数（規模別の絞り込み用。不明なときは未設定） */
  subscribers?: number;
}

/** 伸び率ランキングの 1 行（表示に必要な項目だけ） */
export interface RateRankingRow {
  channelId: string;
  name: string;
  office: string;
  /** 期間末の登録者数 */
  current: number;
  /** 期間内の増加数 */
  growth: number;
  /** 伸び率（%）= 増加数 ÷ 期間開始時の登録者数 × 100 */
  rate: number;
}

export type RankingGrowthPeriod = Pick<
  SubscriberGrowthPeriodData,
  "from" | "to"
> & { items: RankingRow[]; rateItems?: RateRankingRow[] };

export interface RankingPageData {
  weekly: RankingRow[];
  subscribers: RankingRow[];
  videoCounts: RankingRow[];
  growth: Record<"week" | "month", RankingGrowthPeriod> | null;
}

export type RankingOtherData = Pick<
  RankingPageData,
  "subscribers" | "videoCounts" | "growth"
>;

const RANKING_LIMIT = 100;

function topRankingRows<T>(
  items: T[],
  valueOf: (item: T) => number,
  toRow: (item: T) => RankingRow,
): RankingRow[] {
  return [...items]
    .sort((a, b) => valueOf(b) - valueOf(a))
    .slice(0, RANKING_LIMIT)
    .map(toRow);
}

/** channelId → 登録者数 の対応表から、行に登録者数を足す（不明なら項目なし） */
function withSubscribers(
  channelId: string,
  counts: ReadonlyMap<string, number> | undefined,
): { subscribers?: number } {
  const n = counts?.get(channelId);
  return n === undefined ? {} : { subscribers: n };
}

export function toSubscriberRankingRows(
  items: YoutubeSubscriberRankingItem[],
): RankingRow[] {
  return topRankingRows(
    items,
    (item) => item.youtubeSubscriberCount,
    (i) => ({
      channelId: i.channelId,
      name: i.name,
      office: i.office,
      thumbnail: smallAvatar(i.channelThumbnail),
      value: i.youtubeSubscriberCount,
      unit: "人",
      subscribers: i.youtubeSubscriberCount,
    }),
  );
}

export function toVideoCountRankingRows(
  items: VideoCountRankingItem[],
  subscriberCounts?: ReadonlyMap<string, number>,
): RankingRow[] {
  return topRankingRows(
    items,
    (item) => item.videoCount,
    (i) => ({
      channelId: i.channelId,
      name: i.name,
      office: i.office,
      thumbnail: smallAvatar(i.channelThumbnail),
      value: i.videoCount,
      unit: "本",
      ...withSubscribers(i.channelId, subscriberCounts),
    }),
  );
}

export function toWeeklyRankingRows(
  videos: Video[],
  subscriberCounts?: ReadonlyMap<string, number>,
): RankingRow[] {
  return topRankingRows(
    videos,
    (video) => video.concurrentViewers,
    (v) => ({
      channelId: v.channelId,
      name: v.channelTitle,
      office: v.office,
      thumbnail: smallAvatar(v.channelThumbnail),
      value: v.concurrentViewers,
      unit: "人",
      sub: v.title,
      videoId: v.videoId,
      ...withSubscribers(v.channelId, subscriberCounts),
    }),
  );
}

const md = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "2-digit",
  day: "2-digit",
});

/** `MM/dd 〜 MM/ddの同時視聴者数`（今日から 6 日前〜今日、JST） */
export function weeklyHeading(now: Date): string {
  const from = new Date(now.getTime() - 6 * 86_400_000);
  return `${md.format(from)} 〜 ${md.format(now)}の同時視聴者数`;
}

// ---------- 登録者 急上昇 ----------

const DAY_MS = 86_400_000;
const STALE_DAYS = 2;
const MONTH_MIN_SPAN_DAYS = 21;
const MAX_MONTH_BASELINE_GAP_DAYS = 7;

function ymdToMs(ymd: string): number {
  return Date.UTC(
    Number(ymd.slice(0, 4)),
    Number(ymd.slice(4, 6)) - 1,
    Number(ymd.slice(6, 8)),
  );
}

function msToYmd(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}`;
}

function isValidYmd(ymd: string): boolean {
  if (!/^\d{8}$/.test(ymd)) return false;
  return msToYmd(ymdToMs(ymd)) === ymd;
}

function byGrowth(a: SubscriberGrowthItem, b: SubscriberGrowthItem): number {
  return b.growth - a.growth || b.rate - a.rate || b.current - a.current;
}

/**
 * 推移データから期間別の増加数ランキングを作る（サーバー側で実行する純粋関数）。
 * YouTube の登録者数は概数のため増加数 0 以下は除外する。
 */
export function buildGrowthItems(
  transitions: SubscriberTransitionMap,
  master: YoutubeSubscriberRankingItem[],
): SubscriberGrowthData {
  const info = new Map(master.map((m) => [m.channelId, m]));

  let latest = "";
  for (const points of Object.values(transitions)) {
    const last = points[points.length - 1]?.date ?? "";
    if (last > latest) latest = last;
  }
  if (!latest) {
    const empty = { from: "", to: "", items: [] };
    return { week: empty, month: empty };
  }
  const latestMs = ymdToMs(latest);
  const weekBase = msToYmd(latestMs - 7 * DAY_MS);

  const week: SubscriberGrowthItem[] = [];
  const month: SubscriberGrowthItem[] = [];
  let monthFrom = latest;

  for (const [channelId, points] of Object.entries(transitions)) {
    const meta = info.get(channelId);
    const end = points[points.length - 1];
    if (!meta || !end) continue;
    if (latestMs - ymdToMs(end.date) >= STALE_DAYS * DAY_MS) continue;

    const make = (baseIdx: number): SubscriberGrowthItem | null => {
      const base = points[baseIdx];
      const growth = end.count - base.count;
      if (growth <= 0) return null;
      return {
        channelId,
        name: meta.name,
        office: meta.office,
        thumbnail: meta.channelThumbnail,
        current: end.count,
        growth,
        rate: base.count > 0 ? (growth / base.count) * 100 : 0,
        spark: points.slice(baseIdx).map((p) => p.count),
      };
    };

    // 欠損日があるため「N 件前」ではなく日付で基準点を探す
    let weekIdx = -1;
    for (let i = points.length - 1; i >= 0; i--) {
      if (points[i].date <= weekBase) {
        weekIdx = i;
        break;
      }
    }
    if (weekIdx >= 0) {
      const item = make(weekIdx);
      if (item) week.push(item);
    }

    if (latestMs - ymdToMs(points[0].date) >= MONTH_MIN_SPAN_DAYS * DAY_MS) {
      const item = make(0);
      if (item) {
        month.push(item);
        if (points[0].date < monthFrom) monthFrom = points[0].date;
      }
    }
  }

  week.sort(byGrowth);
  month.sort(byGrowth);

  const w: SubscriberGrowthPeriodData = {
    from: weekBase,
    to: latest,
    items: week,
  };
  const m: SubscriberGrowthPeriodData = {
    from: monthFrom,
    to: latest,
    items: month,
  };
  return { week: w, month: m };
}

/**
 * 指定した暦月の登録者増加を集計する。
 * 基準は月初より前の最新の点。無いチャンネルは、その月の最初の点を基準にする
 * （その月に 2 点以上あり、基準の日付が終わりの点より前であること）。
 */
export function buildCalendarMonthGrowth(
  transitions: SubscriberTransitionMap,
  master: YoutubeSubscriberRankingItem[],
  month: string,
  throughDate: string,
): SubscriberGrowthPeriodData {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match || !isValidYmd(throughDate)) {
    throw new Error(`Invalid calendar month growth range: ${month}`);
  }

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (
    monthNumber < 1 ||
    monthNumber > 12 ||
    throughDate < `${match[1]}${match[2]}01`
  ) {
    throw new Error(`Invalid calendar month growth range: ${month}`);
  }

  const monthStart = `${match[1]}${match[2]}01`;
  const monthEnd = `${match[1]}${match[2]}${String(
    new Date(Date.UTC(year, monthNumber, 0)).getUTCDate(),
  ).padStart(2, "0")}`;
  const endDate =
    throughDate.slice(0, 6) === `${match[1]}${match[2]}` &&
    throughDate < monthEnd
      ? throughDate
      : monthEnd;
  const info = new Map(master.map((item) => [item.channelId, item]));
  const items: SubscriberGrowthItem[] = [];
  let latest = "";
  let usedPreMonthBase = false;
  let earliestBase = "";

  for (const [channelId, points] of Object.entries(transitions)) {
    const meta = info.get(channelId);
    if (!meta) continue;

    let baseIndex = -1;
    let firstIndex = -1;
    let endIndex = -1;
    for (let i = 0; i < points.length; i += 1) {
      const date = points[i].date;
      if (date < monthStart) baseIndex = i;
      else if (date <= endDate) {
        if (firstIndex < 0) firstIndex = i;
        endIndex = i;
        if (date > latest) latest = date;
      }
    }
    if (endIndex < 0) continue;

    const end = points[endIndex];
    const hasPreMonthBase = baseIndex >= 0;
    let startIndex: number;
    if (hasPreMonthBase) {
      if (
        ymdToMs(monthStart) - ymdToMs(points[baseIndex].date) >
        MAX_MONTH_BASELINE_GAP_DAYS * DAY_MS
      ) {
        continue;
      }
      startIndex = baseIndex;
    } else {
      if (firstIndex < 0 || firstIndex >= endIndex) continue;
      if (points[firstIndex].date >= end.date) continue;
      startIndex = firstIndex;
    }

    const base = points[startIndex];
    const growth = end.count - base.count;
    if (growth <= 0) continue;

    items.push({
      channelId,
      name: meta.name,
      office: meta.office,
      thumbnail: meta.channelThumbnail,
      current: end.count,
      growth,
      rate: base.count > 0 ? (growth / base.count) * 100 : 0,
      spark: points.slice(startIndex, endIndex + 1).map((point) => point.count),
    });
    if (hasPreMonthBase) usedPreMonthBase = true;
    if (!earliestBase || base.date < earliestBase) earliestBase = base.date;
  }

  items.sort(byGrowth);
  return {
    from: usedPreMonthBase || !earliestBase ? monthStart : earliestBase,
    to: latest,
    items,
  };
}

/**
 * 伸び率ランキングの行を作る（サーバー側）。
 * 伸び率 = 増加数 ÷ 期間開始時の登録者数 × 100（SubscriberGrowthItem.rate）。
 * 登録者が 1 万人未満のチャンネルは除外し、伸び率の高い順に最大 100 件。
 */
export function toRateRankingRows(
  items: SubscriberGrowthItem[],
): RateRankingRow[] {
  return items
    .filter(
      (item) =>
        item.current >= RATE_MIN_SUBSCRIBERS &&
        item.growth > 0 &&
        Number.isFinite(item.rate),
    )
    .sort(
      (a, b) => b.rate - a.rate || b.growth - a.growth || b.current - a.current,
    )
    .slice(0, RANKING_LIMIT)
    .map((item) => ({
      channelId: item.channelId,
      name: item.name,
      office: item.office,
      current: item.current,
      growth: item.growth,
      rate: item.rate,
    }));
}

/** サーバーで並び替え済みのため順序は保つ。増加数の上位 100 件と、伸び率の上位 100 件を作る */
export function toGrowthRankingPeriod(
  period: SubscriberGrowthPeriodData,
): RankingGrowthPeriod {
  return {
    from: period.from,
    to: period.to,
    items: topRankingRows(
      period.items,
      (item: SubscriberGrowthItem) => item.growth,
      (item) => ({
        channelId: item.channelId,
        name: item.name,
        office: item.office,
        thumbnail: smallAvatar(item.thumbnail),
        value: item.growth,
        unit: "人",
        rate: item.rate,
        spark: item.spark,
        subscribers: item.current,
      }),
    ),
    rateItems: toRateRankingRows(period.items),
  };
}

/** `MM/dd 〜 MM/dd の登録者増加数` */
export function growthHeading(from: string, to: string): string {
  const f = (ymd: string) => `${ymd.slice(4, 6)}/${ymd.slice(6, 8)}`;
  return `${f(from)} 〜 ${f(to)} の登録者増加数`;
}
