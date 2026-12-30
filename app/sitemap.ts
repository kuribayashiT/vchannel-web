import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { getDebutYears, MIN_DEBUT_MEMBERS_FOR_INDEX } from "@/lib/debut-data";
import { allDateSlugs, isIndexableEventDate } from "@/lib/events";
import { getCachedSortedEventsMapByDateSlug } from "@/lib/events-data";
import { getAllGuides } from "@/lib/guide";
import { getOffices } from "@/lib/office-data";
import { getCurrentReportContext, getReportMonths } from "@/lib/reports";
import {
  getIndexableVTuberIds,
  isIndexableOfficeMemberCount,
} from "@/lib/seo-index";
import { loadVTuberIndex } from "@/lib/server-data";
import { SITE_URL } from "@/lib/site";

const PAGES: {
  path: string;
  changeFrequency: "hourly" | "daily" | "monthly";
  priority: number;
}[] = [
  { path: "/", changeFrequency: "hourly", priority: 1 },
  { path: "/about", changeFrequency: "daily", priority: 0.4 },
  { path: "/editorial-policy", changeFrequency: "monthly", priority: 0.4 },
  { path: "/contact", changeFrequency: "daily", priority: 0.4 },
  { path: "/terms", changeFrequency: "daily", priority: 0.4 },
  { path: "/ranking", changeFrequency: "daily", priority: 0.8 },
  { path: "/vtuber", changeFrequency: "daily", priority: 0.7 },
  { path: "/office", changeFrequency: "daily", priority: 0.7 },
  { path: "/debut", changeFrequency: "daily", priority: 0.6 },
  { path: "/milestones", changeFrequency: "daily", priority: 0.6 },
  { path: "/events", changeFrequency: "daily", priority: 0.6 },
  { path: "/chat", changeFrequency: "hourly", priority: 0.4 },
  { path: "/privacy", changeFrequency: "daily", priority: 0.3 },
  { path: "/guide", changeFrequency: "daily", priority: 0.6 },
  { path: "/reports", changeFrequency: "daily", priority: 0.6 },
];

const SITEMAP_PAGE_SIZE = 50_000;

function staticEntries(): MetadataRoute.Sitemap {
  return PAGES.map(({ path, changeFrequency, priority }) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency,
    priority,
  }));
}

function monthEntries(): MetadataRoute.Sitemap {
  return Array.from({ length: 12 }, (_, i) => ({
    url: `${SITE_URL}/events/month/${i + 1}`,
    changeFrequency: "daily" as const,
    priority: 0.6,
  }));
}

function guideEntries(): MetadataRoute.Sitemap {
  return getAllGuides()
    .filter((guide) => guide.noindex !== true)
    .map((guide) => ({
      url: `${SITE_URL}/guide/${guide.slug}`,
      changeFrequency: "monthly",
      priority: 0.5,
      lastModified: guide.updatedAt ?? guide.publishedAt,
    }));
}

async function reportEntries(): Promise<MetadataRoute.Sitemap> {
  const { month } = await getCurrentReportContext();
  const months = await getReportMonths(month);
  return months.map((month) => ({
    url: `${SITE_URL}/reports/${month}`,
    changeFrequency: "monthly",
    priority: 0.5,
  }));
}

/** 事務所ページ。取得に失敗したら入れない（空配列） */
async function officeEntries(): Promise<MetadataRoute.Sitemap> {
  try {
    const offices = await getOffices();
    return offices
      .filter((office) => isIndexableOfficeMemberCount(office.members.length))
      .map((office) => ({
        url: `${SITE_URL}/office/${office.officeKey}`,
        changeFrequency: "daily" as const,
        priority: 0.6,
      }));
  } catch {
    return [];
  }
}

/** デビュー年別ページ。人数が基準以上の年だけ。取得に失敗したら入れない（空配列） */
async function debutEntries(): Promise<MetadataRoute.Sitemap> {
  try {
    const years = await getDebutYears();
    return years
      .filter((entry) => entry.members.length >= MIN_DEBUT_MEMBERS_FOR_INDEX)
      .map((entry) => ({
        url: `${SITE_URL}/debut/${entry.year}`,
        changeFrequency: "daily" as const,
        priority: 0.6,
      }));
  } catch {
    return [];
  }
}

function parseYmd(ymd: string | undefined): Date | undefined {
  if (!ymd || !/^\d{8}$/.test(ymd)) return undefined;
  const year = Number(ymd.slice(0, 4));
  const month = Number(ymd.slice(4, 6)) - 1;
  const day = Number(ymd.slice(6, 8));
  const date = new Date(Date.UTC(year, month, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return date;
}

async function vtuberEntries(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("days");
  const [{ index, latestTransitionDate }, indexableIds] = await Promise.all([
    loadVTuberIndex(),
    getIndexableVTuberIds(),
  ]);
  return index
    .filter((item) => indexableIds.has(item.channelId))
    .map((item) => ({
      url: `${SITE_URL}/vtuber/${item.channelId}`,
      changeFrequency: "daily" as const,
      priority: 0.6,
      lastModified: parseYmd(latestTransitionDate[item.channelId]),
    }));
}

/** 誕生日＋周年が合計10人以上の日付ページだけを載せる（isIndexableEventDate） */
async function eventDateEntries(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("days");
  const sortedEventsMap = await getCachedSortedEventsMapByDateSlug();
  return allDateSlugs()
    .filter((date) => {
      const events = sortedEventsMap.get(date) ?? [];
      const birthdayCount = events.filter(
        (event) => event.eventType === "birthday",
      ).length;
      const anniversaryCount = events.filter(
        (event) => event.eventType === "createAt",
      ).length;
      return isIndexableEventDate(birthdayCount, anniversaryCount);
    })
    .map((date) => ({
      url: `${SITE_URL}/events/${date}`,
      changeFrequency: "daily" as const,
      priority: 0.5,
    }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages = staticEntries();
  const months = monthEntries();
  const guides = guideEntries();
  const offices = await officeEntries();
  const debuts = await debutEntries();
  try {
    const all = [
      ...staticPages,
      ...months,
      ...offices,
      ...debuts,
      ...guides,
      ...(await reportEntries()),
      ...(await eventDateEntries()),
      ...(await vtuberEntries()),
    ];
    // 現在は 1 ファイル運用。5万 URL を超えたら sitemap 分割ルートへ移行する。
    return all.slice(0, SITEMAP_PAGE_SIZE);
  } catch {
    // 取得失敗時は誕生日・記念日ページを含めない（薄いページを載せないため）
    return [...staticPages, ...months, ...offices, ...debuts, ...guides];
  }
}
