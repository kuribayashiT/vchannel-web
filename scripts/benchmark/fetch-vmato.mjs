// ベンチマーク先（data.vmato.jp）の「構造」を週 1 回取得し、先週との差分をまとめる。AI は使わない（無料）。
//
// 出力:
//   docs/benchmark/vmato-latest.json  今回のスナップショット
//   docs/benchmark/vmato-prev.json    前回のスナップショット（差分用）
//   docs/benchmark/vmato-report.md    人と AI が読む要約（構造 + 先週との差分）
//
// 取得するのは sitemap と約 25 ページだけ。1.5 秒ずつ間隔を空ける（robots.txt は全ページ Allow）。
// User-Agent には当サイト名などを入れない（汎用の名前にする）。
// 担当: Claude Code（パイプライン保守）。
import fs from 'fs';
import path from 'path';

const BASE = 'https://data.vmato.jp';
const OUT_DIR = path.join('docs', 'benchmark');
const UA = 'Mozilla/5.0 (compatible; benchmark-fetch/1.0)';
const DELAY_MS = 1500;
const FIXED_PAGES = ['/', '/ranking', '/birthdays', '/articles', '/groups', '/login-features'];
/** パターンごとの URL を全部保存するのは、この件数以下の小さな区分だけ（VTuber 5,000 件などは件数だけ） */
const SMALL_SECTION_MAX = 60;
const MAX_ARTICLE_PAGES = 5;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ja' } });
  const body = await res.text();
  return { status: res.status, body };
}

/** /vtuber/57ntt... → /vtuber/*（ID らしい部分を * にまとめる） */
export function urlPattern(p) {
  const parts = p.replace(/^https?:\/\/[^/]+/, '').split('?')[0].replace(/^\/+|\/+$/g, '').split('/');
  if (!parts[0]) return '/';
  const seg = (s) => (s.length > 20 || /\d/.test(s) ? '*' : s);
  let key = `/${parts[0]}`;
  if (parts.length > 1) key += `/${seg(parts[1])}`;
  if (parts.length > 2) key += '/*';
  return key;
}

function decode(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripTags(s) {
  return decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export function analyzePage(html) {
  const title = stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  const description = decode(
    html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i)?.[1] ??
      html.match(/<meta[^>]+content="([^"]*)"[^>]+name="description"/i)?.[1] ??
      '',
  );
  const headings = [...html.matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi)]
    .map((m) => `h${m[1]} ${stripTags(m[2])}`)
    .filter((h) => h.length > 3)
    .slice(0, 40);
  const jsonLdTypes = [
    ...new Set(
      [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].flatMap((m) =>
        [...m[1].matchAll(/"@type"\s*:\s*"([^"]+)"/g)].map((t) => t[1]),
      ),
    ),
  ];
  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '');
  const textLength = stripTags(body).replace(/\s/g, '').length;
  const links = {};
  for (const m of html.matchAll(/href="([^"#]+)"/g)) {
    const href = m[1];
    if (!(href.startsWith('/') || href.startsWith(BASE))) continue;
    if (/\.(css|js|png|jpe?g|webp|svg|ico|xml|json)(\?|$)/.test(href)) continue;
    const key = urlPattern(href);
    links[key] = (links[key] ?? 0) + 1;
  }
  return { title, description, headings, jsonLdTypes, textLength, internalLinkPatterns: links };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const latestFile = path.join(OUT_DIR, 'vmato-latest.json');
  const prev = fs.existsSync(latestFile) ? JSON.parse(fs.readFileSync(latestFile, 'utf8')) : null;

  // 1. sitemap
  const sm = await get(`${BASE}/sitemap.xml`);
  if (sm.status !== 200) throw new Error(`sitemap.xml の取得に失敗しました (HTTP ${sm.status})`);
  const urls = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(BASE, '') || '/');
  const groups = {};
  for (const u of urls) {
    const k = urlPattern(u);
    (groups[k] ??= []).push(u);
  }
  const sitemap = {
    total: urls.length,
    counts: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1])),
    smallSections: Object.fromEntries(
      Object.entries(groups).filter(([, v]) => v.length <= SMALL_SECTION_MAX).map(([k, v]) => [k, v]),
    ),
  };

  // 2. 取得するページを決める（固定 + ランキング全種 + 新しい記事 + VTuber・グループの見本 1 件ずつ）
  const prevArticles = new Set(prev?.sitemap?.smallSections?.['/articles/*'] ?? []);
  const articles = groups['/articles/*'] ?? [];
  const newArticles = articles.filter((u) => !prevArticles.has(u));
  const pickedArticles = (newArticles.length ? newArticles : articles.slice(-3)).slice(0, MAX_ARTICLE_PAGES);
  const targets = [
    ...FIXED_PAGES,
    ...(groups['/ranking/youtube/*'] ?? []),
    ...(groups['/ranking/twitch/*'] ?? []),
    ...pickedArticles,
    ...(groups['/vtuber/*'] ?? []).slice(0, 1),
    ...(groups['/group/*'] ?? []).slice(0, 1),
  ];
  // sitemap に新しく出てきた小さな区分（新機能のページ）も見る
  for (const [k, v] of Object.entries(sitemap.smallSections)) {
    if (prev && !(k in (prev.sitemap?.counts ?? {}))) targets.push(...v.slice(0, 2));
  }

  const pages = [];
  for (const p of [...new Set(targets)]) {
    await sleep(DELAY_MS);
    try {
      const r = await get(`${BASE}${p}`);
      pages.push({ path: p, status: r.status, bytes: r.body.length, ...(r.status === 200 ? analyzePage(r.body) : {}) });
      console.log(`${r.status} ${p}`);
    } catch (e) {
      pages.push({ path: p, status: 0, error: String(e.message ?? e) });
      console.log(`ERR ${p} ${e.message}`);
    }
  }

  const snapshot = { fetchedAt: new Date().toISOString(), sitemap, pages };
  if (prev) fs.writeFileSync(path.join(OUT_DIR, 'vmato-prev.json'), `${JSON.stringify(prev, null, 1)}\n`);
  fs.writeFileSync(latestFile, `${JSON.stringify(snapshot, null, 1)}\n`);
  fs.writeFileSync(path.join(OUT_DIR, 'vmato-report.md'), buildReport(snapshot, prev, newArticles));
  console.log(`保存しました: ${OUT_DIR}/vmato-latest.json, vmato-report.md（ページ ${pages.length} 件）`);
}

