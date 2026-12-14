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

      <DataSourceNote />
    </main>
  );
}
