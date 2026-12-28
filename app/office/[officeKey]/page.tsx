import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import OfficeSizeBreakdown from "@/components/OfficeSizeBreakdown";
import { formatCompact, formatNumber } from "@/lib/format";
import {
  getOffices,
  officeDisplayName,
  PERSONAL_OFFICE_NAME,
  type OfficeSummary,
} from "@/lib/office-data";
import { parseDebut } from "@/lib/profile-date";
import { isIndexableOfficeMemberCount } from "@/lib/seo-index";
import { SITE_URL } from "@/lib/site";
import { smallAvatar } from "@/lib/url";
import { displayVtuberName } from "@/lib/vtuberName";

type PageProps = { params: Promise<{ officeKey: string }> };

const OTHER_OFFICES_LIMIT = 20;
/** 一覧に表示するメンバーの最大人数（登録者数の上位から） */
const OFFICE_MEMBER_LIST_LIMIT = 100;

function formatDebut(debut: string): string | null {
  const parsed = parseDebut(debut);
  if (!parsed) return null;
  return `${parsed.year ? `${parsed.year}年` : ""}${parsed.month}月${parsed.day}日`;
}

function buildSummary(office: OfficeSummary): { first: string; full: string } {
  const { members, totalSubscribers } = office;
  const name = officeDisplayName(office.name);
  const first = `Vちゃんねるに掲載している${name}のVTuberは${formatNumber(members.length)}人で、YouTube登録者数の合計は約${formatCompact(totalSubscribers)}人です。`;

  const [top, second, third] = members;
  let top3 = `登録者数がもっとも多いのは${displayVtuberName(top.name)}（${formatCompact(top.subscriberCount)}人）`;
  if (second && third) {
    top3 += `で、${displayVtuberName(second.name)}、${displayVtuberName(third.name)}が続きます。`;
  } else if (second) {
    top3 += `で、${displayVtuberName(second.name)}が続きます。`;
  } else {
    top3 += "です。";
  }

  let recent: { name: string; time: number; text: string } | null = null;
  for (const m of members) {
    const parsed = parseDebut(m.debut);
    if (!parsed || !parsed.year) continue;
    const time = Date.UTC(parsed.year, parsed.month - 1, parsed.day);
    if (!recent || time > recent.time) {
      recent = {
        name: m.name,
        time,
        text: `${parsed.year}年${parsed.month}月${parsed.day}日`,
      };
    }
  }
  const recentText = recent
    ? `いちばん最近デビューしたのは${displayVtuberName(recent.name)}（${recent.text}）です。`
    : "";

  return { first, full: `${first}${top3}${recentText}` };
}

function buildTitle(office: OfficeSummary): string {
  const count = formatNumber(office.members.length);
  const name = officeDisplayName(office.name);
  if (office.name === PERSONAL_OFFICE_NAME) {
    return `${name}VTuberの登録者数ランキング（${count}人）`;
  }
  return `${name}のVTuber登録者数ランキング（${count}人）`;
}

function buildHeading(office: OfficeSummary): string {
  const name = officeDisplayName(office.name);
  if (office.name === PERSONAL_OFFICE_NAME) {
    return `${name}VTuber一覧・登録者数ランキング`;
  }
  return `${name}所属VTuber一覧・登録者数ランキング`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { officeKey } = await params;
  const canonical = `/office/${officeKey}`;
  let office: OfficeSummary | undefined;
  try {
    office = (await getOffices()).find((o) => o.officeKey === officeKey);
  } catch (error) {
    console.error("Failed to load offices", error);
    return { title: "VTuber事務所", alternates: { canonical } };
  }
  if (!office) {
    return {
      title: "事務所が見つかりません",
      alternates: { canonical },
      robots: { index: false, follow: false },
    };
  }
  const title = buildTitle(office);
  const description = buildSummary(office).first;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical },
    twitter: { title, description },
    robots: isIndexableOfficeMemberCount(office.members.length)
      ? undefined
      : { index: false, follow: true },
  };
}

