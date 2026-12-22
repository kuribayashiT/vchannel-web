import Link from "next/link";
import { formatCompact, formatNumber } from "@/lib/format";
import type { NearbyRankRow } from "@/lib/nearby-rank";
import { displayVtuberName } from "@/lib/vtuberName";

type NearbyRankTableProps = {
  rows: NearbyRankRow[];
  /** 事務所名（見出しの補足に使う） */
  office?: string;
};

function formatDiff(diff: number): string {
  if (diff === 0) return "±0";
  const text = formatCompact(Math.abs(diff));
  return diff > 0 ? `+${text}` : `-${text}`;
}

export function NearbyRankTable({ rows, office }: NearbyRankTableProps) {
  if (rows.length < 2) return null;

  return (
    <section aria-label="登録者数が近いメンバー" className="mb-5">
      <h2 className="mb-1 text-base font-bold">登録者数が近いメンバー</h2>
      {office && (
        <p className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">
          {office}内の登録者数順で、前後のメンバーとの差を表示しています。
        </p>
      )}
      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full min-w-[20rem] text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium">
                事務所内順位
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                名前
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3 py-2 text-right font-medium"
              >
                登録者数
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3 py-2 text-right font-medium"
              >
                本人との差
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {rows.map((row) => {
              const shown = displayVtuberName(row.name);
              return (
                <tr
                  key={row.channelId}
                  aria-current={row.isSelf ? "true" : undefined}
                  className={
                    row.isSelf
                      ? "bg-violet-50 font-bold text-violet-900 dark:bg-violet-950/30 dark:text-violet-200"
                      : ""
                  }
                >
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                    {formatNumber(row.rank)}位
                  </td>
                  <td className="max-w-[10rem] px-3 py-2 sm:max-w-xs">
                    {row.isSelf ? (
                      <span className="block truncate">
                        {shown}
                        <span className="ml-1 text-xs font-semibold">（本人）</span>
                      </span>
                    ) : (
                      <Link
                        href={`/vtuber/${row.channelId}`}
                        className="block truncate text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {shown}
                      </Link>
                    )}
                  </td>
                  <td
                    className="whitespace-nowrap px-3 py-2 text-right tabular-nums"
                    title={formatNumber(row.subscriberCount)}
                  >
                    {formatCompact(row.subscriberCount)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${
                      row.isSelf
                        ? ""
                        : row.diff > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-sky-600 dark:text-sky-400"
                    }`}
                    title={row.isSelf ? undefined : formatNumber(Math.abs(row.diff))}
                  >
                    {row.isSelf ? "—" : formatDiff(row.diff)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
