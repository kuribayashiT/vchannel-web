import { Target } from "lucide-react";
import { formatCompact, formatNumber } from "@/lib/format";
import {
  estimateMilestone,
  getTransitionSpanDays,
  MILESTONES,
} from "@/lib/milestone";

type MilestoneForecastProps = {
  /** 表示名（displayVtuberName 済み） */
  name: string;
  current: number;
  /** { "YYYYMMDD": 登録者数 } */
  transition: Record<string, number>;
};

export function MilestoneForecast({
  name,
  current,
  transition,
}: MilestoneForecastProps) {
  const estimate = estimateMilestone(transition, current);
  const spanDays = getTransitionSpanDays(transition);
  if (!estimate || spanDays === null) return null;

  const { milestone, remaining, dailyGain, days, eta } = estimate;

  let previous = 0;
  for (const m of MILESTONES) {
    if (m <= current) previous = m;
  }
  const range = milestone - previous;
  const rawPct = range > 0 ? ((current - previous) / range) * 100 : 0;
  const pct = Math.min(100, Math.max(0, Math.round(rawPct)));

  return (
    <section
      aria-label={`${name}の次の登録者数の節目`}
      className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="mb-2 flex items-center gap-1.5">
        <Target size={16} aria-hidden="true" className="shrink-0 text-violet-500" />
        <h2 className="text-sm font-semibold">次の節目</h2>
      </div>
      <p className="break-words text-base font-bold tabular-nums">
        {`登録者数${formatCompact(milestone)}人まで、あと${formatNumber(remaining)}人`}
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="次の節目までの進捗"
        className="my-2 h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
      >
        <div
          className="h-full rounded-full bg-violet-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="break-words text-xs text-zinc-500">
        {`直近${spanDays}日の増加ペース（1日あたり約${formatNumber(Math.round(dailyGain))}人）が続くと、${eta.year}年${eta.month}月ごろ（約${days}日後）に届く見込みです。あくまで目安です。`}
      </p>
    </section>
  );
}
