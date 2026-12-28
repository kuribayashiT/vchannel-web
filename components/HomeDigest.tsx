import Link from "next/link";
import { formatCompact } from "@/lib/format";
import {
  compareGuidesByRecency,
  getAllGuides,
  guideSortDate,
  isWeeklyGuide,
  type Guide,
} from "@/lib/guide";
import {
  getCurrentReportContext,
  getMonthlyReport,
  getReportMonths,
} from "@/lib/reports";
import { displayVtuberName } from "@/lib/vtuberName";

type DigestCard = {
  key: string;
  label: string;
  title: string;
  href: string;
  /** YYYY-MM-DD */
  date: string;
  description: string;
  /** 更新日の補足（例: 集計途中） */
  note?: string;
};

const DESCRIPTION_LIMIT = 60;

const DIGEST_LINKS = [
  { href: "/ranking", label: "ランキング" },
  { href: "/debut", label: "デビュー年別" },
  { href: "/milestones", label: "もうすぐ節目の登録者数" },
  { href: "/office", label: "事務所一覧" },
] as const;

/** 約60字に収める。超える場合は末尾を … にする */
function clip(text: string, limit = DESCRIPTION_LIMIT): string {
  const chars = Array.from(text.replace(/\s+/g, " ").trim());
  if (chars.length <= limit) return chars.join("");
  return `${chars.slice(0, limit - 1).join("")}…`;
}

function formatYmdJa(ymd: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${Number(match[1])}年${month}月${day}日`;
}

function guideCard(key: string, label: string, guide: Guide): DigestCard {
  return {
    key,
    label,
    title: guide.title,
    href: `/guide/${guide.slug}`,
    date: guideSortDate(guide),
    description: clip(guide.description),
  };
}

/** ①最新の月間レポート。取得できなければ null */
async function loadReportCard(): Promise<DigestCard | null> {
  try {
    const { month, date } = await getCurrentReportContext();
    const months = await getReportMonths(month);
    const latest = months[0];
    if (!latest) return null;
    const report = await getMonthlyReport(latest, month, date);
    if (!report) return null;

    const [year, monthText] = latest.split("-");
    const monthNumber = Number(monthText);
    const top = report.growth[0];
    const topName = top ? displayVtuberName(top.name) || top.name : "";
    const description =
      top && topName && top.growth > 0
        ? `${monthNumber}月の登録者の伸びや人気配信、誕生日・記念日をまとめました。伸び1位は${topName}（+${formatCompact(top.growth)}人）です。`
        : `${monthNumber}月の登録者の伸びや人気配信、誕生日・記念日をデータでまとめたレポートです。`;

    return {
      key: "report",
      label: "最新の月間レポート",
      title: `${Number(year)}年${monthNumber}月のVTuber月間レポート`,
      href: `/reports/${latest}`,
      date: report.dataThrough ?? `${latest}-01`,
      description: clip(description),
      note: report.isCurrentMonth ? "集計途中" : undefined,
    };
  } catch {
    return null;
  }
}

/** ②最新の週刊特集。無ければ null */
function loadFeatureCard(guides: Guide[]): DigestCard | null {
  const weekly = guides
    .filter((guide) => isWeeklyGuide(guide.slug))
    .sort(compareGuidesByRecency);
  const latest = weekly[0];
  return latest ? guideCard("feature", "最新の週刊特集", latest) : null;
}

/** ③「ランキングの読み方」ガイド。無ければ null */
function loadRankingGuideCard(guides: Guide[]): DigestCard | null {
  const guide =
    guides.find((g) => g.title.includes("ランキングの読み方")) ??
    guides.find((g) => g.slug === "subscriber-ranking-guide");
  return guide ? guideCard("ranking-guide", "ランキングの読み方", guide) : null;
}

/**
 * トップの「Vちゃんねるで読む、数字の動き」セクション（Server Component）。
 * 取得できないカードは出さない（空のカードは作らない）。
 */
export async function HomeDigest() {
  let guides: Guide[] = [];
  try {
    guides = getAllGuides();
  } catch {
    guides = [];
  }

  const reportCard = await loadReportCard();
  const cards = [
    reportCard,
    loadFeatureCard(guides),
    loadRankingGuideCard(guides),
  ].filter((card): card is DigestCard => card !== null);

  return (
    <section
      aria-labelledby="home-digest-title"
      className="mt-8 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 md:p-5"
    >
      <h2 id="home-digest-title" className="text-lg font-bold tracking-tight">
        Vちゃんねるで読む、数字の動き
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
        ここで紹介する数字は、YouTubeの公開データ（登録者数・再生数・配信予定）をもとにVちゃんねるが集計したものです。
        登録者数などは毎日、特集は毎週、月間レポートは毎月更新しています。
      </p>

      {cards.length > 0 && (
        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {cards.map((card) => {
            const dateLabel = formatYmdJa(card.date);
            return (
              <li key={card.key} className="min-w-0">
                <article className="relative flex h-full flex-col rounded-xl border border-zinc-200 bg-zinc-50 p-4 transition duration-150 hover:border-blue-400 has-[:active]:bg-zinc-100 touch-manipulation dark:border-zinc-800 dark:bg-zinc-950 dark:has-[:active]:bg-zinc-800">
                  <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
                    {card.label}
                  </p>
                  <h3 className="mt-1 text-base font-bold leading-snug">
                    <Link
                      href={card.href}
                      className="hover:text-blue-700 after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-blue-500 dark:hover:text-blue-300"
                    >
                      {card.title}
                    </Link>
                  </h3>
                  {dateLabel && (
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      更新日：
                      <time dateTime={card.date}>{dateLabel}</time>
                      {card.note ? `（${card.note}）` : ""}
                    </p>
                  )}
                  <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                    {card.description}
                  </p>
                </article>
              </li>
            );
          })}
        </ul>
      )}

      <nav aria-label="データページへのリンク" className="mt-4">
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {DIGEST_LINKS.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="inline-flex min-h-9 items-center text-sm font-medium text-blue-700 hover:underline dark:text-blue-300"
              >
                {link.label} →
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}
