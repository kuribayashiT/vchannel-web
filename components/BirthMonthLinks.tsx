import Link from "next/link";
import { CalendarHeart } from "lucide-react";
import type { BirthMonthPeer } from "@/lib/birthdays";
import { formatCompact, formatNumber } from "@/lib/format";
import { displayVtuberName } from "@/lib/vtuberName";

type BirthMonthLinksProps = {
  /** 誕生月（1〜12） */
  month: number;
  /** その月生まれの人数（本人を含む） */
  total: number;
  /** 登録者数の多い順の他の VTuber（本人は除外済み） */
  peers: BirthMonthPeer[];
};

export function BirthMonthLinks({ month, total, peers }: BirthMonthLinksProps) {
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;

  return (
    <section
      aria-label={`${month}月生まれのVTuber`}
      className="mt-6 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h2 className="mb-2 flex items-center gap-1.5 text-base font-bold">
        <CalendarHeart size={16} aria-hidden className="shrink-0" />
        {month}月生まれのVTuber
      </h2>
      <p className="text-sm leading-7 text-zinc-700 dark:text-zinc-200">
        {month}月生まれのVTuberは全{formatNumber(total)}人。
        <Link
          href={`/events/month/${month}`}
          className="text-blue-600 hover:underline dark:text-blue-400"
        >
          同じ月の誕生日一覧を見る
        </Link>
      </p>
      {peers.length > 0 && (
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {peers.map((peer) => (
            <li key={peer.channelId} className="min-w-0">
              <Link
                href={`/vtuber/${peer.channelId}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 px-3 py-2 text-sm transition hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
              >
                <span className="min-w-0 truncate">
                  {displayVtuberName(peer.name)}
                </span>
                <span
                  className="shrink-0 text-xs tabular-nums text-zinc-500"
                  title={formatNumber(peer.subscriberCount)}
                >
                  登録者数 {formatCompact(peer.subscriberCount)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
