import { getVTuberIndexRaw, normalizeVTuber } from "@/lib/gcs";
import type { VTuber } from "@/types";

/** 事務所別まとめの 1 行（表示に必要な値だけ） */
export type OfficeSummaryRow = {
  officeKey: string;
  /** 表示名（個人は「個人勢」） */
  name: string;
  /** 所属人数（公式チャンネルを除く） */
  memberCount: number;
  /** 登録者数の合計 */
  totalSubscribers: number;
  /** 登録者数の中央値 */
  medianSubscribers: number;
};

type OfficeSummaryInput = Pick<
  VTuber,
  "office" | "officeKey" | "officeFlg" | "subscriberCount"
>;

/** 表に載せる事務所の最小所属人数 */
export const OFFICE_SUMMARY_MIN_MEMBERS = 5;
/** 表の最大行数 */
export const OFFICE_SUMMARY_LIMIT = 10;

const PERSONAL_NAME = "個人";
const PERSONAL_DISPLAY = "個人勢";

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * VTuber 一覧から事務所ごとの「所属人数・登録者数合計・中央値」を計算する純粋関数。
 * - 公式チャンネル（officeFlg）と officeKey が空のものは集計しない
 * - 所属が 5 人未満の事務所は除く
 * - 登録者数合計の降順で上位 limit 件
 */
export function computeOfficeSummary(
  vtubers: readonly OfficeSummaryInput[],
  limit: number = OFFICE_SUMMARY_LIMIT,
): OfficeSummaryRow[] {
  const groups = new Map<string, { name: string; counts: number[] }>();

  for (const v of vtubers) {
    if (v.officeFlg) continue;
    const key = (v.officeKey ?? "").trim();
    if (!key) continue;
    const count =
      Number.isFinite(v.subscriberCount) && v.subscriberCount > 0
        ? v.subscriberCount
        : 0;
    let group = groups.get(key);
    if (!group) {
      const rawName = (v.office ?? "").trim();
      const name =
        rawName === PERSONAL_NAME || rawName === ""
          ? key === "personal"
            ? PERSONAL_DISPLAY
            : rawName || key
          : rawName;
      group = { name, counts: [] };
      groups.set(key, group);
    }
    group.counts.push(count);
  }

  const rows: OfficeSummaryRow[] = [];
  for (const [officeKey, group] of groups) {
    if (group.counts.length < OFFICE_SUMMARY_MIN_MEMBERS) continue;
    rows.push({
      officeKey,
      name: group.name === PERSONAL_NAME ? PERSONAL_DISPLAY : group.name,
      memberCount: group.counts.length,
      totalSubscribers: group.counts.reduce((a, b) => a + b, 0),
      medianSubscribers: median(group.counts),
    });
  }

  rows.sort(
    (a, b) =>
      b.totalSubscribers - a.totalSubscribers ||
      b.memberCount - a.memberCount ||
      a.name.localeCompare(b.name),
  );
  return rows.slice(0, Math.max(0, limit));
}

/**
 * サーバーで VTuber 一覧を読み、事務所別まとめの行を返す。
 * 取得に失敗しても例外は投げず、空配列を返す（表を出さない）。
 */
export async function loadOfficeSummaryRows(): Promise<OfficeSummaryRow[]> {
  try {
    const raw = await getVTuberIndexRaw();
    const vtubers = Object.values(raw).flatMap((list) =>
      Array.isArray(list) ? list.map(normalizeVTuber) : [],
    );
    return computeOfficeSummary(vtubers);
  } catch {
    return [];
  }
}
