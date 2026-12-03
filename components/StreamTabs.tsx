"use client";

import { ArrowDownWideNarrow, RotateCw, Search, X } from "lucide-react";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { PullToRefresh } from "@/components/PullToRefresh";
import { useSelectedChannels } from "@/hooks/useSelection";
import { usePlayingVideo } from "@/hooks/usePlayer";
import {
  STREAM_TABS,
  filterStreamsByKeyword,
  groupByHour,
  groupByTab,
  sortLiveVideos,
  type LiveSortMode,
  type StreamCardVideo,
  type StreamTab,
} from "@/lib/stream";
import { VideoCard } from "@/components/VideoCard";

function Grid({
  videos,
  live,
}: {
  videos: StreamCardVideo[];
  live: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {videos.map((v) => (
        <VideoCard key={v.videoId} v={v} live={live} />
      ))}
    </div>
  );
}

type StreamData = {
  liveVideos: StreamCardVideo[];
  allVideos: StreamCardVideo[];
};

const updatedAtFmt = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  hour: "2-digit",
  minute: "2-digit",
});

/** 件数バッジを付けないタブ（サーバーで最大 60 件に絞っており件数が実態を表さないため） */
const NO_COUNT_TABS: ReadonlySet<StreamTab> = new Set<StreamTab>(["past"]);

const LIVE_SORT_OPTIONS: { mode: LiveSortMode; label: string }[] = [
  { mode: "default", label: "おすすめ" },
  { mode: "viewers", label: "視聴者数順" },
  { mode: "newest", label: "開始が新しい順" },
];

function formatBadgeCount(count: number): string {
  return count >= 100 ? "99+" : String(count);
}

export function StreamTabs() {
  const [data, setData] = useState<StreamData | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  // 検索欄にフォーカスがある間は引っ張って更新を発火させない
  const [searchFocused, setSearchFocused] = useState(false);
  const playingVideoId = usePlayingVideo();
  const lastLoadedAtRef = useRef<number>(0);
  const hasDataRef = useRef(false);
  const refreshingRef = useRef(false);
  const clearRefreshFailedTimer = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    try {
      const response = await fetch("/api/streams", { cache: "no-store" });
      if (!response.ok) throw new Error("Stream data request failed");
      const nextData = (await response.json()) as StreamData;
      setData(nextData);
      hasDataRef.current = true;
      setFailed(false);
      setRefreshFailed(false);
      if (clearRefreshFailedTimer.current !== null) {
        window.clearTimeout(clearRefreshFailedTimer.current);
        clearRefreshFailedTimer.current = null;
      }
      const now = Date.now();
      lastLoadedAtRef.current = now;
      setUpdatedAt(new Date(now));
    } catch {
      setRefreshFailed(true);
      if (clearRefreshFailedTimer.current !== null) {
        window.clearTimeout(clearRefreshFailedTimer.current);
      }
      clearRefreshFailedTimer.current = window.setTimeout(() => {
        setRefreshFailed(false);
        clearRefreshFailedTimer.current = null;
      }, 4000);
      setFailed((prev) => prev || !hasDataRef.current);
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      const elapsed = Date.now() - lastLoadedAtRef.current;
      if (elapsed >= 60_000) void load();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      void load();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pageshow", onPageShow);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void load();
    }, 180_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pageshow", onPageShow);
      window.clearInterval(intervalId);
    };
  }, [load]);

  useEffect(() => {
    return () => {
      if (clearRefreshFailedTimer.current !== null) {
        window.clearTimeout(clearRefreshFailedTimer.current);
      }
    };
  }, []);

  if (failed) {
    return (
      <p className="py-16 text-center text-zinc-500">
        動画の読み込みに失敗しました。
      </p>
    );
  }
  if (!data) {
    return (
      <p className="py-16 text-center text-zinc-500">配信予定を読み込み中…</p>
    );
  }
  return (
    <>
      <StreamTabsInner
        liveVideos={data.liveVideos}
        allVideos={data.allVideos}
        refreshing={refreshing}
        updatedAt={updatedAt}
        refreshFailed={refreshFailed}
        onRefresh={load}
        onSearchFocusChange={setSearchFocused}
      />
      <PullToRefresh
        disabled={playingVideoId !== null || searchFocused}
        refreshing={refreshing}
        onRefresh={load}
      />
    </>
  );
}

