import Link from "next/link";
import { formatCompact, formatNumber } from "@/lib/format";
import {
  formatUpdatedDateShort,
  type RankingSummaryData,
} from "@/lib/ranking-summary";

const linkClass =
  "font-medium text-blue-600 hover:underline dark:text-blue-400";

function PersonLink({
  channelId,
  name,
}: {
  channelId: string;
  name: string;
}) {
  return (
    <Link href={`/vtuber/${encodeURIComponent(channelId)}`} className={linkClass}>
      {name}
    </Link>
  );
}

/**
 * ランキング表の上に出す要約文。
 * データの更新日が無い、または登録者数 1 位が取れないときは何も出さない。
 */
export function RankingSummary({ data }: { data: RankingSummaryData }) {
  const date = formatUpdatedDateShort(data.updatedYmd);
  const top = data.topSubscriber;
  if (!date || !top) return null;
  const growth = data.topGrowth;

  return (
    <p
      className="mb-4 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm leading-7 text-zinc-700 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
    >
      {date}時点の登録者数1位は
      <PersonLink channelId={top.channelId} name={top.name} />（
      {formatCompact(top.count)}人）。
      {growth && (
        <>
          今週の増加数1位は
          <PersonLink channelId={growth.channelId} name={growth.name} />
          （+{formatNumber(growth.growth)}人）
        </>
      )}
      。
    </p>
  );
}
