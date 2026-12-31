import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { DataSourceNote } from "@/components/DataSourceNote";
import { ExploreMore } from "@/components/ExploreMore";
import { todayJstParts } from "@/lib/events";
import { formatCompact, formatNumber } from "@/lib/format";
import { getOffices, officeDisplayName } from "@/lib/office-data";
import { SITE_URL } from "@/lib/site";
import { avatarInitial } from "@/lib/thumbnail";
import { smallAvatar } from "@/lib/url";
import { displayVtuberName } from "@/lib/vtuberName";

type OfficeRow = {
  officeKey: string;
  /** 画面表示用の名前（`個人` は `個人勢`） */
  name: string;
  memberCount: number;
  totalSubscribers: number;
  top: { channelId: string; name: string; thumbnail: string }[];
};

type OfficeListData = {
  rows: OfficeRow[];
  dateText: string;
};

const TOP_AVATARS = 3;

/** 一覧に必要な項目だけに絞り、JST の今日の日付文字列も同じキャッシュ内で作る */
async function getOfficeListData(): Promise<OfficeListData> {
  "use cache";
  cacheLife("hours");
  const offices = await getOffices();
  const { y, m, d } = todayJstParts();
  const rows: OfficeRow[] = [...offices]
    .sort((a, b) => b.totalSubscribers - a.totalSubscribers)
    .map((office) => ({
      officeKey: office.officeKey,
      name: officeDisplayName(office.name),
      memberCount: office.members.length,
      totalSubscribers: office.totalSubscribers,
      top: office.members.slice(0, TOP_AVATARS).map((member) => ({
        channelId: member.channelId,
        name: member.name,
        thumbnail: member.thumbnail,
      })),
    }));
  return { rows, dateText: `${y}年${m}月${d}日` };
}

export async function generateMetadata(): Promise<Metadata> {
  const canonical = "/office";
  const title = "VTuber事務所一覧｜登録者数の合計ランキング";
  let count: number | null = null;
  try {
    count = (await getOffices()).length;
  } catch (error) {
    console.error("Failed to load offices", error);
  }
  const description =
    count === null
      ? "VTuber事務所を、所属VTuberのYouTube登録者数の合計が多い順に並べた一覧です。"
      : `Vちゃんねるに登録されている${count}の事務所を、所属VTuberのYouTube登録者数の合計が多い順に並べた一覧です。所属人数や登録者数上位のVTuberもわかります。`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical },
    twitter: { title, description },
  };
}

export default async function OfficeListPage() {
  let data: OfficeListData | null = null;
  try {
    data = await getOfficeListData();
  } catch (error) {
    console.error("Failed to load offices", error);
  }

  if (!data) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 md:px-6 md:py-8">
        <h1 className="mb-3 text-2xl font-extrabold tracking-tight">
          VTuber事務所一覧（登録者数順）
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          事務所データの読み込みに失敗しました。時間をおいて再度お試しください。
        </p>
        <ExploreMore exclude={["/office"]} />
        <DataSourceNote />
      </main>
    );
  }

  const { rows, dateText } = data;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "VTuber事務所一覧（登録者数順）",
    itemListElement: rows.slice(0, 20).map((row, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: row.name,
      url: `${SITE_URL}/office/${row.officeKey}`,
    })),
  };

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <h1 className="mb-3 text-2xl font-extrabold tracking-tight">
        VTuber事務所一覧（登録者数順）
      </h1>
      <p className="mb-6 text-sm leading-7 text-zinc-700 dark:text-zinc-200">
        Vちゃんねるに登録されている{rows.length}の事務所を、所属 VTuber
        の登録者数の合計が多い順に並べています（{dateText}
        時点）。所属 5 人以上の事務所が対象です。
      </p>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      {rows.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          表示できる事務所がありません。
        </p>
      ) : (
        <ol className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white shadow-sm dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {rows.map((row, i) => (
            <li
              key={row.officeKey}
              className="flex items-center gap-3 px-3 py-3 md:px-4"
            >
              <span
                className={`w-8 shrink-0 text-center text-sm font-bold tabular-nums ${
                  i < 3
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-zinc-500"
                }`}
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/office/${row.officeKey}`}
                  className="block truncate text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  {row.name}
                </Link>
                <p className="mt-0.5 text-xs tabular-nums text-zinc-500">
                  {formatNumber(row.memberCount)}人・合計
                  {formatCompact(row.totalSubscribers)}人
                </p>
              </div>
              <div className="flex shrink-0 -space-x-2">
                {row.top.map((member) =>
                  member.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={member.channelId}
                      src={smallAvatar(member.thumbnail, 64)}
                      alt={displayVtuberName(member.name)}
                      title={displayVtuberName(member.name)}
                      loading="lazy"
                      className="size-8 rounded-full border-2 border-white bg-zinc-100 object-cover dark:border-zinc-900"
                    />
                  ) : (
                    <span
                      key={member.channelId}
                      aria-hidden="true"
                      className="flex size-8 items-center justify-center rounded-full border-2 border-white bg-zinc-200 text-xs font-semibold text-zinc-600 dark:border-zinc-900 dark:bg-zinc-700 dark:text-zinc-200"
                    >
                      {avatarInitial(member.name)}
                    </span>
                  ),
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      <ExploreMore exclude={["/office"]} />
      <DataSourceNote />
    </main>
  );
}
