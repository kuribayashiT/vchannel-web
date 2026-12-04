import type { Video } from "@/types";
import { normalizeForSearch, parseSearchTerms } from "@/lib/search";

export type StreamTab = "past" | "live" | "today" | "tomorrow" | "later";

export type StreamCardVideo = Pick<
  Video,
  | "videoId"
  | "title"
  | "channelId"
  | "channelTitle"
  | "thumbnail"
  | "comparisonDay"
> &
  Partial<
    Pick<
      Video,
      | "concurrentViewers"
      | "scheduledStartTime"
      | "actualStartTime"
      | "actualEndTime"
    >
  >;

export const STREAM_TABS: { key: StreamTab; label: string; empty: string }[] = [
  { key: "past", label: "過去アーカイブ", empty: "配信済みの動画はありません" },
  { key: "live", label: "配信中", empty: "配信中の動画はありません" },
  { key: "today", label: "今日の配信", empty: "配信予定の動画はありません" },
  { key: "tomorrow", label: "明日の配信", empty: "配信予定の動画はありません" },
  {
    key: "later",
    label: "明日以降の配信",
    empty: "配信予定の動画はありません",
  },
];

const jstDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const jstHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tokyo",
  hour: "2-digit",
  hourCycle: "h23",
});

/** JST の暦日 "YYYY-MM-DD"。不正な日時は null */
export function jstDay(d: Date | string): string | null {
  const date = typeof d === "string" ? new Date(d) : d;
  return Number.isNaN(date.getTime()) ? null : jstDate.format(date);
}

export function jstHourOf(d: string): number | null {
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? null : Number(jstHour.format(date));
}

/** JST 暦日の差（a - b）。"YYYY-MM-DD" 同士 */
function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);
}

/** 今日〜7日後の予定と、新しい順の過去アーカイブ最大60件に絞る */
export function trimStreamVideos(
  all: Video[],
  now: Date = new Date(),
): Video[] {
  const today = jstDay(now);
  if (!today) return [];
  const [year, month, day] = today.split("-").map(Number);
  const lastUpcomingDay = new Date(
    Date.UTC(year, month - 1, day + 7),
  ).toISOString().slice(0, 10);
  const upcoming: Video[] = [];
  const past: Video[] = [];

  for (const video of all) {
    const day = jstDay(video.comparisonDay);
    if (!day) continue;
    if (day >= today && day <= lastUpcomingDay) upcoming.push(video);
    else if (day < today) past.push(video);
  }

  past.sort(
    (a, b) => Date.parse(b.comparisonDay) - Date.parse(a.comparisonDay),
  );
  return [...upcoming, ...past.slice(0, 60)];
}

/**
 * カード表示用に絞り込む。開始時刻の 3 項目（scheduledStartTime / actualStartTime / actualEndTime）は、
 * 値がある場合だけ載せる（空文字は省略して HTML の増加を抑える。actualEndTime は省略 = 未終了）。
 * scheduledStartTime / actualEndTime は相対時刻バッジと「カレンダーに追加」（AddToCalendar）が使う。
 */
export function toStreamCardVideo(video: Video): StreamCardVideo {
  const card: StreamCardVideo = {
    videoId: video.videoId,
    title: video.title,
    channelId: video.channelId,
    channelTitle: video.channelTitle,
    thumbnail: video.thumbnail,
    comparisonDay: video.comparisonDay,
  };
  if (video.scheduledStartTime) {
    card.scheduledStartTime = video.scheduledStartTime;
  }
  if (video.actualStartTime) {
    card.actualStartTime = video.actualStartTime;
  }
  if (video.actualEndTime) {
    card.actualEndTime = video.actualEndTime;
  }
  return card;
}

export function toLiveStreamCardVideo(video: Video): StreamCardVideo {
  return {
    ...toStreamCardVideo(video),
    concurrentViewers: video.concurrentViewers,
  };
}

/**
 * comparisonDay の JST 暦日で今日/明日/以降/過去に振り分ける。
 */
export function categorize(
  v: StreamCardVideo,
  now: Date = new Date(),
): StreamTab[] {
  const tabs: StreamTab[] = [];
  const day = jstDay(v.comparisonDay);
  const today = jstDay(now);
  if (!day || !today) return tabs;
  const diff = dayDiff(day, today);
  if (diff < 0) tabs.push("past");
  else if (diff === 0) tabs.push("today");
  else if (diff === 1) tabs.push("tomorrow");
  else tabs.push("later");
  return tabs;
}

