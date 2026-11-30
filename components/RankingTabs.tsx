"use client";

import { smallAvatar } from "@/lib/url";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { SafeImage } from "@/components/SafeImage";
import { useSelectedChannels } from "@/hooks/useSelection";
import { formatCompact, formatNumber } from "@/lib/format";
import {
  RANKING_TABS,
  growthHeading,
  weeklyHeading,
  type RankingOtherData,
  type RankingRow,
  type RankingTab,
} from "@/lib/ranking";
import {
  buildRankingQuery,
  parseRankingQuery,
  type RankingQueryTab,
  type RankingViewState,
} from "@/lib/rankingQuery";
import type { GrowthPeriod } from "@/types";

type RankingTabsProps = {
  weekly: RankingRow[];
  initialOtherData?: RankingOtherData | null;
};

const PAGE = 100;
const PODIUM_SIZE = 3;
const noopSubscribe = () => () => {};

const MEDALS = ["🥇", "🥈", "🥉"];

/** 名前リンクのホバー表示（下線＋violet 系の文字色、ダークモード対応） */
const LINK_HOVER =
  "hover:text-violet-600 hover:underline dark:hover:text-violet-300";

/** 表彰台カードの配色（1〜3 位） */
const PODIUM_STYLES = [
  {
    card: "border-amber-300 bg-amber-50 dark:border-amber-500/50 dark:bg-amber-950/30",
    order: "order-2",
    pad: "pb-5 pt-4",
    avatar: "size-14 sm:size-16",
  },
  {
    card: "border-zinc-300 bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800/50",
    order: "order-1",
    pad: "pb-3 pt-3",
    avatar: "size-11 sm:size-14",
  },
  {
    card: "border-orange-300 bg-orange-50 dark:border-orange-500/40 dark:bg-orange-950/30",
    order: "order-3",
    pad: "pb-3 pt-3",
    avatar: "size-11 sm:size-14",
  },
] as const;

/** 動画本数タブのキー（weekly / subscribers / growth 以外の残り 1 つ） */
const VIDEO_TAB: RankingTab =
  RANKING_TABS.find(
    (t) =>
      t.key !== "weekly" && t.key !== "subscribers" && t.key !== "growth",
  )?.key ?? "weekly";

function toRankingTab(q: RankingQueryTab): RankingTab {
  if (q === "live") return "weekly";
  if (q === "subscribers") return "subscribers";
  if (q === "growth") return "growth";
  return VIDEO_TAB;
}

function fromRankingTab(t: RankingTab): RankingQueryTab {
  if (t === "weekly") return "live";
  if (t === "subscribers") return "subscribers";
  if (t === "growth") return "growth";
  return "videos";
}

function Sparkline({ data }: { data: number[] }) {
  if (data.length < 2) return null;
  const W = 64;
  const H = 24;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min;
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * W;
      const y = span === 0 ? H / 2 : H - 2 - ((v - min) / span) * (H - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      aria-hidden
      className="hidden shrink-0 sm:block"
    >
      <polyline points={pts} fill="none" stroke="#10b981" strokeWidth="1.5" />
    </svg>
  );
}

