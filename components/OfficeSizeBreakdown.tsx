import { formatNumber } from "@/lib/format";
import {
  computeOfficeSizeBreakdown,
  MIN_MEMBERS_FOR_SCALE_TABLE,
} from "@/lib/office-stats";

type Props = {
  /** 画面に出す事務所名（個人は「個人勢」） */
  officeName: string;
  /** 公式チャンネルを除いた所属メンバーの登録者数（未取得は 0 などで渡してよい） */
  subscriberCounts: number[];
};

function formatRatio(ratio: number): string {
  return `${ratio.toFixed(1)}%`;
}

export default function OfficeSizeBreakdown({
  officeName,
  subscriberCounts,
}: Props) {
  const data = computeOfficeSizeBreakdown(subscriberCounts);
  if (data.memberCount === 0) return null;

  const summary = data.topBucket
    ? `${officeName}には${formatNumber(data.memberCount)}人が所属し、最も多いのは${data.topBucket.label}（${formatNumber(data.topBucket.count)}人）です。`
    : `${officeName}には${formatNumber(data.memberCount)}人が所属しています。`;

  const showTable =
    data.memberCount >= MIN_MEMBERS_FOR_SCALE_TABLE && data.measuredCount > 0;

  return (
    <section className="mb-6" aria-labelledby="office-size-heading">
      <h2 id="office-size-heading" className="mb-3 text-base font-bold">
        登録者規模別の内訳
      </h2>
      <p className="mb-3 text-sm leading-7 text-zinc-700 dark:text-zinc-200">
        {summary}
      </p>
      {showTable && (
        <>
          <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                {officeName}の登録者規模別の内訳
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
                {data.buckets.map((bucket) => (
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
          {data.unknownCount > 0 && (
            <p className="mt-2 text-xs leading-6 text-zinc-500">
              登録者数が未取得の{formatNumber(data.unknownCount)}
              人は除いています。
            </p>
          )}
        </>
      )}
    </section>
  );
}
