import Link from "next/link";
import { Cake, ChevronRight } from "lucide-react";

type BirthdayMonthLinkProps = {
  /** 今月（1〜12）。サーバー側で JST から算出して渡す */
  month: number;
};

/**
 * 今月生まれの VTuber 一覧（/events/month/{月}）への導線（Server Component）。
 * 既存ページへのリンクのみで、新しいページ・データ取得は追加しない。
 */
export function BirthdayMonthLink({ month }: BirthdayMonthLinkProps) {
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;

  return (
    <section aria-label="今月生まれのVTuber">
      <Link
        href={`/events/month/${month}`}
        className="inline-flex min-h-11 touch-manipulation items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-900 transition hover:border-violet-400 active:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-violet-500 dark:active:bg-zinc-800"
      >
        <Cake
          size={18}
          aria-hidden="true"
          className="shrink-0 text-violet-600 dark:text-violet-400"
        />
        <span>{month}月生まれのVTuber一覧</span>
        <ChevronRight
          size={16}
          aria-hidden="true"
          className="shrink-0 text-zinc-400 dark:text-zinc-500"
        />
      </Link>
      <p className="mt-1 text-xs text-zinc-500">
        推しの誕生日をチェックできます。誕生日が近いVTuberの登録者数も確認できます。
      </p>
    </section>
  );
}
