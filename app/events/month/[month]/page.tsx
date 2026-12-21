import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DataSourceNote } from "@/components/DataSourceNote";
import { allDateSlugs, parseDateSlug, pad2 } from "@/lib/events";
import { getCachedSortedEventsMapByDateSlug } from "@/lib/events-data";
import { GcsFetchError } from "@/lib/gcs";
import { getCachedVTuberPageData } from "@/lib/server-data";
import { SITE_URL } from "@/lib/site";
import { displayVtuberName } from "@/lib/vtuberName";
import type { VEvent } from "@/types";

type PageProps = {
  params: Promise<{ month: string }>;
};

type DayEntry = {
  slug: string;
  month: number;
  day: number;
  events: VEvent[];
};

type BirthdayDayCount = {
  slug: string;
  month: number;
  day: number;
  count: number;
};

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const BIRTHDAY_TOP_LIMIT = 5;

function parseMonthParam(raw: string): number | null {
  if (!/^(?:[1-9]|1[0-2])$/.test(raw)) return null;
  return Number(raw);
}

function collectDays(
  month: number,
  sortedEventsMap: Map<string, VEvent[]>,
): DayEntry[] {
  const prefix = `${pad2(month)}-`;
  const out: DayEntry[] = [];
  for (const slug of allDateSlugs()) {
    if (!slug.startsWith(prefix)) continue;
    const parsed = parseDateSlug(slug);
    if (!parsed) continue;
    const events = sortedEventsMap.get(slug) ?? [];
    if (events.length === 0) continue;
    out.push({ slug, month: parsed.month, day: parsed.day, events });
  }
  return out;
}

function buildSummary(month: number, days: DayEntry[]): string {
  let birthdays = 0;
  let anniversaries = 0;
  for (const entry of days) {
    for (const event of entry.events) {
      if (event.eventType === "birthday") birthdays += 1;
      else if (event.eventType === "createAt") anniversaries += 1;
    }
  }
  return `${month}月に誕生日を迎えるVTuberは${birthdays}人、デビュー記念日を迎えるVTuberは${anniversaries}人です。`;
}

/** 日ごとの誕生日の人数（人数0の日は含めない）。人数の多い順、同数なら日付の早い順 */
function rankBirthdayDays(days: DayEntry[]): BirthdayDayCount[] {
  const counts: BirthdayDayCount[] = [];
  for (const entry of days) {
    const count = entry.events.filter(
      (event) => event.eventType === "birthday",
    ).length;
    if (count <= 0) continue;
    counts.push({
      slug: entry.slug,
      month: entry.month,
      day: entry.day,
      count,
    });
  }
  return counts.sort(
    (a, b) => b.count - a.count || a.month - b.month || a.day - b.day,
  );
}

async function getSubscriberMap(): Promise<Map<string, number>> {
  try {
    const { directoryItems } = await getCachedVTuberPageData();
    return new Map(
      directoryItems.map((item) => [item.channelId, item.subscriberCount]),
    );
  } catch {
    return new Map();
  }
}

async function topNames(days: DayEntry[], maxCount = 3): Promise<string[]> {
  const subscribers = await getSubscriberMap();
  const seen = new Set<string>();
  const unique: { name: string; count: number; order: number }[] = [];
  let order = 0;
  for (const entry of days) {
    for (const event of entry.events) {
      const key = event.channelId || event.name;
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push({
        name: displayVtuberName(event.name),
        count: subscribers.get(event.channelId) ?? -1,
        order: order++,
      });
    }
  }
  return unique
    .sort((a, b) => b.count - a.count || a.order - b.order)
    .slice(0, maxCount)
    .map((item) => item.name);
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { month: rawMonth } = await params;
  const month = parseMonthParam(rawMonth);
  if (month === null) {
    return {
      title: "イベントが見つかりません",
      robots: { index: false, follow: false },
    };
  }

  const baseTitle = `${month}月が誕生日のVTuber一覧`;
  let days: DayEntry[];
  try {
    days = collectDays(month, await getCachedSortedEventsMapByDateSlug());
  } catch (error) {
    if (!(error instanceof GcsFetchError)) throw error;
    return { title: baseTitle };
  }

  const names = await topNames(days, 3);
  const title =
    names.length > 0 ? `${baseTitle}（${names.join("・")}ほか）` : baseTitle;
  const canonical = `/events/month/${month}`;
  return {
    title,
    description: buildSummary(month, days),
    alternates: { canonical },
    openGraph: { title, url: canonical },
    twitter: { title },
  };
}

