import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { BirthdayMonthLink } from "@/components/BirthdayMonthLink";
import { DataSourceNote } from "@/components/DataSourceNote";
import { ExploreMore } from "@/components/ExploreMore";
import { RakutenMotionWidget } from "@/components/RakutenMotionWidget";
import { OfficeSummaryTable } from "@/components/ranking/OfficeSummaryTable";
import { RankingDistribution } from "@/components/RankingDistribution";
import { RankingGuide } from "@/components/RankingGuide";
import { RankingSummary } from "@/components/RankingSummary";
import { RankingTabs } from "@/components/RankingTabs";
import { ReadingLinks } from "@/components/ReadingLinks";
import { formatNumber } from "@/lib/format";
import {
  GcsFetchError,
  getWeeklyLiveViewRanking,
  getYoutubeSubscriberRanking,
} from "@/lib/gcs";
import { getGrowthData } from "@/lib/growth-data";
import {
  growthHeading,
  toWeeklyRankingRows,
  weeklyHeading,
  type RankingOtherData,
  type RankingRow,
} from "@/lib/ranking";
import { getOtherRankingData } from "@/lib/ranking-data";
import { loadOfficeSummaryRows } from "@/lib/ranking-office-summary";
import {
  clampDescription,
  formatUpdatedDateLong,
  formatUpdatedDateShort,
  loadRankingSummaryData,
} from "@/lib/ranking-summary";
import { loadSubscriberDistribution } from "@/lib/rankingStats";
import {
  buildRankingQuery,
  type RankingViewState,
  parseRankingQuery,
  rankingMeta,
} from "@/lib/rankingQuery";
import { SITE_URL } from "@/lib/site";
import type { YoutubeSubscriberRankingItem } from "@/types";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** `YYYYMMDD` を `YYYY/MM/DD` にする。不正な値は null */
function formatUpdatedDateSlash(
  ymd: string | null | undefined,
): string | null {
  // 日付として妥当かどうかは既存の整形関数で判定する
  if (!ymd || !formatUpdatedDateLong(ymd)) return null;
  return `${ymd.slice(0, 4)}/${ymd.slice(4, 6)}/${ymd.slice(6, 8)}`;
}

export async function generateMetadata({
  searchParams,
}: PageProps): Promise<Metadata> {
  const state = parseRankingQuery(await searchParams);
  const meta = rankingMeta(state);
  const query = buildRankingQuery(state);
  const canonical = query ? `/ranking?${query}` : "/ranking";

  // 更新日が取得できない場合は日付を省く（従来の文言にフォールバック）
  const summaryData = await loadRankingSummaryData();
  const date = formatUpdatedDateLong(summaryData.updatedYmd);
  const dateSlash = formatUpdatedDateSlash(summaryData.updatedYmd);

  let title: Metadata["title"];
  let ogTitle: string;
  let description: string;

  if (query === "") {
    ogTitle = dateSlash
      ? `VTuber登録者数ランキング（${dateSlash}時点）| Vちゃんねる`
      : "VTuber登録者数ランキング | Vちゃんねる";
    title = { absolute: ogTitle };
    description = date
      ? `YouTubeの登録者数・再生数ランキングと週間・月間の伸びを、${date}時点のデータで掲載。推しのVTuberの順位を確認できます。`
      : "VTuberのYouTube登録者数・登録者急上昇・伸び率・週間同時視聴者数・動画本数のランキングを、登録者規模での絞り込みとあわせて毎日更新しています。";
  } else {
    const t = date ? `${meta.title}（${date}時点）` : meta.title;
    title = t;
    ogTitle = `${t} | Vちゃんねる`;
    description = date ? `${date}時点。${meta.description}` : meta.description;
  }
  description = clampDescription(description);

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title: ogTitle, description, url: canonical },
    twitter: { title: ogTitle, description },
  };
}

async function load() {
  const [videos, subscribers] = await Promise.all([
    getWeeklyLiveViewRanking(),
    // 規模別の絞り込み用。取得に失敗してもランキング自体は表示する
    getYoutubeSubscriberRanking().catch(
      () => [] as YoutubeSubscriberRankingItem[],
    ),
  ]);
  const subscriberCounts = new Map(
    subscribers.map((item) => [item.channelId, item.youtubeSubscriberCount]),
  );
  return toWeeklyRankingRows(videos, subscriberCounts);
}

/** 「ランキングの読み方」に差し込む、今週の増加数 1 位。失敗時は null（固定文のみ表示） */
async function loadTopGrowth(): Promise<{
  name: string;
  growth: number;
} | null> {
  try {
    const growth = await getGrowthData();
    const first = growth.week.items[0];
    if (!first || !first.name || !(first.growth > 0)) return null;
    return { name: first.name, growth: first.growth };
  } catch {
    return null;
  }
}

async function getRankingRenderTime(): Promise<Date> {
  "use cache";
  cacheLife("hours");
  return new Date();
}

/** 現在時刻から JST の「M月D日」を作る（更新日が取得できないときの代替） */
function jstMonthDay(now: Date): string {
  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  return `${month}月${day}日`;
}

/** 現在時刻から JST の月（1〜12）を求める */
function jstMonthNumber(now: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
  }).formatToParts(now);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : 1;
}

