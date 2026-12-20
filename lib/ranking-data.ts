import { GcsFetchError, getVideoCountRanking, getYoutubeSubscriberRanking } from "@/lib/gcs";
import { getGrowthData } from "@/lib/growth-data";
import {
  toGrowthRankingPeriod,
  toSubscriberRankingRows,
  toVideoCountRankingRows,
  type RankingOtherData,
} from "@/lib/ranking";

export async function getOtherRankingData(): Promise<RankingOtherData> {
  const [subscribers, videoCounts] = await Promise.all([
    getYoutubeSubscriberRanking(),
    getVideoCountRanking(),
  ]);
  // 規模別の絞り込み用に、チャンネルごとの登録者数を動画本数ランキングの行へ足す
  const subscriberCounts = new Map(
    subscribers.map((item) => [item.channelId, item.youtubeSubscriberCount]),
  );
  const growth = await getGrowthData().catch((e) => {
    if (!(e instanceof GcsFetchError)) throw e;
    return null;
  });
  return {
    subscribers: toSubscriberRankingRows(subscribers),
    videoCounts: toVideoCountRankingRows(videoCounts, subscriberCounts),
    growth: growth
      ? {
          week: toGrowthRankingPeriod(growth.week),
          month: toGrowthRankingPeriod(growth.month),
        }
      : null,
  };
}
