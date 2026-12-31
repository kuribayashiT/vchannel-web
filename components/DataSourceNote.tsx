import Link from "next/link";

type DataSourceNoteProps = {
  /** YYYY-MM-DD または YYYYMMDD。取得できないページでは渡さない（行ごと出さない） */
  updatedAt?: string;
  /** 補足の注記（集計期間など）。任意 */
  items?: readonly string[];
  /**
   * default: 出典・更新頻度・編集方針リンクの共通注記（各ページの本文末尾に置く）
   * source: ガイド・月報の本文末尾に置く「データの出どころ」の小さな枠
   */
  variant?: "default" | "source";
};

/** `YYYY-MM-DD` / `YYYYMMDD` を `YYYY年M月D日` にする。不正な値は null */
export function formatUpdatedAt(value: string | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}年${month}月${day}日`;
}

const linkClass = "text-blue-600 hover:underline dark:text-blue-400";

export function DataSourceNote({
  updatedAt,
  items,
  variant = "default",
}: DataSourceNoteProps) {
  const updated = formatUpdatedAt(updatedAt);

  if (variant === "source") {
    return (
      <aside
        aria-label="データの出どころ"
        className="mt-8 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs leading-6 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
      >
        <h2 className="mb-1 text-xs font-bold text-zinc-700 dark:text-zinc-300">
          データの出どころ
        </h2>
        <p>
          YouTube Data APIで取得した登録者数・再生数、公開されている配信予定・プロフィール情報をもとに、Vちゃんねるが集計しています。
          <Link href="/editorial-policy" className={linkClass}>
            編集方針
          </Link>
        </p>
      </aside>
    );
  }

  const extra = (items ?? []).filter((item) => item.trim() !== "");

  return (
    <section
      aria-label="データについて"
      className="mt-8 text-xs leading-6 text-zinc-500"
    >
      <p>
        データの出どころ：YouTube Data API
        の公開情報（登録者数・再生数）。更新：毎日 1 回程度。
      </p>
      {updated && <p className="mt-1">最終更新：{updated}</p>}
      {extra.length > 0 && (
        <ul className="mt-1 list-disc pl-4">
          {extra.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      <p className="mt-1">
        集計方法は
        <Link href="/editorial-policy" className={linkClass}>
          編集方針ページ
        </Link>
        をご覧ください。
      </p>
    </section>
  );
}
