import Link from "next/link";
import { formatCompact } from "@/lib/format";
import { displayVtuberName } from "@/lib/vtuberName";

export type HomeSummaryPerson = {
  channelId: string;
  name: string;
  /** 登録者数（1位）または週間の増加数（増加1位） */
  value: number;
};

type Props = {
  /** 取得済みデータの最新更新日（YYYY-MM-DD） */
  updatedYmd: string | null;
  topSubscriber: HomeSummaryPerson | null;
  topGrowth: HomeSummaryPerson | null;
};

function formatJaDate(ymd: string | null): string | null {
  if (!ymd) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${Number(match[1])}年${month}月${day}日`;
}

function PersonLink({ person }: { person: HomeSummaryPerson }) {
  const shortName = displayVtuberName(person.name) || person.name;
  return (
    <Link
      href={`/vtuber/${encodeURIComponent(person.channelId)}`}
      className="font-medium text-blue-700 hover:underline dark:text-blue-300"
    >
      {shortName}
    </Link>
  );
}

/**
 * トップの「今日のデータまとめ」カード（Server Component）。
 * 取れない行は出さず、3 行とも取れないときはカードごと出さない。
 */
export function HomeDataSummary({
  updatedYmd,
  topSubscriber,
  topGrowth,
}: Props) {
  const updatedLabel = formatJaDate(updatedYmd);
  const subscriber =
    topSubscriber && topSubscriber.channelId && topSubscriber.value > 0
      ? topSubscriber
      : null;
  const growth =
    topGrowth && topGrowth.channelId && topGrowth.value > 0 ? topGrowth : null;

  if (!updatedLabel && !subscriber && !growth) return null;

  return (
    <section
      aria-labelledby="home-data-summary-title"
      className="mb-6 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h2 id="home-data-summary-title" className="mb-2 text-base font-bold">
        今日のデータまとめ
      </h2>
      <ul className="space-y-1.5 text-sm text-zinc-700 dark:text-zinc-200">
        {updatedLabel && <li>データ更新日: {updatedLabel}</li>}
        {subscriber && (
          <li>
            登録者数1位: <PersonLink person={subscriber} />(
            {formatCompact(subscriber.value)}人)
          </li>
        )}
        {growth && (
          <li>
            今週の登録者増加1位: <PersonLink person={growth} />(+
            {formatCompact(growth.value)}人)
          </li>
        )}
      </ul>
    </section>
  );
}
