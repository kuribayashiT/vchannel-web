"use client";

import { useEffect, useState } from "react";
import { useFavorites } from "@/hooks/useFavorites";
import { VideoCard } from "@/components/VideoCard";
import type { StreamCardVideo } from "@/lib/stream";
import type { Video } from "@/types";

type Status = "loading" | "error" | "ready";

type FetchResult = { key: string; videos: Video[]; failed: boolean };

export function FavoritesList() {
  const { ids, snapshots, remove, clear, saveSnapshots } = useFavorites();
  // 前回の結果は ids が変わっても保持する（再取得中も表示を続けるため）
  const [result, setResult] = useState<FetchResult | null>(null);

  // 取得対象は追加/削除で変わるため、キーを文字列化して依存にする
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    const ctrl = new AbortController();
    fetch(`/api/videos?ids=${encodeURIComponent(key)}`, { signal: ctrl.signal })
      .then((r) =>
        r.ok ? (r.json() as Promise<Video[]>) : Promise.reject(r.status),
      )
      .then((v) => {
        if (ctrl.signal.aborted) return;
        const videos = Array.isArray(v) ? v : [];
        setResult({ key, videos, failed: false });
        // FAV-1 より前に登録したお気に入りにもチャンネル情報を入れる
        saveSnapshots(videos);
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        console.error(e);
        // 失敗しても前回の videos は残す
        setResult((prev) => ({
          key,
          videos: prev?.videos ?? [],
          failed: true,
        }));
      });
    return () => ctrl.abort();
  }, [key, saveSnapshots]);

  if (ids.length === 0) {
    return (
      <p className="py-16 text-center text-zinc-500">
        お気に入りの動画はありません。
      </p>
    );
  }

  const status: Status =
    !result || result.key !== key
      ? "loading"
      : result.failed
        ? "error"
        : "ready";

  // ids の順に、API の結果 → スナップショットの順で採用する
  const byId = new Map<string, Video>();
  for (const v of result?.videos ?? []) byId.set(v.videoId, v);
  const shown: StreamCardVideo[] = [];
  const missing: string[] = [];
  for (const id of ids) {
    const v: StreamCardVideo | undefined = byId.get(id) ?? snapshots[id];
    if (v) shown.push(v);
    else missing.push(id);
  }

  if (status === "loading" && shown.length === 0) {
    return <p className="py-16 text-center text-zinc-500">読み込み中…</p>;
  }

  const showNotice = status !== "loading" && missing.length > 0;

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          if (window.confirm("お気に入りを全て削除しますか？")) clear();
        }}
        className="mb-4 rounded border border-red-500 px-3 py-1 text-sm text-red-600"
      >
        全て削除
      </button>
      {showNotice && (
        <div className="mb-4 space-y-2">
          {status === "error" && (
            <p className="text-sm text-zinc-500">
              動画の読み込みに失敗しました。
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-sm text-zinc-500">
              {missing.length} 件の動画は情報を取得できませんでした（少し時間をおくと表示されます）
            </p>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `情報を取得できない動画 ${missing.length} 件をお気に入りから削除しますか？`,
                  )
                ) {
                  for (const id of missing) remove(id);
                }
              }}
              className="rounded border border-red-500 px-3 py-1 text-xs text-red-600"
            >
              取得できない動画を削除
            </button>
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((v) => (
          <div key={v.videoId} className="space-y-1">
            <VideoCard v={v} />
            <button
              type="button"
              onClick={() => {
                if (window.confirm("お気に入りから削除しますか？"))
                  remove(v.videoId);
              }}
              className="text-xs text-red-600 underline"
            >
              削除
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
