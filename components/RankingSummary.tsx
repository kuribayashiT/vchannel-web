type RankingSummaryProps = {
  /** 要約文（サーバーで作成済みの文字列） */
  summary: string;
  /** 更新日の表示用文字列（例: 2026年12月21日） */
  updated: string;
};

/**
 * ランキングの読み方の直後に出す、更新日つきの要約文。
 * props は文字列だけ。要約文が空のときは何も出さない。
 */
export function RankingSummary({ summary, updated }: RankingSummaryProps) {
  if (!summary) return null;
  return (
    <div className="mt-6">
      <p className="text-sm leading-7 text-zinc-700 dark:text-zinc-300">
        {summary}
      </p>
      {updated && (
        <p className="mt-1 text-xs text-zinc-500">更新日: {updated}</p>
      )}
    </div>
  );
}
