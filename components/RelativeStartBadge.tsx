"use client";

import { useSyncExternalStore } from "react";
import { Clock } from "lucide-react";
import {
  getStreamRelativeLabel,
  type RelativeTimeVideo,
} from "@/lib/relative-time";

const INTERVAL_MS = 60_000;

/** すべてのバッジで共有する現在時刻（ミリ秒）。0 は未初期化 */
let current = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function emit() {
  listeners.forEach((l) => l());
}

function tick() {
  if (document.visibilityState === "hidden") return;
  current = Date.now();
  emit();
}

function onVisibilityChange() {
  if (document.visibilityState === "visible") tick();
}

function subscribe(cb: () => void): () => void {
  if (listeners.size === 0) {
    // 最初の購読者: 時刻を最新にしてタイマーを開始する
    current = Date.now();
    timer = setInterval(tick, INTERVAL_MS);
    document.addEventListener("visibilitychange", onVisibilityChange);
  }
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0) {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  };
}

function getSnapshot(): number | null {
  if (current === 0) current = Date.now();
  return current;
}

/** サーバー・ハイドレーション時は null（マウント後にだけ描画する） */
function getServerSnapshot(): number | null {
  return null;
}

const BASE =
  "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 tabular-nums whitespace-nowrap";

const TONE_CLASS = {
  soon: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  live: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  normal: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
} as const;

export function RelativeStartBadge({
  video,
  live,
}: {
  video: RelativeTimeVideo;
  live: boolean;
}) {
  const nowMs = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  if (nowMs === null) return null;

  const label = getStreamRelativeLabel(video, live, new Date(nowMs));
  if (!label) return null;

  return (
    <span className={`${BASE} ${TONE_CLASS[label.tone]}`}>
      {label.tone === "soon" && (
        <Clock size={11} aria-hidden className="mr-1 shrink-0" />
      )}
      {label.text}
    </span>
  );
}