function summaryText(
  state: RankingViewState,
  rows: RankingRow[],
  otherData: RankingOtherData | null,
  now: Date,
): string {
  if (state.tab === "rate") {
    const rateFirst = otherData?.growth?.[state.period].rateItems?.[0];
    if (!rateFirst) return "ランキングデータがありません。";
    const label = state.period === "month" ? "月間" : "週間";
    return `登録者数1万人以上のVTuberの${label}の登録者伸び率ランキング1位は${rateFirst.name}（+${rateFirst.rate.toFixed(1)}%）です。`;
  }
  const first = rows[0];
  if (!first) return "ランキングデータがありません。";
  if (state.tab === "live") {
    return `${weeklyHeading(now)}ランキング1位は${first.name}（${formatNumber(first.value)}${first.unit}）です。`;
  }
  if (state.tab === "growth" && otherData?.growth) {
    const period = otherData.growth[state.period];
    return `${growthHeading(period.from, period.to)}ランキング1位は${first.name}（+${formatNumber(first.value)}人）です。`;
  }
  if (state.tab === "subscribers") {
    return `YouTube登録者数ランキング1位は${first.name}（${formatNumber(first.value)}人）です。`;
  }
  return `動画本数ランキング1位は${first.name}（${formatNumber(first.value)}本）です。`;
}

function visibleRows(
  state: RankingViewState,
  weekly: RankingRow[],
  otherData: RankingOtherData | null,
): RankingRow[] {
  if (state.tab === "live") return weekly;
  if (state.tab === "subscribers") return otherData?.subscribers ?? [];
  if (state.tab === "videos") return otherData?.videoCounts ?? [];
  if (state.tab === "rate") return [];
  return otherData?.growth?.[state.period].items ?? [];
}

export default async function RankingPage({ searchParams }: PageProps) {
  const state = parseRankingQuery(await searchParams);
  let weekly: Awaited<ReturnType<typeof load>> | null = null;
  let otherData: RankingOtherData | null = null;

  // searchParams を使う route なので params を受け取らずとも既定表示は live/week
  // URL 指定時の canonical/meta は generateMetadata 側で処理する。
  try {
    weekly = await load();
  } catch (e) {
    if (!(e instanceof GcsFetchError)) throw e;
  }

  if (state.tab !== "live") {
    // non-live タブの初期HTML要約と JSON-LD 用データをサーバーで用意する
    // （クライアントでも同じ API から補完される）
    try {
      otherData = await getOtherRankingData();
    } catch (e) {
      if (!(e instanceof GcsFetchError)) throw e;
    }
  }

  const topGrowth = await loadTopGrowth();
  // 取得に失敗しても例外にならず、summary / updatedYmd が null になるだけ
  const summaryData = await loadRankingSummaryData();
  // 事務所別まとめ。取得に失敗した場合は空配列（表を出さない）
  const officeSummaryRows = await loadOfficeSummaryRows();
  // 登録者数の分布。取得に失敗した場合は null（欄を出さない）
  const distribution = await loadSubscriberDistribution();
  const updatedLong = formatUpdatedDateLong(summaryData.updatedYmd);
  const now = await getRankingRenderTime();
  // 今月（JST）。サーバー側で算出し、月別誕生日ページへのリンクに使う
  const currentMonth = jstMonthNumber(now);
  // 見出しの日付はランキング更新日と同じ値。取得できないときだけ当日の日付を使う
  const distributionDate =
    formatUpdatedDateShort(summaryData.updatedYmd) ?? jstMonthDay(now);
  const rows = visibleRows(state, weekly ?? [], otherData);
  const summary = summaryText(state, rows, otherData, now);
  const top10: { channelId: string; name: string }[] =
    state.tab === "rate"
      ? (otherData?.growth?.[state.period].rateItems ?? []).slice(0, 10)
      : rows.slice(0, 10);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "ランキング",
    itemListElement: top10.map((row, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${SITE_URL}/vtuber/${row.channelId}`,
      name: row.name,
    })),
  };
  // 出典注記の「最終更新」。更新日が取得できないときは渡さない（行ごと出さない）
  const noteUpdatedAt =
    updatedLong && summaryData.updatedYmd ? summaryData.updatedYmd : null;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <h1 className="mb-5 text-2xl font-extrabold tracking-tight">
        ランキング
      </h1>
      <p
        className={`text-sm text-zinc-600 dark:text-zinc-300 ${
          updatedLong ? "mb-1" : "mb-4"
        }`}
      >
        {summary} 登録者規模で絞り込めます。
      </p>
      {updatedLong && (
        <p className="mb-4 text-xs text-zinc-500">
          データ更新日：{updatedLong}
        </p>
      )}
      <RankingDistribution stats={distribution} dateLabel={distributionDate} />
      <OfficeSummaryTable rows={officeSummaryRows} />
      <div className="mb-3">
        <ReadingLinks variant="chips" />
      </div>
      <div className="mb-4">
        <BirthdayMonthLink month={currentMonth} />
      </div>
      {top10.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
      {weekly ? (
        <Suspense
          fallback={
            <p className="py-16 text-center text-zinc-500">読み込み中…</p>
          }
        >
          <RankingTabs weekly={weekly} initialOtherData={otherData} />
        </Suspense>
      ) : (
        <p className="py-16 text-center text-zinc-500">
          ランキングの読み込みに失敗しました。
        </p>
      )}
      <RankingGuide topGrowth={topGrowth} />
      {summaryData.summary && updatedLong && (
        <RankingSummary summary={summaryData.summary} updated={updatedLong} />
      )}
      <ExploreMore exclude={["/ranking"]} />
      <RakutenMotionWidget />
      <DataSourceNote {...(noteUpdatedAt ? { updatedAt: noteUpdatedAt } : {})} />
    </main>
  );
}
