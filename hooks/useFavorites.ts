"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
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

/** 保存用に StreamCardVideo のフィールドだけを取り出す（concurrentViewers は保存しない） */
function pickSnapshot(v: StreamCardVideo): StreamCardVideo {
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
  /**
   * ids に含まれ、まだ favoriteVideos に無い動画だけを追記する。
   * 既存の値は上書きしない。追記が 0 件なら書き込まずイベントも出さない。
   */
  const saveSnapshots = useCallback((videos: StreamCardVideo[]) => {
    const cur = read();
    const snaps = readSnapshots();
    const idSet = new Set(cur);
    const additions: Record<string, StreamCardVideo> = {};
    let count = 0;
    for (const v of videos) {
      const id = v.videoId;
      if (typeof id !== "string" || typeof v.title !== "string") continue;
      if (!idSet.has(id) || id in snaps || id in additions) continue;
      additions[id] = pickSnapshot(v);
      count += 1;
    }
    if (count === 0) return;
    try {
      localStorage.setItem(
        VIDEOS_KEY,
        JSON.stringify({ ...snaps, ...additions }),
      );
    } catch {
      // 容量超過などでは何もしない
      return;
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return { ids, snapshots, toggle, remove, clear, saveSnapshots };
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

const EMPTY_CHANNEL_IDS: Set<string> = new Set();

/**
 * お気に入り動画のチャンネル ID（= お気に入り VTuber とみなす）の読み取り専用フック。
 * ids に含まれる ID の favoriteVideos[id].channelId（空文字は除く）の Set を返す。
 * マウント前（SSR・ハイドレーション中）は空の Set を返す。
 */
export function useFavoriteChannelIds(): Set<string> {
  const ids = useSyncExternalStore(subscribe, read, () => EMPTY);
  const snapshots = useSyncExternalStore(
    subscribe,
    readSnapshots,
    () => EMPTY_SNAPSHOTS,
  );
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  return useMemo(() => {
    if (!mounted) return EMPTY_CHANNEL_IDS;
    const out = new Set<string>();
    for (const id of ids) {
      const channelId = snapshots[id]?.channelId;
      if (typeof channelId === "string" && channelId !== "") out.add(channelId);
    }
    return out;
  }, [ids, snapshots, mounted]);
}