export default async function OfficePage({ params }: PageProps) {
  const { officeKey } = await params;
  const offices = await getOffices();
  const office = offices.find((o) => o.officeKey === officeKey);
  if (!office) notFound();

  const displayName = officeDisplayName(office.name);
  const summary = buildSummary(office);
  const shownMembers = office.members.slice(0, OFFICE_MEMBER_LIST_LIMIT);
  const hiddenCount = office.members.length - shownMembers.length;
  const others = offices
    .filter((o) => o.officeKey !== office.officeKey)
    .slice(0, OTHER_OFFICES_LIMIT);

  const canonicalUrl = `${SITE_URL}/office/${office.officeKey}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "ホーム", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "事務所一覧", item: `${SITE_URL}/office` },
      { "@type": "ListItem", position: 3, name: displayName, item: canonicalUrl },
    ],
  };

  const linkClass = "text-blue-600 hover:underline dark:text-blue-400";
  const captionText =
    office.name === PERSONAL_OFFICE_NAME
      ? `${displayName}VTuberの登録者数ランキング`
      : `${displayName}所属VTuberの登録者数ランキング`;

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <nav
        aria-label="パンくず"
        className="mb-3 flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-300"
      >
        <Link href="/" className={linkClass}>
          ホーム
        </Link>
        <span aria-hidden>›</span>
        <Link href="/office" className={linkClass}>
          事務所一覧
        </Link>
        <span aria-hidden>›</span>
        <span className="truncate text-zinc-800 dark:text-zinc-100">
          {displayName}
        </span>
      </nav>

      <p className="mb-2 text-sm">
        <Link href="/office" className={linkClass}>
          ← 事務所一覧
        </Link>
      </p>

      <h1 className="mb-3 text-2xl font-extrabold tracking-tight">
        {buildHeading(office)}
      </h1>
      <p className="mb-6 text-sm leading-7 text-zinc-700 dark:text-zinc-200">
        {summary.full}
      </p>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <OfficeSizeBreakdown
        officeName={displayName}
        subscriberCounts={office.members.map((m) => m.subscriberCount)}
      />

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full min-w-[480px] text-left text-sm">
          <caption className="sr-only">{captionText}</caption>
          <thead className="bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th scope="col" className="w-14 px-3 py-2 font-medium">
                順位
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                名前
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                登録者数
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                デビュー日
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {shownMembers.map((member, i) => (
              <tr key={member.channelId}>
                <td className="px-3 py-2 tabular-nums text-zinc-500">{i + 1}</td>
                <td className="px-3 py-2">
                  <Link
                    href={`/vtuber/${member.channelId}`}
                    className="flex items-center gap-2 hover:underline"
                  >
                    {member.thumbnail && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={smallAvatar(member.thumbnail, 64)}
                        alt=""
                        loading="lazy"
                        className="size-8 shrink-0 rounded-full object-cover"
                      />
                    )}
                    <span className="min-w-0 truncate">
                      {displayVtuberName(member.name)}
                    </span>
                  </Link>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatNumber(member.subscriberCount)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-zinc-600 dark:text-zinc-300">
                  {formatDebut(member.debut) ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hiddenCount > 0 && (
        <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
          ほか {formatNumber(hiddenCount)} 人。すべてのメンバーは{" "}
          <Link href="/vtuber" className={linkClass}>
            VTuber一覧
          </Link>{" "}
          で探せます。
        </p>
      )}

      {others.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-base font-bold">ほかの事務所</h2>
          <ul className="flex flex-wrap gap-2">
            {others.map((o) => (
              <li key={o.officeKey}>
                <Link
                  href={`/office/${o.officeKey}`}
                  className="inline-flex min-h-9 items-center rounded-full border border-zinc-200 px-3 text-xs text-zinc-600 hover:border-violet-400 dark:border-zinc-700 dark:text-zinc-300"
                >
                  {officeDisplayName(o.name)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
