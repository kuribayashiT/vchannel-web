import type { Metadata } from "next";
import Link from "next/link";
import { DataSourceNote } from "@/components/DataSourceNote";
import { formatNumber } from "@/lib/format";
import {
  buildMilestoneGroups,
  getUpcomingMilestones,
  type MilestoneGroup,
  type UpcomingMilestone,
} from "@/lib/milestone-data";

const TITLE = "もうすぐ登録者100万人・50万人・10万人のVTuber｜節目予測";
const DESCRIPTION =
  "直近30日の登録者の伸びから、もうすぐ登録者100万人・50万人・10万人に届きそうなVTuberを予測して一覧にしています。";

const GROUP_LABELS: Record<number, string> = {
  1_000_000: "100万人",
  500_000: "50万人",
  100_000: "10万人",
};

/** 本文末尾の「関連ページ」。順序と文言は仕様どおり */
const RELATED_PAGES = [
  {
    href: "/debut",
    label: "デビュー年別VTuber一覧",
    description: "デビューした年ごとに、VTuberを登録者数の多い順に見比べられます。",
  },
  {
    href: "/ranking",
    label: "登録者数ランキング",
    description: "YouTube登録者数や急上昇など、VTuberのランキングを確認できます。",
  },
  {
    href: "/office",
    label: "事務所から探す",
    description: "所属事務所ごとに、メンバーと登録者数をまとめて確認できます。",
  },
  {
    href: "/vtuber",
    label: "VTuber一覧",
    description: "登録されているVTuberを名前や事務所から探して、詳細を見られます。",
  },
] as const;

async function loadGroups(): Promise<{
  groups: MilestoneGroup[];
  asOf: string | null;
  failed: boolean;
}> {
  try {
    const items = await getUpcomingMilestones();
    const groups = buildMilestoneGroups(items);
    let latest: UpcomingMilestone["asOf"] | null = null;
    for (const item of items) {
      const key = item.asOf.year * 10000 + item.asOf.month * 100 + item.asOf.day;
      const latestKey = latest
        ? latest.year * 10000 + latest.month * 100 + latest.day
        : -1;
      if (key > latestKey) latest = item.asOf;
    }
    const asOf = latest
      ? `${latest.year}${String(latest.month).padStart(2, "0")}${String(latest.day).padStart(2, "0")}`
      : null;
    return { groups, asOf, failed: false };
  } catch {
    return { groups: [], asOf: null, failed: true };
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const { groups, failed } = await loadGroups();
  const total = groups.reduce((sum, g) => sum + g.items.length, 0);
  const metadata: Metadata = {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: "/milestones" },
  };
  if (!failed && total === 0) {
    metadata.robots = { index: false, follow: true };
  }
  return metadata;
}

function formatAsOf(ymd: string): string {
  return `${Number(ymd.slice(0, 4))}年${Number(ymd.slice(4, 6))}月${Number(ymd.slice(6, 8))}日`;
}

export default async function MilestonesPage() {
  const { groups, asOf, failed } = await loadGroups();

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6">
      <h1 className="mb-2 text-xl font-bold">
        もうすぐ節目の登録者数に届くVTuber
      </h1>
      <p className="mb-2 text-sm text-zinc-600 dark:text-zinc-300">
        {`直近 30 日の登録者の伸びから、もうすぐ 100 万人・50 万人・10 万人に届きそうな VTuber を予測しています${asOf ? `（${formatAsOf(asOf)}時点）` : ""}。`}
      </p>
      <p className="mb-6 text-xs text-zinc-500">
        伸びが今のペースで続いた場合の目安です
      </p>

      {failed ? (
        <p className="text-sm text-zinc-500">
          データの取得に失敗しました。時間をおいて再度お試しください。
        </p>
      ) : (
        groups.map((group) => (
          <section key={group.milestone} className="mb-8">
            <h2 className="mb-3 text-lg font-bold">
              {`${GROUP_LABELS[group.milestone] ?? `${formatNumber(group.milestone)}人`}まで あと少し`}
            </h2>
            {group.items.length === 0 ? (
              <p className="text-sm text-zinc-500">
                現在、予測に該当するVTuberはいません。
              </p>
            ) : (
              <ol className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white shadow-sm dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
                {group.items.map((item, i) => (
                  <li
                    key={item.channelId}
                    className="flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="w-6 shrink-0 text-xs tabular-nums text-zinc-500">
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <Link
                          href={`/vtuber/${item.channelId}`}
                          className="block truncate text-sm font-semibold hover:text-violet-600 hover:underline dark:hover:text-violet-400"
                        >
                          {item.name}
                        </Link>
                        <p className="truncate text-xs text-zinc-500">
                          {item.office || "個人"}
                        </p>
                      </div>
                    </div>
                    <div className="pl-8 text-xs sm:pl-0 sm:text-right">
                      <p className="tabular-nums text-zinc-600 dark:text-zinc-300">
                        {`現在 ${formatNumber(item.current)}人`}
                        <span className="ml-2 font-semibold text-violet-600 dark:text-violet-400">
                          {`あと ${formatNumber(item.remaining)} 人`}
                        </span>
                      </p>
                      <p className="text-zinc-500">
                        {`${item.eta.year}年${item.eta.month}月ごろ（約${item.days}日後）`}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ))
      )}

      <section aria-labelledby="milestones-related-title" className="mt-8">
        <h2 id="milestones-related-title" className="mb-2 text-lg font-bold">
          関連ページ
        </h2>
        <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white shadow-sm dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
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

      <DataSourceNote {...(asOf ? { updatedAt: asOf } : {})} />
    </main>
  );
}
