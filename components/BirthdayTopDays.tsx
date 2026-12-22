import Link from "next/link";
import type { BirthdayDayCount } from "@/lib/events";

type BirthdayTopDaysProps = {
  month: number;
  /** 人数の多い順（同数は日付の早い順）に並んだ上位の日。存在する日数分だけ */
  items: BirthdayDayCount[];
  /** その月の誕生日の合計人数 */
  total: number;
};

const linkClass = "text-blue-600 hover:underline dark:text-blue-400";

export function BirthdayTopDays({ month, items, total }: BirthdayTopDaysProps) {
  const leader = items[0];
  if (!leader) return null;

  return (
    <section aria-labelledby="birthday-top5-heading" className="mb-8">
      <h2 id="birthday-top5-heading" className="mb-2 text-base font-bold">
        {month}月に誕生日の多い日 TOP5
      </h2>
      <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-300">
        {month}月生まれは{total}人。最も多いのは{leader.month}月{leader.day}
        日の{leader.count}人です。
      </p>
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full min-w-[16rem] text-left text-sm">
          <thead className="bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                順位
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                日付
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                人数
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {items.map((item, i) => (
              <tr key={item.slug}>
                <td className="px-3 py-2 tabular-nums">{i + 1}</td>
                <td className="px-3 py-2">
                  <Link href={`/events/${item.slug}`} className={linkClass}>
                    {item.month}月{item.day}日
                  </Link>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {item.count}人
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
