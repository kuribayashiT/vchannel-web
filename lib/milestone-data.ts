import { cacheLife } from "next/cache";
import { getSubscriberTransitionList } from "@/lib/gcs";
import { estimateMilestone, type MilestoneEstimate } from "@/lib/milestone";
import { loadVTuberIndex } from "@/lib/server-data";

const DAY_MS = 86_400_000;
/** 予測に使う推移の日数（直近 30 日） */
const WINDOW_DAYS = 30;
/** グループに出す節目（それ以外は出さない） */
export const MILESTONE_GROUP_TARGETS: readonly number[] = [
  1_000_000, 500_000, 100_000,
];
/** 各グループの最大人数 */
export const MILESTONE_GROUP_LIMIT = 20;
/** 予測日がこの日数より先のものは除く */
export const MILESTONE_MAX_DAYS = 365;

export type UpcomingMilestone = {
  channelId: string;
  name: string;
  thumbnail: string;
  office: string;
  current: number;
  /** 次の節目 */
  milestone: number;
  /** あと何人 */
  remaining: number;
  /** estimateMilestone の返り値の残り（そのまま） */
  dailyGain: MilestoneEstimate["dailyGain"];
  days: MilestoneEstimate["days"];
  eta: MilestoneEstimate["eta"];
  asOf: MilestoneEstimate["asOf"];
};

export type MilestoneGroup = {
  milestone: number;
  items: UpcomingMilestone[];
};

function ymdToMs(ymd: string): number {
  return Date.UTC(
    Number(ymd.slice(0, 4)),
    Number(ymd.slice(4, 6)) - 1,
    Number(ymd.slice(6, 8)),
  );
}

/**
 * 登録者数の推移と VTuber 一覧（公式チャンネルを除く）から、
 * 次の節目の予測が出たチャンネルを返す。
 */
export async function getUpcomingMilestones(): Promise<UpcomingMilestone[]> {
  "use cache";
  cacheLife("hours");
  const [transitions, { index }] = await Promise.all([
    getSubscriberTransitionList(),
    loadVTuberIndex(),
  ]);

  const out: UpcomingMilestone[] = [];
  for (const vtuber of index) {
    if (vtuber.officeFlg) continue;
    const points = transitions[vtuber.channelId];
    if (!points || points.length < 2) continue;

    const lastDate = points[points.length - 1].date;
    const cutoff = ymdToMs(lastDate) - WINDOW_DAYS * DAY_MS;
    const record: Record<string, number> = {};
    for (const point of points) {
      if (ymdToMs(point.date) >= cutoff) record[point.date] = point.count;
    }

    const estimate = estimateMilestone(record, vtuber.subscriberCount);
    if (!estimate) continue;

    out.push({
      channelId: vtuber.channelId,
      name: vtuber.name,
      thumbnail: vtuber.thumbnail,
      office: vtuber.office,
      current: vtuber.subscriberCount,
      milestone: estimate.milestone,
      remaining: estimate.remaining,
      dailyGain: estimate.dailyGain,
      days: estimate.days,
      eta: estimate.eta,
      asOf: estimate.asOf,
    });
  }
  return out;
}

/** 100万・50万・10万のグループ。予測日が近い順に最大 20 人、1 年より先は除く */
export function buildMilestoneGroups(
  items: UpcomingMilestone[],
): MilestoneGroup[] {
  return MILESTONE_GROUP_TARGETS.map((milestone) => ({
    milestone,
    items: items
      .filter(
        (item) => item.milestone === milestone && item.days <= MILESTONE_MAX_DAYS,
      )
      .sort((a, b) => a.days - b.days || a.remaining - b.remaining)
      .slice(0, MILESTONE_GROUP_LIMIT),
  }));
}
