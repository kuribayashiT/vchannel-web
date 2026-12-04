"use client";

import { CalendarClock } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { VideoCard } from "@/components/VideoCard";
import { pickChannelStreams, type StreamCardVideo } from "@/lib/stream";

const REFRESH_INTERVAL_MS = 3 * 60 * 1000;
const RESUME_REFRESH_MS = 60 * 1000;
const MAX_LIVE = 2;
const MAX_UPCOMING = 3;

type StreamsResponse = {
  liveVideos?: unknown;
  allVideos?: unknown;
};

type StreamsState = {
  live: StreamCardVideo[];
  upcoming: StreamCardVideo[];
};

function asCards(value: unknown): StreamCardVideo[] {
  return Array.isArray(value) ? (value as StreamCardVideo[]) : [];
}

export function VTuberUpcomingStreams({ channelId }: { channelId: string }) {
  const [data, setData] = useState<StreamsState | null>(null);
  const lastFetchedAt = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    const load = async () => {
      controller?.abort();
      const ctrl = new AbortController();
      controller = ctrl;
      lastFetchedAt.current = Date.now();
      try {
        const res = await fetch(
          `/api/streams?channelId=${encodeURIComponent(channelId)}`,
          { cache: "no-store", signal: ctrl.signal },
        );
        if (!res.ok) return;
        const json = (await res.json()) as StreamsResponse;
        if (cancelled || ctrl.signal.aborted) return;
        setData({
          live: asCards(json.liveVideos),
          upcoming: asCards(json.allVideos),
        });
      } catch {
        // 取得失敗は何も表示しない（再取得時は直前の表示を維持する）
      }
    };

    const stopTimer = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };
    const startTimer = () => {
      stopTimer();
      timer = setInterval(() => {
        if (document.visibilityState === "visible") void load();
      }, REFRESH_INTERVAL_MS);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") {
        stopTimer();
        return;
      }
      if (Date.now() - lastFetchedAt.current >= RESUME_REFRESH_MS) {
        void load();
      }
      startTimer();
    };

    void load();
    if (document.visibilityState === "visible") startTimer();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      controller?.abort();
      stopTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [channelId]);

  const shown = useMemo(() => {
    if (!data) return null;
    const picked = pickChannelStreams(data.live, data.upcoming, channelId);
    const liveIds = new Set(picked.live.map((v) => v.videoId));
    const time = (v: StreamCardVideo) =>
      Date.parse(v.comparisonDay) || Number.MAX_SAFE_INTEGER;
    const upcoming = picked.upcoming
      .filter((v) => !liveIds.has(v.videoId))
      .sort((a, b) => time(a) - time(b))
      .slice(0, MAX_UPCOMING);
    return { live: picked.live.slice(0, MAX_LIVE), upcoming };
  }, [data, channelId]);

  if (!shown || (shown.live.length === 0 && shown.upcoming.length === 0)) {
    return null;
  }

  return (
    <section aria-label="配信情報" className="mt-6 space-y-6">
      {shown.live.length > 0 && (
        <div>
          <div className="mb-3 flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2 rounded-full bg-red-500 animate-pulse motion-reduce:animate-none"
            />
            <h2 className="text-base font-bold">配信中</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 min-[600px]:grid-cols-2">
            {shown.live.map((v) => (
              <div key={v.videoId} className="min-w-0">
                <VideoCard v={v} live />
              </div>
            ))}
          </div>
        </div>
      )}
      {shown.upcoming.length > 0 && (
        <div>
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-base font-bold">次の配信予定</h2>
            <CalendarClock
              size={16}
              aria-hidden
              className="shrink-0 text-zinc-500 dark:text-zinc-400"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 min-[600px]:grid-cols-2">
            {shown.upcoming.map((v) => (
              <div key={v.videoId} className="min-w-0">
                <VideoCard v={v} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
