"use client";

import { Check, Link2, Share2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { appendShareUtm, buildXShareUrl } from "@/lib/share";

type ShareButtonsProps = {
  /** サーバーで SITE_URL から作った絶対 URL（canonical と同じ） */
  url: string;
  /** 端末の共有で使うタイトル */
  title: string;
  /** X に入れる本文（URL は含めない） */
  xText: string;
};

type CopyState = "idle" | "copied" | "failed";

const RESET_MS = 2000;

const subscribe = () => () => {};
const getCanNativeShare = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";
// サーバー・ハイドレーション時は false（マウント後に判定が入る）
const getServerCanNativeShare = () => false;

const buttonClass =
  "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 active:scale-[0.98] touch-manipulation dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900";

export function ShareButtons({ url, title, xText }: ShareButtonsProps) {
  const canNativeShare = useSyncExternalStore(
    subscribe,
    getCanNativeShare,
    getServerCanNativeShare,
  );
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const showCopyState = useCallback((next: CopyState) => {
    setCopyState(next);
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setCopyState("idle");
      timerRef.current = null;
    }, RESET_MS);
  }, []);

  const handleCopy = async () => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      showCopyState("failed");
      return;
    }
    try {
      await navigator.clipboard.writeText(appendShareUtm(url, "copy"));
      showCopyState("copied");
    } catch {
      showCopyState("failed");
    }
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({ title, url: appendShareUtm(url, "native") });
    } catch {
      // AbortError（ユーザーのキャンセル）を含め、何も表示しない
    }
  };

  const xHref = buildXShareUrl({ text: xText, url: appendShareUtm(url, "x") });

  const copyLabel =
    copyState === "copied"
      ? "コピーしました"
      : copyState === "failed"
        ? "コピーできませんでした"
        : "リンクをコピー";

  return (
    <div>
      <div className="flex min-h-9 flex-wrap gap-2">
        <a
          href={xHref}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass}
        >
          <Share2 size={14} aria-hidden="true" />
          X で共有
        </a>
        <button type="button" onClick={handleCopy} className={buttonClass}>
          {copyState === "copied" ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Link2 size={14} aria-hidden="true" />
          )}
          {copyLabel}
        </button>
        {canNativeShare && (
          <button type="button" onClick={handleNativeShare} className={buttonClass}>
            <Share2 size={14} aria-hidden="true" />
            共有…
          </button>
        )}
      </div>
      <p aria-live="polite" className="sr-only">
        {copyState === "copied"
          ? "コピーしました"
          : copyState === "failed"
            ? "コピーできませんでした"
            : ""}
      </p>
    </div>
  );
}
