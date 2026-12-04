"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CalendarPlus } from "lucide-react";
import { buildGoogleCalendarUrl, buildIcsContent } from "@/lib/calendar-link";

const INTERVAL_MS = 60_000;

/** すべてのインスタンスで共有する現在時刻（ミリ秒）。0 は未初期化 */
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

type Props = {
  video: {
    videoId: string;
    title: string;
    channelTitle?: string;
    scheduledStartTime?: string;
    actualEndTime?: string;
  };
  live: boolean;
};

const ITEM_CLASS =
  "flex min-h-9 w-full touch-manipulation items-center px-3 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-900";

export function AddToCalendar({ video, live }: Props) {
  const nowMs = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDetailsElement | null>(null);

  // 開いている間、外側のタップ・Esc で閉じる
  useEffect(() => {
    if (!open) return;
    const close = () => {
      if (ref.current) ref.current.open = false;
    };
    const onPointerDown = (e: PointerEvent) => {
      const el = ref.current;
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (nowMs === null) return null;
  if (live) return null;
  if (typeof video.actualEndTime === "string" && video.actualEndTime.trim() !== "") {
    return null;
  }
  const startIso = video.scheduledStartTime;
  if (typeof startIso !== "string" || startIso.trim() === "") return null;
  const startMs = Date.parse(startIso);
  if (Number.isNaN(startMs) || startMs <= nowMs) return null;

  const input = {
    videoId: video.videoId,
    title: video.title,
    channelTitle: video.channelTitle,
    startIso,
  };
  const googleUrl = buildGoogleCalendarUrl(input);
  if (!googleUrl) return null;

  const closeMenu = () => {
    if (ref.current) ref.current.open = false;
  };

  const downloadIcs = () => {
    const ics = buildIcsContent(input, { now: new Date() });
    closeMenu();
    if (!ics) return;
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vtuber-stream-${video.videoId}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <details
      ref={ref}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="border-t border-zinc-100 dark:border-zinc-800"
    >
      <summary className="flex min-h-9 cursor-pointer touch-manipulation list-none items-center gap-1.5 px-3 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-zinc-900 [&::-webkit-details-marker]:hidden">
        <CalendarPlus size={14} aria-hidden />
        カレンダーに追加
      </summary>
      <div className="flex flex-col border-t border-zinc-100 dark:border-zinc-800">
        <a
          href={googleUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={closeMenu}
          className={ITEM_CLASS}
        >
          Google カレンダー
        </a>
        <button type="button" onClick={downloadIcs} className={ITEM_CLASS}>
          .ics をダウンロード（iPhone・Outlook など）
        </button>
      </div>
    </details>
  );
}
