import Link from "next/link";
import { formatCompact, formatNumber } from "@/lib/format";

export type OfficeSummaryTableRow = {
  officeKey: string;
  name: string;
  memberCount: number;
  totalSubscribers: number;
  medianSubscribers: number;
};

type OfficeSummaryTableProps = {
  rows: OfficeSummaryTableRow[];
};

/** 事務所別の登録者数まとめ（Server Component）。行が無いときは何も出さない */
export function OfficeSummaryTable({ rows }: OfficeSummaryTableProps) {
  if (rows.length === 0) return null;
  const shown = rows.slice(0, 10);
  return (
    <section
      aria-labelledby="office-summary-heading"
      className="mb-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h2
        id="office-summary-heading"
        className="mb-2 text-lg font-bold text-zinc-900 dark:text-zinc-100"
      >
        事務所別の登録者数まとめ
      </h2>
      <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-300">
        登録者数の合計が大きい事務所を10件まとめました。データは毎日更新しています。
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[28rem] text-sm">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/50">
              <th scope="col" className="px-3 py-2 text-left font-medium">
                事務所名
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                所属人数
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                登録者数合計
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                中央値
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr
                key={row.officeKey}
                className="border-b border-zinc-100 last:border-b-0 dark:border-zinc-800"
              >
                <td className="max-w-[14rem] px-3 py-2.5">
                  <Link
                    href={`/office/${encodeURIComponent(row.officeKey)}`}
                    className="block truncate font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {row.name}
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {formatNumber(row.memberCount)}人
                </td>
                <td
                  className="px-3 py-2.5 text-right tabular-nums"
                  title={`${formatNumber(row.totalSubscribers)}人`}
                >
                  {formatCompact(row.totalSubscribers)}人
                </td>
                <td
                  className="px-3 py-2.5 text-right tabular-nums"
                  title={`${formatNumber(row.medianSubscribers)}人`}
                >
                  {formatCompact(row.medianSubscribers)}人
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
