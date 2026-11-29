export interface ChatThread {
  id: string;
  name: string;
  office: string;
  postCount: number;
  lastUpdated: string | null;
}

export interface ChatPost {
  id: string;
  threadId: string;
  author: string;
  content: string;
  postNo: number;
  parentNo: number;
  isBot: boolean;
  createdAt: string | null;
}

/** GET /api/chat/posts のレスポンス。posts は postNo 昇順 */
export type ChatPostPage = { posts: ChatPost[]; hasMore: boolean };

export interface ChatPostGroup {
  parent: ChatPost;
  replies: ChatPost[];
}

/** 配信ごとの話題スレ */
export interface ChatTopic {
  id: string;
  videoId: string;
  title: string;
  channelId: string;
  channelTitle: string;
  thumbnail: string;
  isLive: boolean;
  postCount: number;
  lastUpdated: string | null;
}

export const MAX_CONTENT = 500;
export const MAX_AUTHOR = 20;
export const DEFAULT_AUTHOR = "名無しさん";
/** 最後に使った名前を覚える localStorage のキー */
export const AUTHOR_STORAGE_KEY = "chat:author";

/** 話題スレの文書 ID（`v_` + YouTube 動画 ID） */
export const TOPIC_ID_RE = /^v_[A-Za-z0-9_-]{11}$/;
/** 最後の書き込みからこの時間を過ぎた話題スレは一覧に出さない */
export const TOPIC_TTL_HOURS = 48;

export function topicIdOf(videoId: string): string {
  return `v_${videoId}`;
}

export function videoIdOfTopic(topicId: string): string {
  return topicId.startsWith("v_") ? topicId.slice(2) : topicId;
}

export function isTopicId(id: string): boolean {
  return TOPIC_ID_RE.test(id);
}

/** 日替わりのお題（10 個） */
export const CHAT_TOPICS: readonly string[] = [
  "最近いちばん笑った配信は？",
  "推しを知ったきっかけ",
  "今週の配信でよかったところ",
  "初見さんにおすすめの切り抜き・アーカイブ",
  "最近ハマってる歌ってみた・オリ曲",
  "コラボしてほしい組み合わせ",
  "記念配信の思い出",
  "今やってるゲーム配信の感想",
  "推しの好きなところをひとつ",
  "今日の配信、何見る？",
];

const TOPIC_STEPS = [1, 3, 7, 9] as const; // 10 と互いに素な歩幅

/**
 * JST の日付文字列（yyyy-MM-dd）から決まる順番でお題を選ぶ。
 * 同じ日なら全員同じ。Math.random は使わない（hydration のずれ防止）。
 */
export function pickTopics(dateKey: string, count = 3): string[] {
  const seed = Number(dateKey.replace(/\D/g, "")) || 0;
  const n = CHAT_TOPICS.length;
  const start = seed % n;
  const step = TOPIC_STEPS[Math.floor(seed / n) % TOPIC_STEPS.length];
  const total = Math.min(count, n);
  return Array.from({ length: total }, (_, i) => CHAT_TOPICS[(start + i * step) % n]);
}

/** `>>N` アンカーの最小値（なければ 0） */
export function extractParentNo(content: string): number {
  const nums = [...content.matchAll(/>>(\d{1,6})/g)].map((m) => Number(m[1]));
  return nums.length ? Math.min(...nums) : 0;
}

/**
 * 投稿を「親コメント＋返信群」にまとめる。返信の返信も最上位の親に束ねる。
 * 参照先が存在しない/不正な parentNo は親コメントとして扱う。
 */
export function groupPostsByParent(posts: ChatPost[]): ChatPostGroup[] {
  const ordered = [...posts].sort((a, b) => a.postNo - b.postNo);
  const byNo = new Map(ordered.map((p) => [p.postNo, p]));
  const roots: ChatPost[] = [];
  const repliesByRoot = new Map<number, ChatPost[]>();

  const rootNoOf = (post: ChatPost): number => {
    let current = post;
    const seen = new Set<number>();
    while (current.parentNo > 0 && byNo.has(current.parentNo)) {
      if (seen.has(current.parentNo)) break;
      seen.add(current.parentNo);
      const next = byNo.get(current.parentNo);
      if (!next) break;
      current = next;
    }
    return current.postNo;
  };

  for (const post of ordered) {
    const rootNo = rootNoOf(post);
    if (rootNo === post.postNo) {
      roots.push(post);
      continue;
    }
    repliesByRoot.set(rootNo, [...(repliesByRoot.get(rootNo) ?? []), post]);
  }

  return roots.map((parent) => ({
    parent,
    replies: repliesByRoot.get(parent.postNo) ?? [],
  }));
}

export function validatePost(
  body: unknown,
):
  | { ok: true; threadId: string; content: string; author: string }
  | { ok: false; error: string } {
  if (typeof body !== "object" || body === null) {
    return { ok: false, error: "不正なリクエストです" };
  }
  const b = body as Record<string, unknown>;
  const threadId = typeof b.threadId === "string" ? b.threadId : "";
  const content = typeof b.content === "string" ? b.content.trim() : "";
  const author =
    (typeof b.author === "string" ? b.author.trim() : "") || DEFAULT_AUTHOR;
  if (!/^[A-Za-z0-9]{10,40}$/.test(threadId) && !isTopicId(threadId)) {
    return { ok: false, error: "スレッドが不正です" };
  }
  if (!content) return { ok: false, error: "投稿内容を入力してください" };
  if (content.length > MAX_CONTENT) {
    return {
      ok: false,
      error: `本文は${MAX_CONTENT}文字以内で入力してください`,
    };
  }
  if (author.length > MAX_AUTHOR) {
    return {
      ok: false,
      error: `名前は${MAX_AUTHOR}文字以内で入力してください`,
    };
  }
  return { ok: true, threadId, content, author };
}
