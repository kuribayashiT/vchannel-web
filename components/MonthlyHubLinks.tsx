import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getCurrentReportContext } from "@/lib/reports";

type HubLink = {
  href: string;
  title: string;
  description: string;
};

/**
 * トップの「今月の注目ページ」欄（Server Component）。
 * 日本時間（Asia/Tokyo）の現在月から /events/month/{n} を作り、
 * /debut・/milestones・/office と合わせて 4 件を通常リンクで並べる。
 */
export async function MonthlyHubLinks() {
  // "use cache" 済みの JST の「YYYY-MM」。new Date() を直接使わない
  const { month } = await getCurrentReportContext();
  const parsed = Number(month.slice(5, 7));
  const n = Number.isInteger(parsed) && parsed >= 1 && parsed <= 12 ? parsed : 1;

  const links: HubLink[] = [
    {
      href: `/events/month/${n}`,
      title: `${n}月生まれのVTuber一覧`,
      description: `${n}月が誕生日のVTuberを日付順に確認できます`,
    },
    {
      href: "/debut",
      title: "デビュー年別のVTuber",
      description: "デビュー年ごとにVTuberを探せます",
    },
    {
      href: "/milestones",
      title: "もうすぐ節目の登録者数",
      description: "登録者数の節目が近いVTuberを確認できます",
    },
    {
      href: "/office",
      title: "事務所から探す",
      description: "事務所ごとの登録者規模とメンバーを比較できます",
    },
  ];

  return (
    <section aria-labelledby="home-monthly-hub-title" className="mb-6">
      <h2 id="home-monthly-hub-title" className="mb-2 text-base font-bold">
        今月の注目ページ
      </h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {links.map((item) => (
          <li key={item.href} className="min-w-0">
            <Link
              href={item.href}
              className="flex h-full min-h-11 touch-manipulation items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-3 shadow-sm transition hover:border-violet-400 active:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-violet-500 dark:active:bg-zinc-800"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {item.title}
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
