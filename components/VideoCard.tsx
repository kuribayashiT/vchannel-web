"use client";

import Link from "next/link";
import { MessageSquare, Star } from "lucide-react";
import { AddToCalendar } from "@/components/AddToCalendar";
import { RelativeStartBadge } from "@/components/RelativeStartBadge";
import { SafeImage } from "@/components/SafeImage";
import { useFavorites } from "@/hooks/useFavorites";
import { playVideo } from "@/hooks/usePlayer";
import { formatCompact } from "@/lib/format";
import type { StreamCardVideo } from "@/lib/stream";

const timeFmt = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatTime(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : timeFmt.format(d);
}

/** その配信の話題スレ（タイトルはスレのヘッダーに出るため channel / draft は付けない） */
function buildTopicHref(v: StreamCardVideo): string {
  return `/chat?topic=${encodeURIComponent(`v_${v.videoId}`)}`;
}

/**
 * お気に入りに保存する動画情報。StreamCardVideo のフィールドだけを取り出し、
 * 古い視聴者数を出さないよう concurrentViewers は保存しない。
 */
function toSnapshot(v: StreamCardVideo): StreamCardVideo {
  const snap: StreamCardVideo = {
    videoId: v.videoId,
    title: v.title,
    channelId: v.channelId,
    channelTitle: v.channelTitle,
    thumbnail: v.thumbnail,
    comparisonDay: v.comparisonDay,
  };
  if (v.scheduledStartTime) snap.scheduledStartTime = v.scheduledStartTime;
  if (v.actualStartTime) snap.actualStartTime = v.actualStartTime;
  if (v.actualEndTime) snap.actualEndTime = v.actualEndTime;
  return snap;
}

/**
 * サムネイル・タイトル押下でページ下部のプレーヤーで再生。右上の★でお気に入りを切り替える。
 * リンクの入れ子を避けるため、動画リンクはカード全体に広げ（after:absolute）、
 * チャンネル名の内部リンクだけをその上（relative z-10）に出す。
 * 日時の横に相対時刻バッジ（マウント後にだけ描画。表示するかは getStreamRelativeLabel が判定）。
 * 予定の配信には「カレンダーに追加」を出す（現在時刻の判定は AddToCalendar がマウント後に行う）。
 */
export function VideoCard({
  v,
  live = false,
  showRelative = true,
}: {
  v: StreamCardVideo;
  live?: boolean;
  /** false にすると相対時刻バッジを出さない */
  showRelative?: boolean;
}) {
  const { ids, toggle } = useFavorites();
  const fav = ids.includes(v.videoId);

  // 現在時刻を使わないデータだけの判定（サーバーとクライアントで同じ結果）。
  // 終了済みの過去アーカイブなど、出ないことが分かっているカードには領域を確保しない。
  const mayAddToCalendar =
    !live &&
    !v.actualEndTime &&
    !!v.scheduledStartTime &&
    !Number.isNaN(Date.parse(v.scheduledStartTime));

  return (
    <div className="relative overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm transition-shadow hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900">
      <a
        href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.videoId)}`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          // 修飾キー付きは通常のリンク動作（別タブ）に任せる
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          playVideo(v.videoId);
        }}
        className="block after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-blue-500"
      >
        <SafeImage
          src={v.thumbnail}
          alt=""
          variant="thumbnail"
          loading="lazy"
          referrerPolicy="no-referrer"
          className="aspect-video w-full object-cover"
        />
        <div className="space-y-1 px-3 pt-3">
          {live && (
            <span
              className="inline-block animate-pulse rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white"
              title={`${(v.concurrentViewers ?? 0).toLocaleString()}人が視聴中`}
            >
              <span
                aria-hidden
                className="mr-1 inline-block size-2 rounded-full bg-white"
              />
              配信中 {formatCompact(v.concurrentViewers ?? 0)}人
            </span>
          )}
          <p className="line-clamp-2 text-sm font-medium">{v.title}</p>
        </div>
      </a>
      <div className="space-y-1 px-3 pb-3 pt-1">
        <p className="truncate text-xs text-zinc-500">
          {v.channelId ? (
            <Link
              href={`/vtuber/${encodeURIComponent(v.channelId)}`}
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 hover:text-violet-600 hover:underline dark:hover:text-violet-300"
            >
              {v.channelTitle}
            </Link>
          ) : (
            v.channelTitle
          )}
        </p>
        <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-xs text-zinc-500">{formatTime(v.comparisonDay)}</p>
          {showRelative && (
            <RelativeStartBadge
              video={{
                scheduledStartTime: v.scheduledStartTime,
                actualStartTime: v.actualStartTime,
                actualEndTime: v.actualEndTime,
              }}
              live={live}
            />
          )}
        </div>
      </div>
      {live && (
        <Link
          href={buildTopicHref(v)}
          rel="nofollow"
          className="relative z-10 flex items-center gap-1.5 border-t border-zinc-100 px-3 py-2 text-xs font-medium text-violet-700 hover:bg-violet-50 dark:border-zinc-800 dark:text-violet-300 dark:hover:bg-violet-950/20"
        >
          <MessageSquare size={14} aria-hidden />
          この配信のスレ
        </Link>
      )}
      {mayAddToCalendar && (
        <div className="relative z-10 min-h-9">
          <AddToCalendar
            video={{
              videoId: v.videoId,
              title: v.title,
              channelTitle: v.channelTitle,
              scheduledStartTime: v.scheduledStartTime,
              actualEndTime: v.actualEndTime,
            }}
            live={live}
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => toggle(v.videoId, toSnapshot(v))}
        aria-pressed={fav}
        aria-label={fav ? "お気に入りから削除" : "お気に入りに追加"}
        className="absolute right-2 top-2 z-10 flex size-8 items-center justify-center rounded-full bg-black/60 text-lg text-white"
      >
        <Star size={16} className={fav ? "fill-current" : ""} />
      </button>
    </div>
  );
}
