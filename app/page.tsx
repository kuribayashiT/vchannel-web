import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  BarChart3,
  ChevronRight,
  Radio,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { GrowthTop3 } from "@/components/GrowthTop3";
import { GuideCard } from "@/components/GuideCard";
import { HomeDigest } from "@/components/HomeDigest";
import {
  HomeDataSummary,
  type HomeSummaryPerson,
} from "@/components/HomeDataSummary";
import { MonthlyHubLinks } from "@/components/MonthlyHubLinks";
import { RakutenMotionWidget } from "@/components/RakutenMotionWidget";
import { ReadingLinks } from "@/components/ReadingLinks";
import { SectionHeader } from "@/components/SectionHeader";
import { StreamTabs } from "@/components/StreamTabs";
import { TodayBirthdayStrip } from "@/components/TodayBirthdayStrip";
import { getUpcomingBirthdays } from "@/lib/events-data";
import { GcsFetchError } from "@/lib/gcs";
import { getGrowthData } from "@/lib/growth-data";
import { getAllGuides } from "@/lib/guide";
import { getCurrentReportContext, getReportComment } from "@/lib/reports";
import { loadVTubers } from "@/lib/server-data";
import type { SubscriberGrowthItem } from "@/types";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const TOP_CANDIDATES = 30;
type ReportParagraphPart = { text: string; href?: string };

/** 「データから探す」欄のリンク。順序と文言は仕様どおり */
const DATA_EXPLORE_LINKS = [
  {
    href: "/milestones",
    label: "登録者の節目が近いVTuber",
    description: "もうすぐ登録者数の節目を迎えるVTuberを一覧で確認できます",
  },
  {
    href: "/debut",
    label: "デビュー年から探す",
    description: "デビューした年ごとに、VTuberを登録者数の順に見比べられます",
  },
  {
    href: "/office",
    label: "事務所から探す",
    description: "所属する事務所ごとに、メンバーと登録者数をまとめて探せます",
  },
  {
    href: "/events",
    label: "誕生日・記念日カレンダー",
    description: "VTuberの誕生日やデビュー記念日を日付ごとにチェックできます",
  },
  {
    href: "/reports",
    label: "月間レポート",
    description: "登録者数の伸びや人気の配信を、月ごとにデータでふりかえります",
  },
  {
    href: "/guide",
    label: "ガイド一覧",
    description: "VTuberの楽しみ方やデータの読み方を解説した記事の一覧です",
  },
] as const;

