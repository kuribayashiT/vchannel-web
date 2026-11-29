/**
 * 掲示板の NG ワード判定。React やブラウザ API に依存しない（サーバーからも使える）。
 * NG ワード（誹謗中傷・差別・性的表現）の判定は、NFKC 正規化・小文字化・空白除去のうえ、部分一致で行う。
 */
const NG_WORDS: readonly string[] = [
  // 誹謗中傷
  "死ね",
  "氏ね",
  "タヒね",
  "殺すぞ",
  "殺してやる",
  "ころすぞ",
  "消えろ",
  "ブス",
  // 差別
  "キチガイ",
  "きちがい",
  "ガイジ",
  "池沼",
  "チョン",
  "支那",
  "シナ人",
  // 性的表現
  "ちんこ",
  "チンコ",
  "ちんぽ",
  "チンポ",
  "まんこ",
  "マンコ",
  "セックス",
  "レイプ",
  "強姦",
  "オナニー",
  "中出し",
  "アナル",
];

/** 電話番号・メールアドレス・URL */
const NG_PATTERNS: readonly RegExp[] = [
  /0\d{1,4}[-\s]\d{1,4}[-\s]\d{3,4}/,
  /0[789]0\d{8}/,
  /[\w.+-]+@[\w-]+\.[\w.-]+/,
  /https?:\/\//i,
  /www\./i,
];

export function containsNgWord(text: string): boolean {
  if (!text) return false;
  const normalized = text.normalize("NFKC").toLowerCase();
  if (NG_PATTERNS.some((re) => re.test(normalized))) return true;
  const squashed = normalized.replace(/[\s\u200b-\u200d\ufeff]+/g, "");
  return NG_WORDS.some((w) => squashed.includes(w.normalize("NFKC").toLowerCase()));
}
