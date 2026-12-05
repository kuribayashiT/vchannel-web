import Link from "next/link";
import { Building2, Trophy } from "lucide-react";
import { formatNumber } from "@/lib/format";

type RankChipsProps = {
  overall: number;
  total: number;
  office?: string;
  inOffice?: number;
  officeTotal?: number;
};

const BASE_CLASS =
  "inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition hover:border-violet-400 touch-manipulation";
const NORMAL_CLASS =
  "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200";
const TOP_CLASS =
  "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300";

function chipClass(rank: number): string {
  return `${BASE_CLASS} ${rank >= 1 && rank <= 3 ? TOP_CLASS : NORMAL_CLASS}`;
}

function isPositive(n: number | undefined): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

export function RankChips({
  overall,
  total,
  office,
  inOffice,
  officeTotal,
}: RankChipsProps) {
  const officeName = office?.trim() ?? "";
  const showOffice =
    officeName !== "" &&
    officeName !== "個人" &&
    isPositive(inOffice) &&
    isPositive(officeTotal);
  const showOverall = isPositive(overall) && isPositive(total);

  if (!showOverall && !showOffice) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {showOverall && (
        <Link href="/ranking" className={chipClass(overall)}>
          <Trophy size={14} aria-hidden="true" className="shrink-0" />
          <span className="whitespace-nowrap">
            {`登録者数 全体${formatNumber(overall)}位`}
          </span>
          <span className="shrink-0 text-[11px] font-normal text-zinc-500 tabular-nums">
            {`/${formatNumber(total)}人`}
          </span>
        </Link>
      )}
      {showOffice && (
        <Link href="/ranking" className={chipClass(inOffice)}>
          <Building2 size={14} aria-hidden="true" className="shrink-0" />
          <span className="max-w-[14rem] truncate">
            {`${officeName}内 ${formatNumber(inOffice)}位`}
          </span>
          <span className="shrink-0 text-[11px] font-normal text-zinc-500 tabular-nums">
            {`/${formatNumber(officeTotal)}人`}
          </span>
        </Link>
      )}
    </div>
  );
}
