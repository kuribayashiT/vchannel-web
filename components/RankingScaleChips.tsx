"use client";

export type ScaleKey = "all" | "m100" | "m50" | "m10" | "under10";

type ScaleDef = {
  key: ScaleKey;
  label: string;
  /** この値以上 */
  min: number;
  /** この値未満（上限なしは Infinity） */
  max: number;
};

/** 表示順と文言（仕様どおり） */
export const SCALES: ScaleDef[] = [
  { key: "all", label: "すべて", min: 0, max: Infinity },
  { key: "m100", label: "100万人以上", min: 1_000_000, max: Infinity },
  { key: "m50", label: "50万〜100万人", min: 500_000, max: 1_000_000 },
  { key: "m10", label: "10万〜50万人", min: 100_000, max: 500_000 },
  { key: "under10", label: "10万人未満", min: 0, max: 100_000 },
];

/** 登録者数が規模に当てはまるか。登録者数が不明なときは「すべて」以外では除外する */
export function matchesScale(
  count: number | undefined,
  key: ScaleKey,
): boolean {
  if (key === "all") return true;
  if (count === undefined || !Number.isFinite(count)) return false;
  const def = SCALES.find((s) => s.key === key);
  if (!def) return true;
  return count >= def.min && count < def.max;
}

type RankingScaleChipsProps = {
  value: ScaleKey;
  onChange: (key: ScaleKey) => void;
  /** 該当人数 */
  count: number;
};

export function RankingScaleChips({
  value,
  onChange,
  count,
}: RankingScaleChipsProps) {
  return (
    <div className="mb-3">
      <p className="mb-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-300">
        登録者規模で絞り込む
      </p>
      <div
        role="group"
        aria-label="登録者規模で絞り込む"
        className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
      >
        {SCALES.map((s) => {
          const selected = s.key === value;
          return (
            <button
              key={s.key}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(s.key)}
              className={`inline-flex min-h-11 shrink-0 touch-manipulation items-center whitespace-nowrap rounded-full border px-4 text-sm transition ${
                selected
                  ? "border-violet-600 bg-violet-600 text-white"
                  : "border-zinc-200 text-zinc-600 hover:border-violet-400 dark:border-zinc-700 dark:text-zinc-300"
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>
      <p
        aria-live="polite"
        className="mt-1 text-xs tabular-nums text-zinc-500"
      >
        該当 {count.toLocaleString("ja-JP")} 人
      </p>
    </div>
  );
}
