import type { Metadata } from "next";
import Link from "next/link";
import { DataSourceNote } from "@/components/DataSourceNote";
import { getDebutYears, type DebutYear } from "@/lib/debut-data";
import { displayVtuberName } from "@/lib/vtuberName";

export const metadata: Metadata = {
  title: "デビュー年別 VTuber一覧",
  description:
    "VTuberをデビュー年ごとにまとめた一覧です。各年にデビューしたVTuberを登録者数の多い順に確認できます。",
  alternates: { canonical: "/debut" },
};

/** 本文末尾の「関連ページ」。順序と文言は仕様どおり */
const RELATED_PAGES = [
  {
    href: "/milestones",
    label: "もうすぐ節目の登録者数",
    description: "登録者10万人・50万人・100万人にもうすぐ届くVTuberを予測つきで見られます。",
  },
  {
    href: "/office",
    label: "事務所から探す",
    description: "所属事務所ごとに、メンバーと登録者数をまとめて確認できます。",
  },
  {
    href: "/events",
    label: "誕生日・記念日カレンダー",
    description: "VTuberの誕生日やデビュー記念日を、日付ごとにチェックできます。",
  },
  {
    href: "/vtuber",
    label: "VTuber一覧",
    description: "登録されているVTuberを名前や事務所から探して、詳細を見られます。",
  },
] as const;

export default async function DebutIndexPage() {
  let years: DebutYear[] | null;
  try {
    years = await getDebutYears();
  } catch {
    years = null;
  }

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <h1 className="mb-2 text-2xl font-extrabold tracking-tight">
        デビュー年別 VTuber一覧
      </h1>
      <p className="mb-5 text-sm leading-7 text-zinc-700 dark:text-zinc-200">
        VTuberをデビュー年ごとにまとめています。年を選ぶと、その年にデビューしたVTuberを登録者数の多い順に見られます。
      </p>

      {years === null ? (
        <p className="py-10 text-center text-zinc-500">
          データの取得に失敗しました。時間をおいて再度お試しください。
        </p>
      ) : years.length === 0 ? (
        <p className="py-10 text-center text-zinc-500">
          表示できるデビュー年のデータがありません。
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {years.map(({ year, members }) => (
            <li key={year} className="px-4 py-3">
              <Link
                href={`/debut/${year}`}
                className="text-base font-bold text-blue-600 hover:underline dark:text-blue-400"
              >
                {year}年（{members.length}人）
              </Link>
              <p className="mt-1 truncate text-xs text-zinc-500">
                {members
                  .slice(0, 3)
                  .map((m) => displayVtuberName(m.name))
                  .join("、")}
              </p>
            </li>
          ))}
        </ul>
      )}

      <section aria-labelledby="debut-related-title" className="mt-8">
        <h2 id="debut-related-title" className="mb-2 text-lg font-bold">
          関連ページ
        </h2>
        <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {RELATED_PAGES.map((item) => (
            <li key={item.href} className="px-4 py-3">
              <Link
                href={item.href}
                className="text-sm font-bold text-blue-600 hover:underline dark:text-blue-400"
              >
                {item.label}
              </Link>
              <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                {item.description}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <DataSourceNote />
    </main>
  );
}
