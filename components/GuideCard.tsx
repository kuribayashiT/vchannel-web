import Link from "next/link";
import { CardLinkStatus } from "@/components/CardLinkStatus";
import type { Guide } from "@/lib/guide";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 更新日があればそれ、無ければ公開日。どちらも無効なら null */
export function getGuideDisplayDate(
  guide: Pick<Guide, "updatedAt" | "publishedAt">,
): { iso: string; label: string } | null {
  for (const candidate of [guide.updatedAt, guide.publishedAt]) {
    if (typeof candidate !== "string") continue;
    const match = ISO_DATE.exec(candidate);
    if (!match) continue;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    return { iso: candidate, label: `${year}年${month}月${day}日` };
  }
  return null;
}

type GuideCardProps = {
  guide: Guide;
  /** "updated" のとき、公開日ではなく「更新日: YYYY年M月D日」を表示する */
  dateMode?: "published" | "updated";
};

export function GuideCard({ guide, dateMode = "published" }: GuideCardProps) {
  const updated = dateMode === "updated" ? getGuideDisplayDate(guide) : null;
  return (
    <article className="group relative rounded-xl border border-zinc-200 bg-white p-4 transition duration-150 hover:border-blue-400 has-[[data-pending=true]]:opacity-70 has-[:active]:scale-[0.99] has-[:active]:bg-zinc-50 touch-manipulation dark:border-zinc-800 dark:bg-zinc-900 dark:has-[:active]:bg-zinc-800">
      <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
        {guide.category}
        {dateMode === "updated" ? (
          updated && (
            <>
              <span className="mx-2 text-zinc-400" aria-hidden>
                ·
              </span>
              <time dateTime={updated.iso}>更新日: {updated.label}</time>
            </>
          )
        ) : (
          <>
            <span className="mx-2 text-zinc-400" aria-hidden>
              ·
            </span>
            <time dateTime={guide.publishedAt}>{guide.publishedAt}</time>
          </>
        )}
      </p>
      <h3 className="mt-2 text-base font-bold">
        <Link
          href={`/guide/${guide.slug}`}
          className="hover:text-blue-700 after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-blue-500 focus-visible:after:ring-offset-2 focus-visible:after:ring-offset-white dark:hover:text-blue-300 dark:focus-visible:after:ring-offset-zinc-900"
        >
          {guide.title}
          <CardLinkStatus className="absolute bottom-4 right-4" />
        </Link>
      </h3>
      <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
        {guide.description}
      </p>
    </article>
  );
}