function StreamTabsInner({
  liveVideos,
  allVideos,
  refreshing,
  updatedAt,
  refreshFailed,
  onRefresh,
  onSearchFocusChange,
}: {
  liveVideos: StreamCardVideo[];
  allVideos: StreamCardVideo[];
  refreshing: boolean;
  updatedAt: Date | null;
  refreshFailed: boolean;
  onRefresh: () => Promise<void>;
  onSearchFocusChange: (focused: boolean) => void;
}) {
  const [tab, setTab] = useState<StreamTab>("live");
  // 保存しない。load() の再実行では変わらず、タブを切り替えても維持する
  const [liveSort, setLiveSort] = useState<LiveSortMode>("default");
  // 保存しない。5 つのサブタブで共通。load() の再実行でも消えない
  const [keyword, setKeyword] = useState("");
  const deferredKeyword = useDeferredValue(keyword);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const { channelIds } = useSelectedChannels();

  // 選択チャンネルでの絞り込み → サブタブの抽出条件
  const groups = useMemo(() => {
    const filterBySelection = (list: StreamCardVideo[]) =>
      channelIds.length === 0
        ? list
        : list.filter((v) => channelIds.includes(v.channelId));
    const grouped = groupByTab(filterBySelection(allVideos));
    grouped.live = filterBySelection(liveVideos);
    return grouped;
  }, [allVideos, channelIds, liveVideos]);

  // 最後にキーワードで絞り込む（取得済みの配列に適用。再 fetch はしない）
  const filtered = useMemo(
    () => ({
      past: filterStreamsByKeyword(groups.past, deferredKeyword),
      live: filterStreamsByKeyword(groups.live, deferredKeyword),
      today: filterStreamsByKeyword(groups.today, deferredKeyword),
      tomorrow: filterStreamsByKeyword(groups.tomorrow, deferredKeyword),
      later: filterStreamsByKeyword(groups.later, deferredKeyword),
    }),
    [groups, deferredKeyword],
  );

  // キーワードで絞った結果に並び替えを適用する
  const sortedLive = useMemo(
    () => sortLiveVideos(filtered.live, liveSort),
    [filtered.live, liveSort],
  );

  const current = STREAM_TABS.find((t) => t.key === tab)!;
  const list = tab === "live" ? sortedLive : filtered[tab];
  const showSortChips = tab === "live" && groups.live.length >= 2;
  const updatedLabel = refreshFailed
    ? "更新に失敗しました"
    : updatedAt
      ? `${updatedAtFmt.format(updatedAt)} 更新`
      : "更新";

  const activeKeyword = deferredKeyword.trim();
  const searching = activeKeyword.length > 0;
  const currentHits = filtered[tab].length;
  const otherHits = STREAM_TABS.reduce(
    (sum, t) => (t.key === tab ? sum : sum + filtered[t.key].length),
    0,
  );

  const clearKeyword = () => {
    setKeyword("");
    searchInputRef.current?.focus();
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <div role="tablist" className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
          {STREAM_TABS.map((t) => {
            const selected = t.key === tab;
            const hasCount = !NO_COUNT_TABS.has(t.key);
            const count = hasCount ? groups[t.key].length : 0;
            const empty = hasCount && count === 0;
            const showLiveDot = t.key === "live" && count > 0;
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={selected}
                aria-label={hasCount ? `${t.label} ${count}件` : undefined}
                onClick={() => setTab(t.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm ${
                  selected
                    ? "bg-blue-600 text-white"
                    : `bg-zinc-200 dark:bg-zinc-800 ${
                        empty ? "text-zinc-400 dark:text-zinc-500" : ""
                      }`
                }`}
              >
                {showLiveDot && (
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 animate-pulse rounded-full bg-red-500 motion-reduce:animate-none"
                  />
                )}
                <span>{t.label}</span>
                {hasCount && count > 0 && (
                  <span
                    aria-hidden="true"
                    className={`shrink-0 whitespace-nowrap rounded-full px-1.5 text-[10px] font-semibold leading-4 tabular-nums ${
                      selected
                        ? "bg-white/20 text-white"
                        : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                    }`}
                  >
                    {formatBadgeCount(count)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => {
            void onRefresh();
          }}
          disabled={refreshing}
          aria-label="配信一覧を更新"
          className="shrink-0 rounded-full bg-zinc-100 px-3 py-2 text-xs text-zinc-600 transition-colors disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-300"
        >
          <span className="flex min-h-11 items-center gap-1.5">
            <RotateCw
              size={16}
              className={refreshing ? "animate-spin motion-reduce:animate-none" : ""}
            />
            <span className="hidden text-[11px] sm:inline">{updatedLabel}</span>
          </span>
        </button>
      </div>
      <div className="mb-4 min-w-0">
        <div className="relative">
          <Search
            size={16}
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && keyword !== "") {
                e.preventDefault();
                setKeyword("");
              }
            }}
            onFocus={() => onSearchFocusChange(true)}
            onBlur={() => onSearchFocusChange(false)}
            placeholder="タイトル・チャンネル名で探す"
            aria-label="配信をキーワードで探す"
            autoComplete="off"
            enterKeyHint="search"
            className="h-10 w-full min-w-0 appearance-none rounded-full border border-zinc-200 bg-white pl-9 pr-10 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/30 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
          />
          {keyword !== "" && (
            <button
              type="button"
              onClick={clearKeyword}
              aria-label="キーワードをクリア"
              className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <X size={16} aria-hidden />
            </button>
          )}
        </div>
        {searching && (
          <p
            aria-live="polite"
            className="mt-1.5 text-xs text-zinc-500"
          >
            現在のタブ {currentHits}件 / 他のタブ {otherHits}件
          </p>
        )}
        {tab === "past" && (
          <p className="mt-1 text-xs text-zinc-400">
            過去アーカイブは直近の最大60件が対象です
          </p>
        )}
      </div>
      {showSortChips && (
        <div
          role="group"
          aria-label="並び替え"
          className="mb-4 flex min-w-0 items-center gap-2 overflow-x-auto"
        >
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-zinc-500">
            <ArrowDownWideNarrow size={12} aria-hidden />
            並び替え
          </span>
          {LIVE_SORT_OPTIONS.map((o) => {
            const selected = liveSort === o.mode;
            return (
              <button
                key={o.mode}
                type="button"
                aria-pressed={selected}
                onClick={() => setLiveSort(o.mode)}
                className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs ${
                  selected
                    ? "border-violet-600 bg-violet-600 text-white"
                    : "border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
                }`}
              >
                {o.label}
              </button>
            );
          })}
        </div>
      )}
      {list.length === 0 ? (
        searching ? (
          otherHits > 0 ? (
            <p className="py-16 text-center text-zinc-500">
              「{activeKeyword}」に一致する配信はこのタブにありません（他のタブに
              {otherHits}件）
            </p>
          ) : (
            <div className="py-16 text-center text-zinc-500">
              <p className="break-words">
                「{activeKeyword}」に一致する配信はありません
              </p>
              <button
                type="button"
                onClick={clearKeyword}
                className="mt-4 rounded-full border border-zinc-300 px-4 py-2 text-sm text-zinc-700 dark:border-zinc-600 dark:text-zinc-200"
              >
                検索をクリア
              </button>
            </div>
          )
        ) : (
          <p className="py-16 text-center text-zinc-500">{current.empty}</p>
        )
      ) : tab === "today" || tab === "tomorrow" ? (
        groupByHour(list).map(({ hour, videos: vs }) => (
          <section key={hour} className="mb-6">
            <h3 className="mb-2 text-sm font-bold">{hour}:00</h3>
            <Grid videos={vs} live={false} />
          </section>
        ))
      ) : (
        <Grid videos={list} live={tab === "live"} />
      )}
    </div>
  );
}
