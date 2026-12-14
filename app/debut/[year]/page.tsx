import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { DataSourceNote } from "@/components/DataSourceNote";
import {
  getDebutYears,
  MIN_DEBUT_MEMBERS_FOR_INDEX,
  type DebutMember,
} from "@/lib/debut-data";
import { formatNumber } from "@/lib/format";
import { smallAvatar } from "@/lib/url";
import { displayVtuberName } from "@/lib/vtuberName";

type PageProps = { params: Promise<{ year: string }> };

const jstDate = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "long",
  day: "numeric",
});

/** JST の今日の日付（例: 2026年12月5日）。現在時刻を使うためキャッシュの中で作る */
async function getCachedTodayText(): Promise<string> {
  "use cache";
  cacheLife("hours");
  return jstDate.format(new Date());
}

function isYearParam(value: string): boolean {
  return /^\d{4}$/.test(value);
}

/** 事務所別の人数の上位 5 */
function topOffices(members: DebutMember[]): { office: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const m of members) {
    const office = m.office.trim();
    if (!office) continue;
    counts.set(office, (counts.get(office) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([office, count]) => ({ office, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
}

function formatDebutDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { year: yearParam } = await params;
  const canonical = `/debut/${yearParam}`;
  if (!isYearParam(yearParam)) {
    return {
      title: "ページが見つかりません",
      robots: { index: false, follow: true },
    };
  }
  const year = Number(yearParam);
  const years = await getDebutYears();
  const entry = years.find((y) => y.year === year);
  if (!entry || entry.members.length === 0) {
    return {
      title: "ページが見つかりません",
      robots: { index: false, follow: true },
    };
  }

  const title = `${year}年デビューのVTuber一覧｜登録者数ランキング`;
  const top = entry.members[0];
  const description = `${year}年にデビューした VTuber ${entry.members.length} 人を、登録者数が多い順に並べています。最も登録者が多いのは ${displayVtuberName(top.name)}（${formatNumber(top.subscriberCount)}人）です。`;
  const noindex = entry.members.length < MIN_DEBUT_MEMBERS_FOR_INDEX;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function DebutYearPage({ params }: PageProps) {
  const { year: yearParam } = await params;
  if (!isYearParam(yearParam)) notFound();
  const year = Number(yearParam);

  const years = await getDebutYears();
  const entry = years.find((y) => y.year === year);
  if (!entry || entry.members.length === 0) notFound();

  const today = await getCachedTodayText();
  const members = entry.members;
  const top = members[0];
  const offices = topOffices(members);
  const hasPrev = years.some((y) => y.year === year - 1);
  const hasNext = years.some((y) => y.year === year + 1);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <nav
        aria-label="パンくず"
        className="mb-3 flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-300"
      >
        <Link href="/" className="text-blue-600 hover:underline dark:text-blue-400">
          ホーム
        </Link>
        <span aria-hidden>›</span>
        <Link
          href="/debut"
          className="text-blue-600 hover:underline dark:text-blue-400"
        >
          デビュー年別
        </Link>
        <span aria-hidden>›</span>
        <span className="text-zinc-800 dark:text-zinc-100">{year}年</span>
      </nav>

      <h1 className="mb-2 text-2xl font-extrabold tracking-tight">
        {year}年デビューのVTuber一覧（登録者数順）
      </h1>
      <p className="mb-2 text-sm leading-7 text-zinc-700 dark:text-zinc-200">
        {`${year}年にデビューした VTuber ${members.length} 人を、登録者数が多い順に並べています（${today}時点）。最も登録者が多いのは ${displayVtuberName(top.name)}（${formatNumber(top.subscriberCount)}人）です。`}
      </p>
      {offices.length > 0 && (
        <p className="mb-4 text-sm leading-7 text-zinc-700 dark:text-zinc-200">
          {`事務所別：${offices.map((o) => `${o.office} ${o.count}人`).join("、")}`}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full min-w-[32rem] text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500 dark:border-zinc-800">
              <th scope="col" className="px-3 py-2 font-medium">
                順位
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                名前
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                事務所
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                デビュー日
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                登録者数
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {members.map((member, i) => (
              <tr key={member.channelId}>
                <td className="px-3 py-2 tabular-nums text-zinc-500">{i + 1}</td>
                <td className="px-3 py-2">
                  <Link
                    href={`/vtuber/${member.channelId}`}
                    className="flex min-w-0 items-center gap-2 hover:text-violet-600 hover:underline dark:hover:text-violet-300"
                  >
                    {member.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={smallAvatar(member.thumbnail, 64)}
                        alt=""
                        className="size-8 shrink-0 rounded-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <span
                        aria-hidden
                        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[11px] font-semibold text-zinc-500 dark:bg-zinc-800"
                      >
                        {member.name.slice(0, 1)}
                      </span>
                    )}
                    <span className="truncate">{displayVtuberName(member.name)}</span>
                  </Link>
                </td>
                <td className="px-3 py-2 text-zinc-600 dark:text-zinc-300">
                  {member.office || "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-zinc-600 dark:text-zinc-300">
                  {formatDebutDate(member.debut)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">
                  {formatNumber(member.subscriberCount)}人
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav
        aria-label="前後の年"
        className="mt-6 flex items-center justify-between gap-3 text-sm"
      >
        {hasPrev ? (
          <Link
            href={`/debut/${year - 1}`}
            className="text-blue-600 hover:underline dark:text-blue-400"
          >
            ← {year - 1}年
          </Link>
        ) : (
          <span />
        )}
        <Link
          href="/debut"
          className="text-zinc-600 hover:underline dark:text-zinc-300"
        >
          デビュー年別 一覧
        </Link>
        {hasNext ? (
          <Link
            href={`/debut/${year + 1}`}
            className="text-blue-600 hover:underline dark:text-blue-400"
          >
            {year + 1}年 →
          </Link>
        ) : (
          <span />
        )}
      </nav>

      <DataSourceNote />
    </main>
  );
}
