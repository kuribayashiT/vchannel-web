import { formatNumber } from "@/lib/format";
import {
  computeOfficeScaleStats,
  MIN_MEMBERS_FOR_SCALE_TABLE,
} from "@/lib/office-stats";

type Props = {
  /** 画面に出す事務所名（個人は「個人勢」） */
  officeName: string;
  /** 公式チャンネルを除いた所属メンバーの登録者数 */
  subscriberCounts: number[];
};

function formatRatio(ratio: number): string {
  return `${ratio.toFixed(1)}%`;
}

export default function OfficeScaleTable({ officeName, subscriberCounts }: Props) {
  if (subscriberCounts.length < MIN_MEMBERS_FOR_SCALE_TABLE) return null;
  const stats = computeOfficeScaleStats(subscriberCounts);
  if (!stats) return null;

  return (
    <section className="mb-6" aria-labelledby="office-scale-heading">
      <h2 id="office-scale-heading" className="mb-3 text-base font-bold">
        {officeName}の登録者規模別メンバー数
      </h2>
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            {officeName}の登録者規模別メンバー数
          </caption>
          <thead className="bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                規模
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                人数
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                割合
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {stats.buckets.map((bucket) => (
              <tr key={bucket.key}>
                <th scope="row" className="px-3 py-2 font-normal">
                  {bucket.label}
                </th>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatNumber(bucket.count)}人
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-zinc-600 dark:text-zinc-300">
                  {formatRatio(bucket.ratio)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm leading-7 text-zinc-700 dark:text-zinc-200">
        合計{formatNumber(stats.total)}人、登録者数の平均は約
        {formatNumber(stats.average)}人、中央値は約
        {formatNumber(stats.median)}人です。
      </p>
      <p className="mt-1 text-sm leading-7 text-zinc-700 dark:text-zinc-200">
        {officeName}には登録者10万人以上のVTuberが
        {formatNumber(stats.over100k)}人在籍しています。
      </p>
    </section>
  );
}
