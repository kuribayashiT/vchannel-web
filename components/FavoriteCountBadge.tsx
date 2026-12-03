"use client";

import { useEffect, useState } from "react";
import { useFavoriteCount } from "@/hooks/useFavorites";

/** ヘッダーのお気に入りアイコンの右上に重ねる件数バッジ（マウント後のみ描画） */
export function FavoriteCountBadge() {
  const count = useFavoriteCount();
  const [prev, setPrev] = useState<number | null>(null);
  const [bump, setBump] = useState(false);

  // 件数が増えた瞬間だけ拡大する（初回の読み込みでは動かさない）
  if (count !== null && count !== prev) {
    setPrev(count);
    if (prev !== null && count > prev) setBump(true);
  }

  useEffect(() => {
    if (!bump) return;
    const timer = window.setTimeout(() => setBump(false), 200);
    return () => window.clearTimeout(timer);
  }, [bump]);

  if (count === null || count <= 0) return null;

  return (
    <span
      aria-hidden="true"
      className={`absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] font-semibold leading-4 text-white tabular-nums transition-transform duration-200 motion-reduce:transition-none ${
        bump ? "scale-125" : "scale-100"
      }`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
