"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { StreamCardVideo } from "@/lib/stream";

const KEY = "favorites";
const VIDEOS_KEY = "favoriteVideos";
const EVENT = "vchannel:favorites";
const EMPTY: string[] = [];
const EMPTY_SNAPSHOTS: Record<string, StreamCardVideo> = {};

let cache: { raw: string | null; value: string[] } = {
  raw: null,
  value: EMPTY,
};

let snapshotCache: {
  raw: string | null;
  value: Record<string, StreamCardVideo>;
} = {
  raw: null,
  value: EMPTY_SNAPSHOTS,
};

function read(): string[] {
  const raw = localStorage.getItem(KEY);
  if (raw === cache.raw) return cache.value;
  let value = EMPTY;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      value = parsed.filter((x): x is string => typeof x === "string");
    }
  } catch {
    // 壊れた値は空として扱う
  }
  cache = { raw, value };
  return value;
}

function readSnapshots(): Record<string, StreamCardVideo> {
  const raw = localStorage.getItem(VIDEOS_KEY);
  if (raw === snapshotCache.raw) return snapshotCache.value;
  let value = EMPTY_SNAPSHOTS;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, StreamCardVideo> = {};
      for (const [id, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (
          v &&
          typeof v === "object" &&
          typeof (v as { videoId?: unknown }).videoId === "string" &&
          typeof (v as { title?: unknown }).title === "string"
        ) {
          out[id] = v as StreamCardVideo;
        }
      }
      if (Object.keys(out).length > 0) value = out;
    }
  } catch {
    // 壊れた値は空として扱う
  }
  snapshotCache = { raw, value };
  return value;
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** snaps を渡したときだけ favoriteVideos も書き込む */
function write(next: string[], snaps?: Record<string, StreamCardVideo>) {
  localStorage.setItem(KEY, JSON.stringify(next));
  if (snaps) {
    try {
      localStorage.setItem(VIDEOS_KEY, JSON.stringify(snaps));
    } catch {
      // 容量超過などでもお気に入り本体（favorites）は保持する
    }
  }
  window.dispatchEvent(new Event(EVENT));
}

function withoutSnapshot(
  snaps: Record<string, StreamCardVideo>,
  id: string,
): Record<string, StreamCardVideo> | undefined {
  if (!(id in snaps)) return undefined;
  const copy = { ...snaps };
  delete copy[id];
  return copy;
}

/** お気に入り動画の videoID（localStorage `favorites`）と動画情報（`favoriteVideos`） */
export function useFavorites() {
  const ids = useSyncExternalStore(subscribe, read, () => EMPTY);
  const snapshots = useSyncExternalStore(
    subscribe,
    readSnapshots,
    () => EMPTY_SNAPSHOTS,
  );
  const toggle = useCallback((id: string, video?: StreamCardVideo) => {
    const cur = read();
    const snaps = readSnapshots();
    if (cur.includes(id)) {
      write(
        cur.filter((x) => x !== id),
        withoutSnapshot(snaps, id),
      );
    } else {
      write([...cur, id], video ? { ...snaps, [id]: video } : undefined);
    }
  }, []);
  const remove = useCallback((id: string) => {
    write(
      read().filter((x) => x !== id),
      withoutSnapshot(readSnapshots(), id),
    );
  }, []);
  const clear = useCallback(() => write([], {}), []);
  return { ids, snapshots, toggle, remove, clear };
}

function noopSubscribe() {
  return () => {};
}

/**
 * お気に入り件数の読み取り専用フック。
 * マウント前（SSR・ハイドレーション中）は null を返し、マウント後に件数を返す。
 * 同じタブ内の変更は独自イベント、別タブの変更は storage イベントで反映される。
 */
export function useFavoriteCount(): number | null {
  const ids = useSyncExternalStore(subscribe, read, () => EMPTY);
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  return mounted ? ids.length : null;
}