function buildReport(cur, prev, newArticles) {
  const L = [];
  L.push(`# ベンチマーク: data.vmato.jp（${cur.fetchedAt.slice(0, 10)} 取得）`, '');
  L.push('自動生成（scripts/benchmark/fetch-vmato.mjs）。編集しないこと。', '');

  L.push('## 先週からの変化', '');
  if (!prev) {
    L.push('- 初回の取得のため、差分はありません。', '');
  } else {
    const changes = [];
    const pc = prev.sitemap.counts;
    const cc = cur.sitemap.counts;
    for (const k of new Set([...Object.keys(pc), ...Object.keys(cc)])) {
      const a = pc[k] ?? 0;
      const b = cc[k] ?? 0;
      if (a === 0 && b > 0) changes.push(`- **新しい種類のページ** \`${k}\`: ${b} 件（例: ${(cur.sitemap.smallSections[k] ?? []).slice(0, 3).join(', ')}）`);
      else if (b === 0 && a > 0) changes.push(`- ページの種類がなくなった \`${k}\`（前回 ${a} 件）`);
      else if (a !== b && Math.abs(b - a) >= Math.max(3, a * 0.05)) changes.push(`- \`${k}\`: ${a} → ${b} 件`);
    }
    for (const u of newArticles) changes.push(`- 新しい記事: ${u}`);
    const prevPages = Object.fromEntries((prev.pages ?? []).map((p) => [p.path, p]));
    for (const p of cur.pages) {
      const q = prevPages[p.path];
      if (!q || !p.headings || !q.headings) continue;
      const added = p.headings.filter((h) => !q.headings.includes(h));
      const removed = q.headings.filter((h) => !p.headings.includes(h));
      // ランキングの日付など、毎週変わるだけの見出しは除く
      const meaningful = (h) => !/\d{4}年|\d+月\d+日|TOP\d+|\d+人|\d+件/.test(h);
      const a2 = added.filter(meaningful);
      const r2 = removed.filter(meaningful);
      if (a2.length || r2.length) {
        changes.push(`- \`${p.path}\` の見出し: ${a2.length ? `追加 ${a2.slice(0, 6).join(' / ')}` : ''}${r2.length ? ` 削除 ${r2.slice(0, 6).join(' / ')}` : ''}`);
      }
      if (q.title && p.title && q.title !== p.title && !/\d{4}年\d{2}月/.test(p.title)) {
        changes.push(`- \`${p.path}\` の title: 「${q.title}」→「${p.title}」`);
      }
    }
    L.push(...(changes.length ? changes : ['- 目立った変化はありません。']), '');
  }

  L.push('## サイトの構成（sitemap）', '');
  L.push(`合計 ${cur.sitemap.total} URL`, '');
  for (const [k, v] of Object.entries(cur.sitemap.counts)) L.push(`- \`${k}\`: ${v}`);
  L.push('');
  const arts = cur.sitemap.smallSections['/articles/*'] ?? [];
  if (arts.length) L.push('記事の URL:', '', ...arts.map((u) => `- ${u}`), '');

  L.push('## ページごとの構造', '');
  for (const p of cur.pages) {
    L.push(`### \`${p.path}\`（HTTP ${p.status}${p.textLength ? `・本文 約${p.textLength}字` : ''}）`, '');
    if (p.title) L.push(`- title: ${p.title}`);
    if (p.description) L.push(`- description: ${p.description.slice(0, 160)}`);
    if (p.jsonLdTypes?.length) L.push(`- 構造化データ: ${p.jsonLdTypes.join(', ')}`);
    if (p.headings?.length) L.push(`- 見出し: ${p.headings.slice(0, 20).join(' / ')}`);
    if (p.internalLinkPatterns) {
      const top = Object.entries(p.internalLinkPatterns).sort((a, b) => b[1] - a[1]).slice(0, 12);
      L.push(`- 内部リンク先: ${top.map(([k, v]) => `${k}×${v}`).join(', ')}`);
    }
    L.push('');
  }
  return `${L.join('\n')}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
