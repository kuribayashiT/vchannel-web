import type { Video } from "@/types";

export type RecentActivitySummary = {
  count30d: number;
  liveCount30d: number;
  latestAt: Date | null;
  latestTitle: string | null;
};

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 30;

function validTime(value: string | undefined | null): number | null {
  if (!value || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * 動画の日時。actualStartTime → publishedAt → scheduledStartTime の順で
 * 最初に有効なものを使う。
 */
function activityTime(video: Video): number | null {
  return (
    validTime(video.actualStartTime) ??
    validTime(video.publishedAt) ??
    validTime(video.scheduledStartTime)
  );
}

/**
 * 直近 30 日の活動のまとめ（純粋関数。現在時刻は引数 now で受け取る）。
 * 未来の日時（配信予定など）は数えない。
 */
export function summarizeRecentActivity(
  videos: Video[],
  now: Date,
): RecentActivitySummary {
  const nowMs = now.getTime();
  const since = nowMs - WINDOW_DAYS * DAY_MS;

  let count30d = 0;
  let liveCount30d = 0;
  let latestMs: number | null = null;
  let latestTitle: string | null = null;

  for (const video of videos) {
    const t = activityTime(video);
    if (t === null || t > nowMs) continue;

    if (latestMs === null || t > latestMs) {
      latestMs = t;
      latestTitle = video.title?.trim() ? video.title.trim() : null;
    }

    if (t >= since) {
      count30d += 1;
      if (validTime(video.actualStartTime) !== null) liveCount30d += 1;
    }
  }

  return {
    count30d,
    liveCount30d,
    latestAt: latestMs === null ? null : new Date(latestMs),
    latestTitle,
  };
}
