import type { Metadata } from "next";
import Link from "next/link";
import { ExploreMore } from "@/components/ExploreMore";
import { GuideCard, getGuideDisplayDate } from "@/components/GuideCard";
import { compareGuidesByRecency, getGuideIndexSections } from "@/lib/guide";
import type { Guide } from "@/lib/guide";

const PAGE_TITLE = "ガイド・特集";
const PAGE_DESCRIPTION =
  "Vちゃんねるの使い方やVTuberに関するガイド・特集記事を掲載しています。";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: { canonical: "/guide" },
  openGraph: { title: PAGE_TITLE, description: PAGE_DESCRIPTION, url: "/guide" },
  twitter: { title: PAGE_TITLE, description: PAGE_DESCRIPTION },
};

function WeeklyGuideCard({ guide }: { guide: Guide }) {
  const date = getGuideDisplayDate(guide);
  return (
    <article className="rounded-xl border border-zinc-200 bg-white transition duration-150 hover:border-blue-400 touch-manipulation active:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:active:bg-zinc-800">
      <Link
        href={`/guide/${guide.slug}`}
        className="block min-h-11 rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {date && (
          <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
            <time dateTime={date.iso}>更新日: {date.label}</time>
          </p>
        )}
        <h4 className="mt-1 text-base font-bold">{guide.title}</h4>
        <p className="mt-1 truncate text-sm text-zinc-600 dark:text-zinc-300">
          {guide.description}
        </p>
      </Link>
    </article>
  );
}

export default function GuideIndexPage() {
  const sections = getGuideIndexSections();
  const featured = [...sections.featured].sort(compareGuidesByRecency);
  const weekly = [...sections.weekly].sort(compareGuidesByRecency);
  const others = [...sections.others].sort(compareGuidesByRecency);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <nav aria-label="パンくずリスト" className="mb-4 text-sm text-zinc-500">
        <Link href="/" className="hover:underline">
          ホーム
        </Link>
        <span className="mx-2" aria-hidden>
          ›
        </span>
        <span aria-current="page">ガイド・特集</span>
      </nav>
      <h1 className="mb-2 text-2xl font-extrabold tracking-tight">
        ガイド・特集
      </h1>
      <p className="mb-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
        Vちゃんねるのデータをもとに、ランキングの見方・事務所・用語をまとめたガイドです。各記事の更新日を確認できます。
      </p>
      <p className="mb-8 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
        毎月の動きを振り返る
        <Link
          href="/reports"
          className="mx-1 text-blue-700 underline dark:text-blue-300"
        >
          月間レポート
        </Link>
        も掲載しています。
      </p>

      <div className="space-y-10">
        {featured.length > 0 && (
          <section aria-labelledby="guide-featured-title">
            <h2 id="guide-featured-title" className="mb-3 text-lg font-bold">
              まず読みたい注目ガイド
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {featured.map((guide) => (
                <GuideCard key={guide.slug} guide={guide} dateMode="updated" />
              ))}
            </div>
          </section>
        )}

        {(weekly.length > 0 || others.length > 0) && (
          <section aria-labelledby="guide-more-title">
            <h2 id="guide-more-title" className="mb-4 text-lg font-bold">
              もっと読む
            </h2>

            <div className="space-y-8">
              {weekly.length > 0 && (
                <section aria-labelledby="guide-weekly-title">
                  <h3
                    id="guide-weekly-title"
                    className="mb-3 text-base font-bold"
                  >
                    週刊特集
                  </h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {weekly.map((guide) => (
                      <WeeklyGuideCard key={guide.slug} guide={guide} />
                    ))}
                  </div>
                </section>
              )}

              {others.length > 0 && (
                <section aria-labelledby="guide-others-title">
                  <h3
                    id="guide-others-title"
                    className="mb-3 text-base font-bold"
                  >
                    そのほかのガイド
                  </h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {others.map((guide) => (
                      <GuideCard
                        key={guide.slug}
                        guide={guide}
                        dateMode="updated"
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          </section>
        )}
      </div>

      <ExploreMore exclude={["/guide"]} />
    </main>
  );
}
