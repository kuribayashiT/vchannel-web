import { cacheLife } from "next/cache";
import { todayJstParts } from "@/lib/events";
import { getVTuberIndexRaw, normalizeVTuber } from "@/lib/gcs";

/** 年別ページを検索に見せる（index・sitemap に載せる）最小人数 */
export const MIN_DEBUT_MEMBERS_FOR_INDEX = 10;

/** 年別ページを作る最も古いデビュー年 */
export const MIN_DEBUT_YEAR = 2010;

export type DebutMember = {
  channelId: string;
  name: string;
  thumbnail: string;
  office: string;
  subscriberCount: number;
  /** YYYY-MM-DD */
  debut: string;
};

export type DebutYear = {
  year: number;
  members: DebutMember[];
};

/** `2018/3/22` `2018-03-22` などを `YYYY-MM-DD` にする。年がない・不正な日付は null */
function parseDebutDate(value: string): { year: number; iso: string } | null {
  const match = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return { year, iso: `${year}-${mm}-${dd}` };
}

/**
 * デビュー年ごとの VTuber。公式チャンネル（officeFlg）とデビュー日不明を除き、
 * 年は新しい順、メンバーは登録者数の降順。今年より後・2010 年より前は除く。
 */
export async function getDebutYears(): Promise<DebutYear[]> {
  "use cache";
  cacheLife("hours");
  const raw = await getVTuberIndexRaw();
  const currentYear = todayJstParts().y;

  const byYear = new Map<number, DebutMember[]>();
  const seen = new Set<string>();

  for (const list of Object.values(raw)) {
    for (const item of list) {
      const v = normalizeVTuber(item);
      if (!v.channelId || v.officeFlg) continue;
      if (seen.has(v.channelId)) continue;
      if (!v.debut) continue;
      const parsed = parseDebutDate(v.debut);
      if (!parsed) continue;
      if (parsed.year < MIN_DEBUT_YEAR || parsed.year > currentYear) continue;
      seen.add(v.channelId);
      const members = byYear.get(parsed.year) ?? [];
      members.push({
        channelId: v.channelId,
        name: v.name,
        thumbnail: v.channelThumbnail,
        office: v.office,
        subscriberCount: v.subscriberCount,
        debut: parsed.iso,
      });
      byYear.set(parsed.year, members);
    }
  }

  return [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, members]) => ({
      year,
      members: members.sort((a, b) => b.subscriberCount - a.subscriberCount),
    }));
}