export default async function EventMonthPage({ params }: PageProps) {
  const { month: rawMonth } = await params;
  const month = parseMonthParam(rawMonth);
  if (month === null) notFound();

  let days: DayEntry[] = [];
  let failed = false;
  try {
    days = collectDays(month, await getCachedSortedEventsMapByDateSlug());
  } catch (error) {
    if (!(error instanceof GcsFetchError)) throw error;
    failed = true;
  }

  const prev = month === 1 ? 12 : month - 1;
  const next = month === 12 ? 1 : month + 1;
  const linkClass = "text-blue-600 hover:underline dark:text-blue-400";

  const birthdayDays = rankBirthdayDays(days);
  const birthdayTotal = birthdayDays.reduce((sum, d) => sum + d.count, 0);
  const birthdayTop = birthdayDays.slice(0, BIRTHDAY_TOP_LIMIT);
  const birthdayLeader = birthdayTop[0];

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "ホーム", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: "誕生日・周年カレンダー",
        item: `${SITE_URL}/events`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: `${month}月`,
        item: `${SITE_URL}/events/month/${month}`,
      },
    ],
  };

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <nav
        aria-label="パンくず"
        className="mb-3 flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-300"
      >
        <Link href="/" className={linkClass}>
          ホーム
        </Link>
        <span aria-hidden>›</span>
        <Link href="/events" className={linkClass}>
          誕生日・周年カレンダー
        </Link>
        <span aria-hidden>›</span>
        <span className="truncate text-zinc-800 dark:text-zinc-100">
          {month}月
        </span>
      </nav>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <h1 className="mb-3 text-2xl font-extrabold tracking-tight">
        {month}月が誕生日・デビュー記念日のVTuber一覧
      </h1>

      {failed ? (
        <p className="py-16 text-center text-zinc-500">読み込みに失敗しました</p>
      ) : (
        <>
          <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-300">
            {buildSummary(month, days)}
          </p>

          {birthdayLeader && (
            <section
              aria-labelledby="birthday-top5-heading"
              className="mb-8"
            >
              <h2
                id="birthday-top5-heading"
                className="mb-2 text-base font-bold"
              >
                {month}月の誕生日の多い日 TOP5
              </h2>
              <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-300">
                {month}月は合計{birthdayTotal}人が誕生日です。最も多いのは
                {birthdayLeader.month}月{birthdayLeader.day}日の
                {birthdayLeader.count}人です。
              </p>
              <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                <table className="w-full min-w-[20rem] text-left text-sm">
                  <thead className="bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-900">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        順位
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        日付
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2 text-right font-medium"
                      >
                        人数
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        日付ページ
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {birthdayTop.map((item, i) => (
                      <tr key={item.slug}>
                        <td className="px-3 py-2 tabular-nums">{i + 1}</td>
                        <td className="px-3 py-2">
                          <Link
                            href={`/events/${item.slug}`}
                            className={linkClass}
                          >
                            {item.month}月{item.day}日
                          </Link>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {item.count}人
                        </td>
                        <td className="px-3 py-2">
                          <Link
                            href={`/events/${item.slug}`}
                            className={linkClass}
                          >
                            {item.month}月{item.day}日のページへ
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {days.length === 0 && (
            <p className="py-3 text-sm text-zinc-500">
              該当するVTuberはいません
            </p>
          )}

          {days.map((entry) => (
            <section key={entry.slug} className="mb-8">
              <h2 className="mb-2 text-base font-bold">
                <Link href={`/events/${entry.slug}`} className={linkClass}>
                  {entry.month}月{entry.day}日
                </Link>
              </h2>
              <ul>
                {entry.events.map((event, i) => (
                  <li
                    key={`${event.channelId}-${event.eventType}-${i}`}
                    className="flex items-center gap-3 border-b border-zinc-200 py-2 dark:border-zinc-800"
                  >
                    {event.channelThumbnail && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={event.channelThumbnail}
                        alt=""
                        loading="lazy"
                        className="size-10 rounded-full object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {event.channelId ? (
                          <Link
                            href={`/vtuber/${event.channelId}`}
                            className={linkClass}
                          >
                            {displayVtuberName(event.name)}
                          </Link>
                        ) : (
                          displayVtuberName(event.name)
                        )}
                      </p>
                      <p className="truncate text-xs text-zinc-500">
                        {event.office}
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-pink-100 px-2 py-0.5 text-xs text-pink-700">
                      {event.eventType === "birthday" ? "誕生日" : "周年"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <nav
        aria-label="月の移動"
        className="mb-6 flex items-center justify-between text-sm"
      >
        <Link href={`/events/month/${prev}`} className={linkClass}>
          ← {prev}月
        </Link>
        <Link href="/events" className={linkClass}>
          カレンダーに戻る
        </Link>
        <Link href={`/events/month/${next}`} className={linkClass}>
          {next}月 →
        </Link>
      </nav>

      <section>
        <h2 className="mb-2 text-base font-bold">月ごとの一覧</h2>
        <ul className="flex flex-wrap gap-2">
          {MONTHS.map((m) => (
            <li key={m}>
              <Link
                href={`/events/month/${m}`}
                aria-current={m === month ? "page" : undefined}
                className={`inline-flex min-h-9 items-center rounded-full border px-3 text-xs ${
                  m === month
                    ? "border-violet-600 bg-violet-600 text-white"
                    : "border-zinc-200 text-zinc-600 hover:border-violet-400 dark:border-zinc-700 dark:text-zinc-300"
                }`}
              >
                {m}月
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <DataSourceNote />
    </main>
  );
}
