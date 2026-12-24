import Link from "next/link";

const FOOTER_LINKS = [
  { href: "/about", label: "このサイトについて" },
  { href: "/editorial-policy", label: "編集方針" },
  { href: "/contact", label: "お問い合わせ" },
  { href: "/terms", label: "利用規約" },
  { href: "/privacy", label: "プライバシーポリシー" },
  { href: "/guide", label: "ガイド・特集" },
  { href: "/reports", label: "月間レポート" },
  { href: "/office", label: "事務所一覧" },
  { href: "/milestones", label: "もうすぐ節目" },
] as const;

/** 「データから探す」群。文言と順序は仕様どおり。/admin と noindex の /news は含めない。 */
const DATA_LINKS = [
  { href: "/ranking", label: "ランキング" },
  { href: "/vtuber", label: "VTuber一覧" },
  { href: "/office", label: "事務所一覧" },
  { href: "/debut", label: "デビュー年別" },
  { href: "/milestones", label: "もうすぐ節目の登録者数" },
  { href: "/events", label: "誕生日・記念日カレンダー" },
  { href: "/reports", label: "月間レポート" },
  { href: "/guide", label: "ガイド" },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-zinc-200 bg-zinc-50 px-4 py-6 pb-20 text-sm text-zinc-600 md:px-6 md:pb-6 dark:border-zinc-800 dark:bg-zinc-900/30 dark:text-zinc-300">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <nav aria-labelledby="footer-data-heading">
          <h2
            id="footer-data-heading"
            className="mb-2 text-xs font-bold text-zinc-700 dark:text-zinc-200"
          >
            データから探す
          </h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs md:grid-cols-4">
            {DATA_LINKS.map((link) => (
              <li key={link.href} className="min-w-0">
                <Link
                  href={link.href}
                  className="block py-1 underline-offset-2 hover:underline"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav
          aria-label="フッターリンク"
          className="flex flex-wrap gap-x-4 gap-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800"
        >
          {FOOTER_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="underline-offset-2 hover:underline"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          当サイトは非公式のファンサイトであり、各VTuber・所属事務所とは関係ありません。
        </p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          © 2026 Vちゃんねる
        </p>
      </div>
    </footer>
  );
}