export function groupByTab(
  videos: StreamCardVideo[],
  now: Date = new Date(),
): Record<StreamTab, StreamCardVideo[]> {
  const out: Record<StreamTab, StreamCardVideo[]> = {
    past: [],
    live: [...videos],
    today: [],
    tomorrow: [],
    later: [],
  };
  for (const v of videos) {
    for (const t of categorize(v, now)) out[t].push(v);
  }
  const time = (v: StreamCardVideo) => Date.parse(v.comparisonDay) || 0;
  out.past.sort((a, b) => time(b) - time(a));
  for (const t of ["today", "tomorrow", "later"] as const) {
    out[t].sort((a, b) => time(a) - time(b));
  }
  return out;
}

/** 0〜23 時（JST）の時間帯別グルーピング。動画のある時間帯のみ */
export function groupByHour(
  videos: StreamCardVideo[],
): { hour: number; videos: StreamCardVideo[] }[] {
  const map = new Map<number, StreamCardVideo[]>();
  for (const v of videos) {
    const h = jstHourOf(v.comparisonDay);
    if (h === null) continue;
    map.set(h, [...(map.get(h) ?? []), v]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a - b)
    .map(([hour, vs]) => ({ hour, videos: vs }));
}

/**
 * タイトルとチャンネル名をキーワードで絞り込む（純粋関数。元の配列は変更しない）。
 * - normalizeForSearch() で正規化した語を、title と channelTitle を連結して正規化した文字列に対して部分一致で照合する
 * - 空白区切りの複数語は AND
 * - キーワードが空（空白のみを含む）なら、渡された配列をそのまま返す
 * - 元の並び順を保つ
 */
export function filterStreamsByKeyword<
  T extends { title?: string; channelTitle?: string },
>(items: readonly T[], keyword: string): T[] {
  const terms = parseSearchTerms(keyword);
  if (terms.length === 0) return items as T[];
  return items.filter((item) => {
    const haystack = normalizeForSearch(
      `${item.title ?? ""} ${item.channelTitle ?? ""}`,
    );
    return terms.every((term) => haystack.includes(term));
  });
}

/**
 * 配信中・予定の配列から、指定チャンネルのものだけを返す（純粋関数）。
 * - channelId が一致するものだけを残し、元の並び順を保つ
 * - 元の配列は変更しない
 * - channelId が空文字なら、両方とも空配列
 */
export function pickChannelStreams<T extends { channelId?: string }>(
  live: readonly T[],
  upcoming: readonly T[],
  channelId: string,
): { live: T[]; upcoming: T[] } {
  if (channelId === "") return { live: [], upcoming: [] };
  return {
    live: live.filter((item) => item.channelId === channelId),
    upcoming: upcoming.filter((item) => item.channelId === channelId),
  };
}

/** 配信中タブの並び替えモード */
export type LiveSortMode = "default" | "viewers" | "newest";

/** 同時視聴者数を数値化する。数値化できない値・空・未設定は 0 */
function viewersOf(item: object): number {
  const rec = item as {
    concurrent_viewers?: unknown;
    concurrentViewers?: unknown;
  };
  // 生データ（concurrent_viewers）を優先し、カード用の concurrentViewers も読む
  const raw = rec.concurrent_viewers ?? rec.concurrentViewers;
  if (typeof raw !== "number" && typeof raw !== "string") return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

/** 開始時刻（ミリ秒）。日時が無い・不正なら null */
function startOf(item: { actualStartTime?: string }): number | null {
  const s = item.actualStartTime;
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
}

/**
 * 配信中の動画の並び替え（純粋関数。元の配列は変更しない）。
 * - default: 渡された順序のまま
 * - viewers: 同時視聴者数の降順（数値化できない値は 0 で最後。同数は元の順序）
 * - newest: actualStartTime の新しい順（無い・不正は最後。同時刻は元の順序）
 */
export function sortLiveVideos<
  T extends { concurrent_viewers?: string | number; actualStartTime?: string },
>(items: readonly T[], mode: LiveSortMode): T[] {
  if (mode === "default") return [...items];

  if (mode === "viewers") {
    return items
      .map((item, index) => ({ item, index, key: viewersOf(item) }))
      .sort((a, b) => b.key - a.key || a.index - b.index)
      .map((x) => x.item);
  }

  return items
    .map((item, index) => ({ item, index, key: startOf(item) }))
    .sort((a, b) => {
      if (a.key === null && b.key === null) return a.index - b.index;
      if (a.key === null) return 1;
      if (b.key === null) return -1;
      return b.key - a.key || a.index - b.index;
    })
    .map((x) => x.item);
}