/** トップの「データから探す」欄。通常の <Link>（a タグ）でクロール可能 */
function DataExploreLinks() {
  return (
    <section aria-labelledby="home-data-explore-title" className="mb-6">
      <h2 id="home-data-explore-title" className="mb-2 text-base font-bold">
        データから探す
      </h2>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {DATA_EXPLORE_LINKS.map((item) => (
          <li key={item.href} className="min-w-0">
            <Link
              href={item.href}
              className="flex h-full min-h-11 touch-manipulation items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 shadow-sm transition hover:border-violet-400 active:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-violet-500 dark:active:bg-zinc-800"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {item.label}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {item.description}
                </span>
              </span>
              <ChevronRight
                size={18}
                aria-hidden="true"
                className="shrink-0 text-zinc-400 dark:text-zinc-500"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 取得に失敗しても配信タブは表示したいので空配列にフォールバック */
async function loadWeeklyGrowth(): Promise<SubscriberGrowthItem[]> {
  try {
    return (await getGrowthData()).week.items.slice(0, TOP_CANDIDATES);
  } catch (e) {
    if (!(e instanceof GcsFetchError)) throw e;
    return [];
  }
}

/**
 * 「今日のデータまとめ」用の、更新日と登録者数 1 位。
 * キャッシュ済みの loadVTubers() から算出し、失敗してもページは落とさない。
 */
async function loadSummaryBase(): Promise<{
  updatedYmd: string | null;
  topSubscriber: HomeSummaryPerson | null;
}> {
  try {
    const { index, latestTransitionDate } = await loadVTubers();
    let updatedYmd: string | null = null;
    for (const value of Object.values(latestTransitionDate)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) continue;
      if (updatedYmd === null || value > updatedYmd) updatedYmd = value;
    }
    let top: HomeSummaryPerson | null = null;
    for (const item of index) {
      if (item.officeFlg || !item.channelId) continue;
      if (!Number.isFinite(item.subscriberCount) || item.subscriberCount <= 0) {
        continue;
      }
      if (top === null || item.subscriberCount > top.value) {
        top = {
          channelId: item.channelId,
          name: item.name,
          value: item.subscriberCount,
        };
      }
    }
    return { updatedYmd, topSubscriber: top };
  } catch {
    return { updatedYmd: null, topSubscriber: null };
  }
}

/**
 * 今日が誕生日の VTuber の帯。ISR のキャッシュが日付をまたいでも動くよう、
 * 今日 1 日分ではなく 4 日分（誕生日のいる日だけ）をクライアントへ渡す。
 */
async function TodayBirthday() {
  const days = await getUpcomingBirthdays(4);
  const withPeople = days.filter((item) => item.total > 0);
  if (withPeople.length === 0) return null;
  return <TodayBirthdayStrip days={withPeople} />;
}

const CTA_BASE =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-colors";

/** トップのヒーロー。サービスの価値を一言で伝え、主要ページへ誘導する */
function Hero() {
  return (
    <section
      aria-labelledby="home-hero-title"
      className="relative mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-violet-600 to-fuchsia-600 p-5 text-white shadow-md md:p-8"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl"
      />
      <div className="relative max-w-2xl">
        <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
          <Sparkles size={14} aria-hidden />
          配信・ニュース・ランキングをひとまとめ
        </p>
        <h1
          id="home-hero-title"
          className="text-2xl font-extrabold leading-tight tracking-tight md:text-3xl"
        >
          VTuberの「いま」を、
          <br className="sm:hidden" />
          ここでチェック
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-white/90 md:text-base">
          いま配信中のライブ、今日・明日の配信予定、登録者数の急上昇まで。
          推しの活動をひと目で追いかけられます。
          登録者数や同時視聴者数のデータをもとにした特集やガイドも、毎週更新しています。
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href="#streams"
            className={`${CTA_BASE} bg-white text-violet-700 hover:bg-white/90`}
          >
            <Radio size={16} aria-hidden />
            配信を見る
          </a>
          <Link
            href="/ranking"
            className={`${CTA_BASE} bg-white/15 text-white hover:bg-white/25`}
          >
            <Trophy size={16} aria-hidden />
            ランキング
          </Link>
          <Link
            href="/vtuber"
            className={`${CTA_BASE} bg-white/15 text-white hover:bg-white/25`}
          >
            <Users size={16} aria-hidden />
            VTuberを探す
          </Link>
        </div>
      </div>
    </section>
  );
}

function stripTags(text: string): string {
  return text.replace(/<[^>]*>/g, "");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function toText(text: string): string {
  return decodeEntities(stripTags(text)).replace(/\s+/g, " ").trim();
}

function parseParagraphParts(htmlParagraph: string): ReportParagraphPart[] {
  const parts: ReportParagraphPart[] = [];
  const anchorPattern = /<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  let lastIndex = 0;

  for (const match of htmlParagraph.matchAll(anchorPattern)) {
    const index = match.index ?? 0;
    const before = toText(htmlParagraph.slice(lastIndex, index));
    if (before) parts.push({ text: before });
    const href = match[1];
    const label = toText(match[2]);
    if (label) {
      if (href.startsWith("/")) {
        parts.push({ text: label, href });
      } else {
        parts.push({ text: label });
      }
    }
    lastIndex = index + match[0].length;
  }

  const after = toText(htmlParagraph.slice(lastIndex));
  if (after) parts.push({ text: after });
  return parts;
}

function getReportExcerpt(commentHtml: string): ReportParagraphPart[][] {
  const html = commentHtml.replace(/<!--[\s\S]*?-->/g, "");
  return [...html.matchAll(/<p>([\s\S]*?)<\/p>/g)]
    .map((match) => parseParagraphParts(match[1]))
    .filter((parts) => parts.length > 0)
    .slice(0, 2);
}

export default async function Home() {
  const growthPromise = loadWeeklyGrowth();
  const reportContextPromise = getCurrentReportContext();
  const summaryBasePromise = loadSummaryBase();
  const [growth, { month }, summaryBase] = await Promise.all([
    growthPromise,
    reportContextPromise,
    summaryBasePromise,
  ]);
  const latestGuides = getAllGuides().slice(0, 4);
  const reportComment = getReportComment(month);
  const reportExcerpt = reportComment ? getReportExcerpt(reportComment) : [];
  const monthLabel = Number(month.slice(5, 7));
  const topGrowthItem = growth[0];
  const topGrowth: HomeSummaryPerson | null =
    topGrowthItem && topGrowthItem.growth > 0
      ? {
          channelId: topGrowthItem.channelId,
          name: topGrowthItem.name,
          value: topGrowthItem.growth,
        }
      : null;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <Hero />
      <GrowthTop3 items={growth} />
      <div className="mb-6">
        <ReadingLinks variant="card" />
      </div>
      <MonthlyHubLinks />
      <DataExploreLinks />
      {reportExcerpt.length > 0 && (
        <section className="mt-8" aria-labelledby="home-report-highlight-title">
          <SectionHeader
            id="home-report-highlight-title"
            as="h2"
            title={`${monthLabel}月のVTuberレポートから`}
            icon={BarChart3}
          />
          <div className="space-y-3 text-sm leading-7 text-zinc-700 dark:text-zinc-200">
            {reportExcerpt.map((parts, index) => (
              <p key={`report-highlight-${index}`}>
                {parts.map((part, partIndex) =>
                  part.href ? (
                    <Link
                      key={`report-highlight-${index}-${partIndex}`}
                      href={part.href}
                      className="text-blue-700 underline dark:text-blue-300"
                    >
                      {part.text}
                    </Link>
                  ) : (
                    <span key={`report-highlight-${index}-${partIndex}`}>
                      {part.text}
                    </span>
                  ),
                )}
              </p>
            ))}
          </div>
          <Link
            href={`/reports/${month}`}
            className="mt-3 inline-flex text-sm font-medium text-blue-700 hover:underline dark:text-blue-300"
          >
            レポートの続きを読む →
          </Link>
        </section>
      )}
      {latestGuides.length > 0 && (
        <section className="mt-8" aria-labelledby="home-guides-title">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="home-guides-title" className="text-xl font-bold">
              ガイド・特集
            </h2>
            <Link
              href="/guide"
              className="shrink-0 text-sm font-medium text-blue-700 hover:underline dark:text-blue-300"
            >
              すべて見る
            </Link>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {latestGuides.map((guide) => (
              <GuideCard key={guide.slug} guide={guide} />
            ))}
          </div>
        </section>
      )}
      <div className="mt-8">
        <Suspense fallback={null}>
          <TodayBirthday />
        </Suspense>
      </div>
      <HomeDataSummary
        updatedYmd={summaryBase.updatedYmd}
        topSubscriber={summaryBase.topSubscriber}
        topGrowth={topGrowth}
      />
      <section id="streams" aria-labelledby="home-streams-title" className="scroll-mt-20">
        <SectionHeader
          id="home-streams-title"
          as="h2"
          title="配信"
          icon={Radio}
        />
        <StreamTabs />
      </section>
      <Suspense fallback={null}>
        <HomeDigest />
      </Suspense>
      <RakutenMotionWidget />
    </main>
  );
}
