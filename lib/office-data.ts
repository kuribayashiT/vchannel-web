import { cacheLife } from "next/cache";
import { getVTuberIndexRaw, normalizeVTuber } from "@/lib/gcs";

export type OfficeMember = {
  channelId: string;
  name: string;
  thumbnail: string;
  subscriberCount: number;
  /** 元データの書き方のまま（例: `2018/3/22`）。空文字ならデビュー日不明 */
  debut: string;
};

export type OfficeSummary = {
  officeKey: string;
  name: string;
  members: OfficeMember[];
  totalSubscribers: number;
};

/** 事務所ページを作る最小人数 */
const MIN_OFFICE_MEMBERS = 5;

/** データ上の「個人」を表す事務所名 */
export const PERSONAL_OFFICE_NAME = "個人";

/** 画面に出す事務所名。データ上の `個人` は `個人勢` と表示する（データ・URL は変えない） */
export function officeDisplayName(name: string): string {
  return name === PERSONAL_OFFICE_NAME ? "個人勢" : name;
}

/**
 * 事務所（officeKey）ごとのまとめ。公式チャンネル（officeFlg）はメンバーから除き、
 * メンバーが 5 人以上の事務所だけを totalSubscribers の降順で返す。
 */
export async function getOffices(): Promise<OfficeSummary[]> {
  "use cache";
  cacheLife("hours");
  const raw = await getVTuberIndexRaw();

  const groups = new Map<
    string,
    { members: OfficeMember[]; nameCounts: Map<string, number> }
  >();

  for (const list of Object.values(raw)) {
    for (const item of list) {
      const v = normalizeVTuber(item);
      if (!v.channelId || !v.officeKey || v.officeFlg) continue;
      let group = groups.get(v.officeKey);
      if (!group) {
        group = { members: [], nameCounts: new Map() };
        groups.set(v.officeKey, group);
      }
      group.members.push({
        channelId: v.channelId,
        name: v.name,
        thumbnail: v.channelThumbnail,
        subscriberCount: v.subscriberCount,
        debut: v.debut,
      });
      if (v.office) {
        group.nameCounts.set(v.office, (group.nameCounts.get(v.office) ?? 0) + 1);
      }
    }
  }

  const offices: OfficeSummary[] = [];
  for (const [officeKey, group] of groups) {
    if (group.members.length < MIN_OFFICE_MEMBERS) continue;
    let name = "";
    let best = 0;
    for (const [candidate, count] of group.nameCounts) {
      if (count > best) {
        best = count;
        name = candidate;
      }
    }
    if (!name) name = officeKey;
    const members = [...group.members].sort(
      (a, b) => b.subscriberCount - a.subscriberCount,
    );
    offices.push({
      officeKey,
      name,
      members,
      totalSubscribers: members.reduce((sum, m) => sum + m.subscriberCount, 0),
    });
  }

  return offices.sort((a, b) => b.totalSubscribers - a.totalSubscribers);
}

/** 事務所名（`office` の値）から officeKey を探す。事務所ページがなければ null */
export async function getOfficeKeyByName(office: string): Promise<string | null> {
  const name = office.trim();
  if (!name) return null;
  const offices = await getOffices();
  return offices.find((o) => o.name === name)?.officeKey ?? null;
}
