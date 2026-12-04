import { connection } from "next/server";
import { GcsFetchError, getLiveVideoList } from "@/lib/gcs";
import {
  jstDay,
  pickChannelStreams,
  toLiveStreamCardVideo,
  toStreamCardVideo,
} from "@/lib/stream";
import { getTrimmedStreamVideos } from "@/lib/stream-data";
import type { Video } from "@/types";

const CHANNEL_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export async function GET(request: Request) {
  await connection();

  const params = new URL(request.url).searchParams;
  const hasChannelId = params.has("channelId");
  const channelId = params.get("channelId") ?? "";
  if (hasChannelId && !CHANNEL_ID_PATTERN.test(channelId)) {
    return Response.json(
      { error: "invalid channelId" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  let liveVideos: Video[];
  try {
    liveVideos = await getLiveVideoList();
  } catch (e) {
    if (!(e instanceof GcsFetchError)) throw e;
    return Response.json({ error: "failed" }, { status: 502 });
  }

  let allVideos: Video[];
  try {
    allVideos = await getTrimmedStreamVideos();
  } catch (e) {
    if (!(e instanceof GcsFetchError)) throw e;
    allVideos = [];
  }

  if (hasChannelId) {
    // 過去アーカイブは返さない（comparisonDay が今日以降 = JST のものだけ）
    const today = jstDay(new Date());
    const upcoming = allVideos.filter((video) => {
      const day = jstDay(video.comparisonDay);
      return day !== null && today !== null && day >= today;
    });
    const picked = pickChannelStreams(liveVideos, upcoming, channelId);
    return Response.json(
      {
        liveVideos: picked.live.map(toLiveStreamCardVideo),
        allVideos: picked.upcoming.map(toStreamCardVideo),
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  return Response.json({
    liveVideos: liveVideos.map(toLiveStreamCardVideo),
    allVideos: allVideos.map(toStreamCardVideo),
  }, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
