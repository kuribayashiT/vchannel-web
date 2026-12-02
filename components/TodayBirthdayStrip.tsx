"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Cake, ChevronRight } from "lucide-react";
import { SafeImage } from "@/components/SafeImage";
import { formatDateSlug, todayJstParts } from "@/lib/events";
import { avatarInitial, ytThumbUrl } from "@/lib/thumbnail";

type BirthdayDay = {
  slug: string;
  month: number;
  day: number;
  total: number;
  people: { channelId: string; name: string; thumb?: string }[];
};

const noopSubscribe = () => () => {};

function getTodaySlug(): string {
  const { m, d } = todayJstParts();
  return formatDateSlug(m, d);
}

function getServerSlug(): string | null {
  return null;
}

/**
 * 今日（JST）が誕生日の VTuber の帯。
 * サーバーは数日分を渡し、マウント後に今日の slug と一致するものだけを表示する。
 * マウント前・0 人の日は何も描画しない。
 */
export function TodayBirthdayStrip({ days }: { days: BirthdayDay[] }) {
  // サーバー描画・ハイドレーション中は null、マウント後に JST の今日の slug になる
  const todaySlug = useSyncExternalStore(
    noopSubscribe,
    getTodaySlug,
    getServerSlug,
  );
  if (!todaySlug) return null;

  const today = days.find((item) => item.slug === todaySlug);
  if (!today || today.total <= 0) return null;

  const rest = today.total - today.people.length;

  return (
    <div className="mb-6 min-h-14">
      <section
        aria-label="今日が誕生日のVTuber"
        className="flex min-h-14 items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-900/50 dark:bg-amber-950/20"
      >
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-amber-800 dark:text-amber-200">
          <Cake size={16} aria-hidden="true" className="shrink-0" />
          <span className="text-sm font-semibold">
            今日は{today.total}人の誕生日
          </span>
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {today.people.map((person) => (
            <Link
              key={person.channelId}
              href={`/vtuber/${person.channelId}`}
              title={person.name}
              aria-label={person.name}
              className="inline-flex shrink-0"
            >
              {person.thumb ? (
                <SafeImage
                  src={ytThumbUrl(person.thumb, 48)}
                  alt=""
                  loading="lazy"
                  className="size-8 rounded-full object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="inline-flex size-8 items-center justify-center rounded-full bg-amber-200 text-xs font-bold text-amber-900 dark:bg-amber-900/60 dark:text-amber-100"
                >
                  {avatarInitial(person.name)}
                </span>
              )}
            </Link>
          ))}
          {today.total > 5 && rest > 0 && (
            <span className="shrink-0 whitespace-nowrap text-xs text-zinc-600 dark:text-zinc-300">
              ほか{rest}人
            </span>
          )}
        </div>
        <Link
          href={`/events/${today.slug}`}
          className="inline-flex shrink-0 items-center whitespace-nowrap text-xs text-blue-600 hover:underline dark:text-blue-400"
        >
          すべて見る
          <ChevronRight size={14} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
