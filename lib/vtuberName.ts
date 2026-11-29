const JAPANESE_RE = /[\u3040-\u30ff\u3400-\u9fff]/;

/**
 * チャンネル名から装飾を外した表示名を返す。
 * 例: `Miko Ch. さくらみこ` → `さくらみこ`、`Kuzuha Channel` → `Kuzuha`。
 */
export function displayVtuberName(raw: string): string {
  const original = raw.trim();
  if (!original) return raw;

  // 【】〖〗『』[] の中身を外す
  let s = original
    .replace(/[【〖『[][^】〗』\]]*[】〗』\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // 「/」「Ch.」「Channel」で区切る
  const parts = s
    .split(/\s*\/\s*|\s*\bCh\.\s*|\s*\bChannel\b\s*/i)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (parts.length > 0) {
    s = parts.find((p) => JAPANESE_RE.test(p)) ?? parts[0];
  }

  // 「 - 事務所名」を外す
  s = s.replace(/\s+[-–—]\s+.*$/, "").trim();
  // 末尾の hololive / にじさんじ
  s = s.replace(/\s*(hololive|ホロライブ|にじさんじ)\s*$/i, "").trim();
  // 末尾のチャンネル
  s = s.replace(/\s*(ちゃんねる|チャンネル)\s*$/, "").trim();
  // 日本語名の後ろのローマ字
  if (JAPANESE_RE.test(s)) {
    s = s.replace(/\s+[A-Za-z][A-Za-z .'\-]*$/, "").trim();
  }

  return s || original;
}
