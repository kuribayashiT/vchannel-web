import Link from "next/link";
import { Building2, CalendarDays, ChevronRight, Target } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type ExploreItem = {
  href: string;
  title: string;
  description: string;
  Icon: LucideIcon;
};

/** カードの並び順は仕様どおり固定 */
const EXPLORE_ITEMS: readonly ExploreItem[] = [
  {
    href: "/milestones",
    title: "もうすぐ節目の登録者数",
    description: "登録者 100 万人などの節目が近い VTuber を一覧",
    Icon: Target,
  },
  {
    href: "/debut",
    title: "デビュー年から探す",
    description: "デビューした年ごとに VTuber を登録者数順で一覧",
    Icon: CalendarDays,
  },
  {
    href: "/office",
    title: "事務所から探す",
    description: "事務所ごとの所属人数と登録者数の合計を比べる",
    Icon: Building2,
  },
  {
    href: "/events",
    title: "イベントカレンダー（誕生日・周年）",
    description: "誕生日やデビュー記念日を日付ごとにカレンダーで確認",
    Icon: CalendarDays,
  },
];

type ExploreMoreProps = {
  /** 出さないパスの配列（現在のページ自身など）。例: ["/ranking"] */
  exclude?: readonly string[];
};

function normalizePath(path: string): string {
  const trimmed = path.trim();
  if (trimmed.length > 1 && trimmed.endsWith("/")) return trimmed.slice(0, -1);
  return trimmed;
}

/** 関連ページへの導線カード欄（Server Component）。全カードが除外されたときは何も出さない */
export function ExploreMore({ exclude = [] }: ExploreMoreProps) {
  const excluded = new Set(exclude.map(normalizePath));
  const items = EXPLORE_ITEMS.filter((item) => !excluded.has(item.href));
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="explore-more-heading" className="mt-10">
      <h2
        id="explore-more-heading"
        className="mb-3 text-lg font-bold text-zinc-900 dark:text-zinc-100"
      >
        ほかのデータも見てみる
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map(({ href, title, description, Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex min-h-11 touch-manipulation items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 transition hover:border-violet-400 active:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-violet-500 dark:active:bg-zinc-800"
            >
              <Icon
                size={20}
                aria-hidden="true"
                className="shrink-0 text-violet-600 dark:text-violet-400"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {title}
                </span>
                <span className="mt-0.5 block text-xs text-zinc-500 dark:text-zinc-400">
                  {description}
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