function videoHref(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

/**
 * VTuber 詳細ページへの内部リンク（サムネイル・名前用）。
 * channelId が空ならリンクにせずテキスト（span）のまま表示する。
 * decorative=true は名前リンクと重複するサムネイル側で、読み上げ・Tab 移動から外す。
 */
function ChannelLink({
  r,
  className,
  decorative = false,
  children,
}: {
  r: RankingRow;
  className: string;
  decorative?: boolean;
  children: React.ReactNode;
}) {
  if (!r.channelId) {
    return <span className={className}>{children}</span>;
  }
  return (
    <Link
      href={`/vtuber/${encodeURIComponent(r.channelId)}`}
      className={className}
      tabIndex={decorative ? -1 : undefined}
      aria-hidden={decorative ? true : undefined}
    >
      {children}
    </Link>
  );
}

/** 週間タブのみ: 動画再生導線（従来どおり YouTube を新規タブで開く）。それ以外は通常の div */
function VideoLink({
  r,
  className,
  children,
}: {
  r: RankingRow;
  className: string;
  children: React.ReactNode;
}) {
  if (r.videoId) {
    return (
      <a
        href={videoHref(r.videoId)}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        {children}
      </a>
    );
  }
  return <div className={className}>{children}</div>;
}

/** 名前の下の行。週間タブでは配信タイトルが動画リンクになる */
function SubLine({ r, className }: { r: RankingRow; className: string }) {
  const text = r.sub ?? r.office;
  if (r.videoId) {
    return (
      <a
        href={videoHref(r.videoId)}
        target="_blank"
        rel="noopener noreferrer"
        className={`block truncate ${className} hover:underline`}
      >
        {text}
      </a>
    );
  }
  return <p className={`truncate ${className}`}>{text}</p>;
}

/** 数値表示（急上昇は増加数＋増加率） */
function Value({
  r,
  align,
  compact = false,
}: {
  r: RankingRow;
  align: "left" | "center" | "right";
  compact?: boolean;
}) {
  const alignCls =
    align === "center"
      ? "text-center"
      : align === "right"
        ? "text-right"
        : "text-left";
  const sizeCls = compact ? "text-xs sm:text-sm" : "text-sm";
  if (r.rate !== undefined) {
    return (
      <div
        className={`${alignCls} tabular-nums`}
        title={`+${formatNumber(r.value)}${r.unit ?? ""}`}
      >
        <p
          className={`${sizeCls} font-bold text-emerald-600 dark:text-emerald-400`}
        >
          +{formatCompact(r.value)}
          {r.unit}
        </p>
        <p className="text-xs text-zinc-500">+{r.rate.toFixed(2)}%</p>
      </div>
    );
  }
  return (
    <p
      className={`${alignCls} ${sizeCls} font-bold tabular-nums`}
      title={`${formatNumber(r.value)}${r.unit ?? ""}`}
    >
      {formatCompact(r.value)}
      {r.unit}
    </p>
  );
}

function Avatar({ r, className }: { r: RankingRow; className: string }) {
  return (
    <SafeImage
      src={r.thumbnail ? smallAvatar(r.thumbnail) : null}
      alt=""
      variant="avatar"
      loading="lazy"
      referrerPolicy="no-referrer"
      className={`shrink-0 rounded-full object-cover ${className}`}
    />
  );
}

/** TOP3 の表彰台カード。2位・1位・3位の順に並べ、1位を一回り大きく見せる */
function PodiumCard({ r, rank }: { r: RankingRow; rank: number }) {
  const style = PODIUM_STYLES[rank - 1];
  return (
    <li className={`${style.order} min-w-0`}>
      <div
        className={`flex h-full flex-col items-center gap-1.5 rounded-xl border px-2 text-center shadow-sm transition-shadow hover:shadow-md ${style.card} ${style.pad}`}
      >
        <span className="text-xl sm:text-2xl" aria-label={`${rank}位`}>
          {MEDALS[rank - 1]}
        </span>
        <ChannelLink r={r} className="flex shrink-0" decorative>
          <Avatar r={r} className={style.avatar} />
        </ChannelLink>
        <div className="w-full min-w-0">
          <ChannelLink
            r={r}
            className={`block truncate text-xs font-medium sm:text-sm ${LINK_HOVER}`}
          >
            {r.name}
          </ChannelLink>
          <SubLine r={r} className="text-[11px] text-zinc-500" />
        </div>
        <VideoLink r={r} className="block max-w-full">
          <Value r={r} align="center" compact />
        </VideoLink>
      </div>
    </li>
  );
}

function Row({ r, rank }: { r: RankingRow; rank: number }) {
  const isGrowth = r.rate !== undefined;
  return (
    <div className="flex items-center gap-3 border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
      <span className="flex h-7 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-bold tabular-nums text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
        {rank}
      </span>
      <ChannelLink r={r} className="flex shrink-0" decorative>
        <Avatar r={r} className="size-11" />
      </ChannelLink>
      <div className="min-w-0 flex-1">
        <ChannelLink
          r={r}
          className={`block truncate text-sm font-medium ${LINK_HOVER}`}
        >
          {r.name}
        </ChannelLink>
        <SubLine r={r} className="text-xs text-zinc-500" />
      </div>
      {isGrowth && r.spark && <Sparkline data={r.spark} />}
      <VideoLink r={r} className="shrink-0">
        <Value r={r} align="right" />
      </VideoLink>
    </div>
  );
}

export function RankingTabs({ weekly, initialOtherData = null }: RankingTabsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const queryView = useMemo(() => parseRankingQuery(searchParams), [searchParams]);
  const [optimisticView, setOptimisticView] = useState<RankingViewState | null>(
    null,
  );
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const view = isPending && optimisticView ? optimisticView : queryView;

  const tab = toRankingTab(view.tab);
  const period: GrowthPeriod = view.period;
  const viewKey = `${view.tab}:${view.period}`;
  const [otherData, setOtherData] = useState<RankingOtherData | null>(initialOtherData);
  const [rankingDataError, setRankingDataError] = useState(false);

  useEffect(() => {
    if (tab === "weekly" || otherData || rankingDataError) return;
    let active = true;
    fetch("/api/ranking")
      .then((response) => {
        if (!response.ok) throw new Error("Ranking data request failed");
        return response.json() as Promise<RankingOtherData>;
      })
      .then((data) => {
        if (active) setOtherData(data);
      })
      .catch(() => {
        if (active) setRankingDataError(true);
      });
    return () => {
      active = false;
    };
  }, [tab, otherData, rankingDataError]);

  // 表示件数はタブ/期間が変わったら既定値に戻す
  const [limitState, setLimitState] = useState({ key: viewKey, n: PAGE });
  const limit = limitState.key === viewKey ? limitState.n : PAGE;

  const { channelIds } = useSelectedChannels();
  // 見出しの日付は現在時刻依存のため、マウント後にのみ表示する
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  const rows = useMemo(() => {
    const source =
      tab === "weekly"
        ? weekly
        : tab === "growth"
          ? (otherData?.growth?.[period].items ?? [])
          : tab === "subscribers"
            ? (otherData?.subscribers ?? [])
            : (otherData?.videoCounts ?? []);
    return channelIds.length === 0
      ? source
      : source.filter((row) => channelIds.includes(row.channelId));
  }, [tab, period, weekly, otherData, channelIds]);

  // 履歴を汚さないよう、タブ・期間の切替はどちらも replace で URL を更新する
  const navigate = (next: RankingViewState) => {
    if (next.tab === view.tab && next.period === view.period) return;
    setOptimisticView(next); // 先に UI を切り替えて押下レスポンスを上げる
    setPendingKey(`${next.tab}:${next.period}`);
    const q = buildRankingQuery(next);
    startTransition(() => {
      router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
    });
  };

  const changePeriod = (p: GrowthPeriod) => {
    navigate({ tab: "growth", period: p });
  };

  const changeTab = (t: RankingTab) => {
    navigate({ tab: fromRankingTab(t), period: "week" });
  };

  // 3 件以上あるときだけ表彰台を出し、残りを通常行で表示する
  const podium = rows.length >= PODIUM_SIZE ? rows.slice(0, PODIUM_SIZE) : [];
  const rest = rows.slice(podium.length, Math.max(limit, podium.length));

  return (
    <div>
      <div role="tablist" className="mb-4 flex gap-2 overflow-x-auto">
        {RANKING_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={t.key === tab}
            onClick={() => changeTab(t.key)}
            aria-busy={isPending && pendingKey === `${fromRankingTab(t.key)}:week`}
            className={`shrink-0 rounded-full px-4 py-2 text-sm ${
              t.key === tab
                ? "bg-blue-600 text-white"
                : "bg-zinc-200 dark:bg-zinc-800"
            }`}
          >
            {t.label}
            {isPending && pendingKey === `${fromRankingTab(t.key)}:week` && (
              <span className="ml-1 inline-block animate-pulse">…</span>
            )}
          </button>
        ))}
      </div>
      {tab === "weekly" && mounted && (
        <h2 className="mb-2 text-sm font-bold">{weeklyHeading(new Date())}</h2>
      )}
      {tab === "growth" && otherData?.growth && (
        <>
          <div
            role="radiogroup"
            aria-label="集計期間"
            className="mb-3 flex gap-2"
          >
            {(
              [
                ["week", "週間"],
                ["month", "月間"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={period === key}
                onClick={() => changePeriod(key)}
                aria-busy={isPending && pendingKey === `growth:${key}`}
                className={`rounded-full px-4 py-1 text-sm ${
                  period === key
                    ? "bg-blue-600 text-white"
                    : "bg-zinc-200 dark:bg-zinc-800"
                }`}
              >
                {label}
                {isPending && pendingKey === `growth:${key}` && (
                  <span className="ml-1 inline-block animate-pulse">…</span>
                )}
              </button>
            ))}
          </div>
          {otherData.growth[period].to && (
            <h2 className="mb-2 text-sm font-bold">
              {growthHeading(
                otherData.growth[period].from,
                otherData.growth[period].to,
              )}
            </h2>
          )}
        </>
      )}
      {tab !== "weekly" && !otherData && !rankingDataError ? (
        <p className="py-16 text-center text-zinc-500">
          ランキングを読み込み中…
        </p>
      ) : rankingDataError ? (
        <p className="py-16 text-center text-zinc-500">
          ランキングの読み込みに失敗しました。
        </p>
      ) : tab === "growth" && otherData && !otherData.growth ? (
        <p className="py-16 text-center text-zinc-500">
          急上昇データの読み込みに失敗しました。
        </p>
      ) : rows.length === 0 ? (
        <p className="py-16 text-center text-zinc-500">
          ランキングデータがありません
        </p>
      ) : (
        <>
          {podium.length > 0 && (
            <ol
              aria-label="TOP3"
              className="mb-4 grid grid-cols-3 items-end gap-2 sm:gap-3"
            >
              {podium.map((r, i) => (
                <PodiumCard
                  key={r.videoId ?? r.channelId}
                  r={r}
                  rank={i + 1}
                />
              ))}
            </ol>
          )}
          {rest.length > 0 && (
            <div className="grid gap-x-4 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm md:grid-cols-2 dark:border-zinc-800 dark:bg-zinc-900">
              {rest.map((r, i) => (
                <Row
                  key={r.videoId ?? r.channelId}
                  r={r}
                  rank={podium.length + i + 1}
                />
              ))}
            </div>
          )}
          {limit < rows.length && (
            <button
              type="button"
              onClick={() => setLimitState({ key: viewKey, n: limit + PAGE })}
              className="mx-auto mt-4 block rounded border border-zinc-300 px-6 py-2 text-sm dark:border-zinc-700"
            >
              さらに表示
            </button>
          )}
        </>
      )}
      {tab === "growth" && otherData?.growth && rows.length > 0 && (
        <p className="mt-4 text-xs text-zinc-500">
          ※YouTubeの登録者数は概数で公開されるため、増加数は目安です
        </p>
      )}
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label="トップへ戻る"
        className="fixed bottom-20 right-4 md:bottom-6 size-12 rounded-full bg-blue-600 text-white shadow-lg"
      >
        ↑
      </button>
    </div>
  );
}
