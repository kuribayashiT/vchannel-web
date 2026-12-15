import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked } from "marked";

export const GUIDE_CATEGORIES = [
  "特集",
  "事務所紹介",
  "データ解説",
  "使い方・入門",
] as const;

export type GuideCategory = (typeof GUIDE_CATEGORIES)[number];

export type GuideHeading = { id: string; text: string };

export type Guide = {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt?: string;
  category: GuideCategory;
  relatedVtubers?: string[];
  html: string;
  headings: GuideHeading[];
};

const GUIDE_DIR = path.join(process.cwd(), "content", "guide");
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RELATED_GUIDE_LIMIT = 3;

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return date.toISOString().slice(0, 10) === value;
}

/** 見出しの Markdown 記法を外して、表示用の文字列にする */
function plainHeadingText(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/[*_`~]/g, "")
    .replace(/\\(.)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** 見出しの id の規則：NFKC・小文字化・空白はハイフン・文字と数字とハイフン以外は除く */
function headingBaseId(text: string, position: number): string {
  const base = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}-]+/gu, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `section-${position}`;
}

/** 本文の Markdown から `## ` で始まる見出し（h2）を取り出す */
export function extractHeadings(body: string): GuideHeading[] {
  const headings: GuideHeading[] = [];
  const used = new Set<string>();
  let fence: string | null = null;

  for (const line of body.split(/\r?\n/)) {
    const fenceMatch = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (fence === null) fence = marker;
      else if (fence === marker) fence = null;
      continue;
    }
    if (fence !== null) continue;

    const match = line.match(/^## +(.+?)\s*$/);
    if (!match) continue;
    const text = plainHeadingText(match[1].replace(/\s+#+\s*$/, ""));
    if (!text) continue;

    const base = headingBaseId(text, headings.length + 1);
    let id = base;
    let suffix = 2;
    while (used.has(id)) {
      id = `${base}-${suffix}`;
      suffix += 1;
    }
    used.add(id);
    headings.push({ id, text });
  }
  return headings;
}

/** 本文の h2 に、extractHeadings と同じ id を順番に付ける */
function addHeadingIds(html: string, headings: GuideHeading[]): string {
  let index = 0;
  return html.replace(/<h2(\s[^>]*)?>/g, (match, attrs?: string) => {
    const heading = headings[index];
    index += 1;
    if (!heading) return match;
    const rest = (attrs ?? "").replace(/\sid=("[^"]*"|'[^']*')/, "");
    return `<h2 id="${heading.id}"${rest}>`;
  });
}

function parseGuide(filename: string): Guide {
  const slug = filename.slice(0, -".md".length);
  if (!SLUG_PATTERN.test(slug)) {
    throw new Error(`Invalid guide slug in filename: ${filename}`);
  }

  const source = readFileSync(path.join(GUIDE_DIR, filename), "utf8");
  const { data, content } = matter(source);
  if (
    typeof data.title !== "string" ||
    !data.title.trim() ||
    typeof data.description !== "string" ||
    !data.description.trim() ||
    !isDate(data.publishedAt) ||
    (data.updatedAt !== undefined && !isDate(data.updatedAt)) ||
    !GUIDE_CATEGORIES.includes(data.category)
  ) {
    throw new Error(`Invalid frontmatter in guide: ${filename}`);
  }

  if (
    data.relatedVtubers !== undefined &&
    (!Array.isArray(data.relatedVtubers) ||
      !data.relatedVtubers.every(
        (channelId: unknown) =>
          typeof channelId === "string" && channelId.trim().length > 0,
      ))
  ) {
    throw new Error(`Invalid relatedVtubers in guide: ${filename}`);
  }

  const headings = extractHeadings(content);
  const guide: Guide = {
    slug,
    title: data.title.trim(),
    description: data.description.trim(),
    publishedAt: data.publishedAt,
    category: data.category,
    html: addHeadingIds(marked.parse(content, { async: false }), headings),
    headings,
  };
  if (data.updatedAt) guide.updatedAt = data.updatedAt;
  if (data.relatedVtubers) guide.relatedVtubers = data.relatedVtubers;
  return guide;
}

export function getAllGuides(): Guide[] {
  return readdirSync(GUIDE_DIR)
    .filter((filename) => filename.endsWith(".md"))
    .map(parseGuide)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function getGuide(slug: string): Guide | undefined {
  return getAllGuides().find((guide) => guide.slug === slug);
}

/** 同じカテゴリーを優先して、新しい順に最大 3 件（自分自身は除く） */
export function getRelatedGuides(slug: string): Guide[] {
  const all = getAllGuides();
  const current = all.find((guide) => guide.slug === slug);
  const others = all.filter((guide) => guide.slug !== slug);
  if (!current) return others.slice(0, RELATED_GUIDE_LIMIT);
  const sameCategory = others.filter(
    (guide) => guide.category === current.category,
  );
  const rest = others.filter((guide) => guide.category !== current.category);
  return [...sameCategory, ...rest].slice(0, RELATED_GUIDE_LIMIT);
}
