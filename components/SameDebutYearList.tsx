import Link from "next/link";
import { formatCompact } from "@/lib/format";
import { MIN_DEBUT_PEERS_TO_SHOW, type DebutPeer } from "@/lib/debut-peers";
import { officeDisplayName } from "@/lib/office-data";
import { smallAvatar } from "@/lib/url";
import { displayVtuberName } from "@/lib/vtuberName";

type SameDebutYearListProps = {
  year: number;
  peers: DebutPeer[];
};

export function SameDebutYearList({ year, peers }: SameDebutYearListProps) {
  if (peers.length < MIN_DEBUT_PEERS_TO_SHOW) return null;

  return (
    <section className="mt-8" aria-label={`同じ${year}年デビューのVTuber`}>
      <h2 className="mb-3 text-base font-bold">同じ{year}年デビューのVTuber</h2>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
        {peers.map((peer) => {
          const office = peer.office.trim();
          return (
            <li key={peer.channelId} className="min-w-0">
              <Link
                href={`/vtuber/${peer.channelId}`}
                className="flex items-center gap-2 rounded-lg border border-zinc-200 p-2 text-sm transition hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
              >
                {peer.thumbnail && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={smallAvatar(peer.thumbnail, 64)}
                    alt=""
                    className="size-9 shrink-0 rounded-full object-cover"
                    loading="lazy"
                  />
                )}
                <div className="min-w-0">
                  <span className="block truncate">
                    {displayVtuberName(peer.name)}
                  </span>
                  <span className="block truncate text-xs text-zinc-500">
                    {office ? officeDisplayName(office) : "個人勢"}
                  </span>
                  <span className="block text-xs tabular-nums text-zinc-500">
                    登録者数 {formatCompact(peer.subscriberCount)}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm">
        <Link
          href={`/debut/${year}`}
          className="text-blue-600 hover:underline dark:text-blue-400"
        >
          {year}年デビューのVTuber一覧を見る
        </Link>
      </p>
    </section>
  );
}
