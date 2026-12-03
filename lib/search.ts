export function normalizeForSearch(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ぁ-ゖ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60))
    .replace(/[\s・]/g, "");
}

/**
 * キーワードを空白（全角含む）で区切り、各語を normalizeForSearch で正規化する。
 * 正規化すると空になる語は除く。空白区切りの複数語を AND で照合する用途。
 */
export function parseSearchTerms(keyword: string): string[] {
  return keyword
    .split(/\s+/)
    .map((term) => normalizeForSearch(term))
    .filter((term) => term.length > 0);
}
