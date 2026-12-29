import { formatCompact, formatNumber } from "@/lib/format";
import type { SubscriberDistribution } from "@/lib/rankingStats";

type RankingDistributionProps = {
  /** 分布データ。null または 0 件のときは欄全体を出さない */
  stats: SubscriberDistribution | null;
  /** 見出しに入れる日付（例: 12月28日）。ランキングの更新日と同じ値 */
  dateLabel: string;
};

/** 登録者数の分布（Server Component）。データが無いときは何も出さない */
export function RankingDistribution({
  stats,
  dateLabel,
}: RankingDistributionProps) {
  if (!stats || stats.total <= 0) return null;

  return (
    <section
      aria-labelledby="ranking-distribution-heading"
      className="mb-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h2
        id="ranking-distribution-heading"
        className="mb-2 text-lg font-bold text-zinc-900 dark:text-zinc-100"
      >
        登録者数の分布（{dateLabel}時点）
      </h2>
      <p className="mb-3 text-sm leading-7 text-zinc-700 dark:text-zinc-300">
        登録者数の中央値は約{formatCompact(stats.median)}人です。
        上位10%の境目は約{formatCompact(stats.top10Threshold)}
        人で、これ以上の登録者数がある{formatNumber(stats.total)}
        人中の上位10%にあたります。
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[20rem] text-sm">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/50">
              <th scope="col" className="px-3 py-2 text-left font-medium">
                登録者数の帯
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                人数
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                全体に占める割合
              </th>
            </tr>
          </thead>
          <tbody>
            {stats.bands.map((band) => (
              <tr
                key={band.key}
                className="border-b border-zinc-100 dark:border-zinc-800"
              >
                <th
                  scope="row"
                  className="px-3 py-2.5 text-left font-medium text-zinc-900 dark:text-zinc-100"
                >
                  {band.label}
                </th>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {formatNumber(band.count)}人
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {band.percent.toFixed(1)}%
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="text-zinc-600 dark:text-zinc-300">
              <th scope="row" className="px-3 py-2.5 text-left font-medium">
                合計
              </th>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {formatNumber(stats.total)}人
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">100.0%</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-2 text-xs text-zinc-500">
        事務所の公式チャンネルと、登録者数を取得できないチャンネルは除いて集計しています。
      </p>
    </section>
  );
}
