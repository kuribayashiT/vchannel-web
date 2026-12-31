import type { Metadata } from "next";
import { DataSourceNote } from "@/components/DataSourceNote";
import { ExploreMore } from "@/components/ExploreMore";
import { VTuberDirectory } from "@/components/VTuberDirectory";
import { VTuberTabsIsland } from "@/components/VTuberTabsIsland";
import { SizeBandSummary } from "@/components/vtuber/SizeBandSummary";
import { formatNumber } from "@/lib/format";
import { getCachedVTuberPageData } from "@/lib/server-data";
import type { VTuberIndexItem, VTuberOfficeGroup, VTuberTabItem } from "@/types";

const PAGE_TITLE = "VTuber一覧（事務所別）";

const FALLBACK_DESCRIPTION =
  "VちゃんねるのVTuber一覧ページです。YouTube登録者数・誕生日・デビュー日・配信予定を確認できます。データはYouTubeの公開情報で、事務所別の一覧と名前検索から探せます。";

function buildIntroSentences(memberCount: number | null): string[] {
  const countSentence =
    memberCount !== null
      ? `Vちゃんねるの「VTuber一覧」では、現在${formatNumber(memberCount)}人のVTuberを掲載しています。`
      : "Vちゃんねるの「VTuber一覧」では、たくさんのVTuberを掲載しています。";
  return [
    countSentence,
    "各VTuberのYouTube登録者数、誕生日、デビュー日、配信予定を1人ずつのページで確認できます。",
    "掲載しているデータは、YouTubeの公開情報をもとに集計したものです。",
    "事務所別の一覧と名前検索から、気になるVTuberをすぐに探せます。",
  ];
}

function buildDescription(memberCount: number | null): string {
  if (memberCount === null) return FALLBACK_DESCRIPTION;
  return `Vちゃんねるに登録している${formatNumber(memberCount)}人のVTuberの情報サイト。YouTube登録者数・誕生日・デビュー日・配信予定を確認できます。データはYouTubeの公開情報で、事務所別の一覧と名前検索から探せます。ランキングやデビュー年別ページもあわせて見られます。`;
}

export async function generateMetadata(): Promise<Metadata> {
  try {
    const { memberCount } = await getCachedVTuberPageData();
    return {
      title: PAGE_TITLE,
      description: buildDescription(memberCount),
      alternates: { canonical: "/vtuber" },
    };
  } catch {
    return {
      title: PAGE_TITLE,
      description: FALLBACK_DESCRIPTION,
      alternates: { canonical: "/vtuber" },
    };
  }
}

export default async function VTuberPage() {
  let initialIndex: VTuberTabItem[] | undefined;
  let initialOfficeGroups: VTuberOfficeGroup[] | undefined;
  let memberCount: number | null = null;
  let sizeBandItems: VTuberIndexItem[] = [];

  try {
    const data = await getCachedVTuberPageData();
    initialIndex = data.tabItems;
    initialOfficeGroups = data.officeGroups;
    memberCount = data.memberCount;
    sizeBandItems = data.directoryItems;
  } catch {
    // 取得失敗時はクライアント fetch にフォールバックする
  }

  const intro = buildIntroSentences(memberCount).join("");

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <h1 className="mb-3 text-2xl font-extrabold tracking-tight">
        VTuber一覧（事務所別）
      </h1>
      <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
        {intro}
      </p>
      {sizeBandItems.length > 0 && <SizeBandSummary items={sizeBandItems} />}
      <p className="mb-5 mt-3">
        <a
          href="#offices"
          className="text-sm text-blue-600 hover:underline dark:text-blue-400"
        >
          事務所から探す ↓
        </a>
      </p>
      <VTuberTabsIsland
        initialIndex={initialIndex}
        initialOfficeGroups={initialOfficeGroups}
      />
      <VTuberDirectory />
      <ExploreMore exclude={["/vtuber"]} />
      <DataSourceNote />
    </main>
  );
}
