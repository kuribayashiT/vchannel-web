"use client";

import { smallAvatar } from "@/lib/url";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useSelectedChannels } from "@/hooks/useSelection";
import { formatCompact, formatNumber } from "@/lib/format";
import type { SubscriberGrowthItem } from "@/types";

const MEDALS = ["🥇", "🥈", "🥉"];

/** VTuber 詳細への内部リンク。channelId が空ならリンクにせずテキスト表示のまま */
function ChannelLink({
  channelId,
  className,
  decorative = false,
  children,
}: {
  channelId: string;
  className: string;
  /** 名前リンクと重複するサムネイル側は読み上げ・Tab 移動から外す */
  decorative?: boolean;
  children: React.ReactNode;
}) {
  if (!channelId) {
    return <span className={className}>{children}</span>;
  }
  return (
    <Link
      href={`/vtuber/${encodeURIComponent(channelId)}`}
      className={className}
      tabIndex={decorative ? -1 : undefined}
      aria-hidden={decorative ? true : undefined}
    >
      {children}
    </Link>
  );
}

/** 週間の登録者増加数 TOP3。選択中の事務所があればその中で集計する */
export function GrowthTop3({ items }: { items: SubscriberGrowthItem[] }) {
  const { channelIds } = useSelectedChannels();
  const top = (
    channelIds.length === 0
      ? items
      : items.filter((i) => channelIds.includes(i.channelId))
  ).slice(0, 3);

  if (top.length === 0) return null;

  return (
    <section aria-label="今週の急上昇" className="mb-6">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-bold">今週の急上昇</h2>
        <Link href="/ranking" className="text-xs text-blue-600">
          もっと見る <ChevronRight size={14} className="inline" />
        </Link>
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {top.map((i, idx) => (
          <li key={i.channelId}>
            <div className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 shadow-sm transition-shadow hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900">
              <span className="text-xl">{MEDALS[idx]}</span>
              {i.thumbnail && (
                <ChannelLink
                  channelId={i.channelId}
                  className="flex shrink-0"
                  decorative
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={smallAvatar(i.thumbnail)}
                    referrerPolicy="no-referrer"
                    alt=""
                    loading="lazy"
                    className="size-10 shrink-0 rounded-full object-cover"
                  />
                </ChannelLink>
              )}
              <div className="min-w-0 flex-1">
                <ChannelLink
                  channelId={i.channelId}
                  className="block truncate text-sm font-medium hover:text-violet-600 hover:underline dark:hover:text-violet-300"
                >
                  {i.name}
                </ChannelLink>
                <p
                  className="text-xs font-bold text-emerald-600 dark:text-emerald-400"
                  title={`+${formatNumber(i.growth)}人`}
                >
                  +{formatCompact(i.growth)}人
                  <span className="ml-1 font-normal text-zinc-500">
                    +{i.rate.toFixed(2)}%
                  </span>
                </p>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
