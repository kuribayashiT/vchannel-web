import Link from "next/link";
import { formatCompact, formatNumber } from "@/lib/format";
import { computeSizeBandSummary } from "@/lib/size-band";
import type { VTuberIndexItem } from "@/types";

type SizeBandSummaryProps = {
  items: VTuberIndexItem[];
};

/** 登録者数の規模別の人数表（Server Component。集計はサーバーで行う） */
export function SizeBandSummary({ items }: SizeBandSummaryProps) {
  const { total, rows } = computeSizeBandSummary(items, 3);
  if (total === 0) return null;

  return (
    <section
      aria-labelledby="size-band-summary-title"
      className="mt-5 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h2
        id="size-band-summary-title"
        className="text-base font-bold tracking-tight"
      >
        登録者数の規模から探す
      </h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
              <th scope="col" className="py-2 pr-3 font-medium">
                区分
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                人数
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                割合
              </th>
              <th scope="col" className="py-2 pl-3 font-medium">
                上位3人
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {rows.map((row) => (
              <tr key={row.key} className="align-top">
                <th
                  scope="row"
                  className="whitespace-nowrap py-2 pr-3 text-left font-semibold"
                >
                  {row.label}
                </th>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatNumber(row.count)}人
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {row.percent.toFixed(1)}%
                </td>
                <td className="py-2 pl-3">
                  {row.top.length === 0 ? (
                    <span className="text-xs text-zinc-400">—</span>
                  ) : (
                    <ul className="flex flex-wrap gap-x-3 gap-y-1">
                      {row.top.map((member) => (
                        <li key={member.channelId} className="min-w-0">
                          <Link
                            href={`/vtuber/${encodeURIComponent(member.channelId)}`}
                            className="inline-block max-w-[12rem] truncate align-bottom text-xs text-blue-600 hover:underline dark:text-blue-400"
                            title={`${member.name}（${formatCompact(member.subscriberCount)}人）`}
                          >
                            {member.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
        登録者数は YouTube の公開データをもとに毎日更新しています。
      </p>
    </section>
  );
}
