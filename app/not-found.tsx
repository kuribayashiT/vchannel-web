import type { Metadata } from "next";
import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Home,
  Trophy,
  Users,
} from "lucide-react";

export const metadata: Metadata = {
  title: "ページが見つかりません",
  robots: { index: false, follow: true },
};

const LINKS = [
  {
    href: "/",
    title: "トップ",
    description: "配信中・配信予定の動画をまとめてチェック",
    Icon: Home,
  },
  {
    href: "/ranking",
    title: "登録者ランキング",
    description: "YouTube登録者数や同時視聴者数の順位",
    Icon: Trophy,
  },
  {
    href: "/vtuber",
    title: "VTuber一覧",
    description: "事務所ごとにVTuberを探せます",
    Icon: Users,
  },
  {
    href: "/events",
    title: "誕生日・周年カレンダー",
    description: "誕生日・デビュー記念日を日付ごとに確認",
    Icon: CalendarDays,
  },
  {
    href: "/reports",
    title: "月間レポート",
    description: "登録者数の伸びや配信を月ごとに振り返り",
    Icon: BarChart3,
  },
  {
    href: "/guide",
    title: "ガイド・特集",
    description: "VTuberの楽しみ方とデータの読み方",
    Icon: BookOpen,
  },
] as const;

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <h1 className="mb-3 text-2xl font-extrabold tracking-tight">
        ページが見つかりませんでした
      </h1>
      <p className="mb-6 text-sm leading-7 text-zinc-600 dark:text-zinc-400">
        URL が間違っているか、ページが削除された可能性があります。
      </p>

      <nav aria-label="主要ページ">
        <h2 className="mb-3 text-base font-bold">こちらのページはいかがですか？</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {LINKS.map(({ href, title, description, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex min-h-16 items-center gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-3 shadow-sm transition touch-manipulation hover:border-blue-400 active:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:active:bg-zinc-800"
              >
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300"
                >
                  <Icon size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                    {description}
                  </span>
                </span>
                <ChevronRight
                  size={16}
                  aria-hidden="true"
                  className="shrink-0 text-zinc-400"
                />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
