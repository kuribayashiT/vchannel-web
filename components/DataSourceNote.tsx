import Link from "next/link";

type DataSourceNoteProps = {
  /** YYYY-MM-DD または YYYYMMDD */
  updatedAt?: string;
  /**
   * default: 従来の「データについて」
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

  return (
    <section
      aria-label="データについて"
      className="mt-8 text-xs leading-6 text-zinc-500"
    >
      <h2 className="mb-1 text-xs font-bold text-zinc-500">データについて</h2>
      <p>
        登録者数・再生数などは、YouTube Data API で取得できる公開データをもとに、Vちゃんねるが毎日集計しています。YouTube の登録者数は概数で公開されるため、実際の人数と少し異なることがあります。
      </p>
      {updated && <p className="mt-1">最終更新：{updated}</p>}
      <p className="mt-1">
        掲載内容に誤りがあれば、
        <Link href="/contact" className={linkClass}>
          お問い合わせ
        </Link>
        からお知らせください。集計の考え方は
        <Link href="/about" className={linkClass}>
          このサイトについて
        </Link>
        にまとめています。
      </p>
    </section>
  );
}
