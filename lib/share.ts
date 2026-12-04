/**
 * 共有ボタン用の純粋関数。現在時刻は使わない。
 */

export type ShareMedium = "x" | "copy" | "native";

/** X の投稿画面（intent）の URL。text に URL は含めず、url は別パラメータで渡す。 */
export function buildXShareUrl(opts: { text: string; url: string }): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(opts.text)}&url=${encodeURIComponent(opts.url)}`;
}

/**
 * 共有リンク用の UTM（utm_source=share&utm_medium={medium}）を付ける。
 * 既にクエリがあれば & でつなぐ。ハッシュは末尾に残す。
 * 不正な URL は入力をそのまま返す。
 */
export function appendShareUtm(url: string, medium: ShareMedium): string {
  try {
    // 不正な URL（相対パスなど）はここで例外になる
    new URL(url);
  } catch {
    return url;
  }
  const hashIndex = url.indexOf("#");
  const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const hash = hashIndex >= 0 ? url.slice(hashIndex) : "";
  let separator = "?";
  if (base.includes("?")) {
    separator = base.endsWith("?") || base.endsWith("&") ? "" : "&";
  }
  return `${base}${separator}utm_source=share&utm_medium=${medium}${hash}`;
}
