// Search Console API から、検索の数字と主要ページのインデックス状況を取得する（週 1 回）。
//
// 必要な設定（どちらか 1 つ。なければ何もせず正常終了する）:
//   A. GitHub Secret GSC_OAUTH_JSON … 運営者の Google アカウントで許可した
//      {"client_id","client_secret","refresh_token"}。scripts/benchmark/gsc-oauth-setup.mjs で作る
//   B. GitHub Secret GSC_SERVICE_ACCOUNT_JSON … サービスアカウントの JSON キー（中身をそのまま）
//      そのメールアドレスを Search Console のプロパティにユーザーとして追加しておく
//      （2026-12 時点、追加画面で「メールアドレスが見つかりません」になり使えなかったため A を併設）
//
// 出力:
//   docs/benchmark/gsc-latest.json  … 生データ
//   docs/benchmark/gsc-report.md    … 人と AI が読む要約
//
// 外部ライブラリを増やさないため、サービスアカウントの JWT 署名は node:crypto で行う。
// 担当: Claude Code（パイプライン保守）。
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const OUT_DIR = path.join('docs', 'benchmark');
const SITE_HOST = 'vchannel.net';
const PUBLIC_ORIGIN = 'https://www.vchannel.net';
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
/** URL 検査 API で状態を確かめる主要ページ（ガイド記事は content/guide から自動で足す） */
const KEY_PATHS = [
  '/',
  '/ranking',
  '/vtuber',
  '/office',
  '/debut',
  '/milestones',
  '/events',
  '/events/month/12',
  '/reports',
  '/guide',
  '/about',
  '/editorial-policy',
];
const MAX_INSPECT = 40;

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function getAccessToken(key) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(
    JSON.stringify({ iss: key.client_email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }),
  );
  const signature = b64url(crypto.sign('RSA-SHA256', Buffer.from(`${header}.${claim}`), key.private_key));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claim}.${signature}`,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`アクセストークンの取得に失敗しました: ${JSON.stringify(data)}`);
  return data.access_token;
}

async function getAccessTokenFromRefresh(o) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: o.client_id,
      client_secret: o.client_secret,
      refresh_token: o.refresh_token,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`アクセストークンの取得に失敗しました: ${JSON.stringify(data)}`);
  return data.access_token;
}

async function api(token, url, body) {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}: ${JSON.stringify(data).slice(0, 400)}`);
  return data;
}

const ymd = (d) => d.toISOString().slice(0, 10);
function range(daysAgoEnd, days) {
  const end = new Date(Date.now() - daysAgoEnd * 86400000);
  const start = new Date(end.getTime() - (days - 1) * 86400000);
  return { startDate: ymd(start), endDate: ymd(end) };
}

function guidePaths() {
  const dir = path.join('content', 'guide');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => `/guide/${f.replace(/\.md$/, '')}`);
}

async function main() {
  const oauthRaw = process.env.GSC_OAUTH_JSON;
  const saRaw = process.env.GSC_SERVICE_ACCOUNT_JSON;
  let token;
  let who;
  // どちらの Secret に入れても動くよう、中身（refresh_token があるか）で方式を決める
  const saParsed = saRaw ? JSON.parse(saRaw) : null;
  const oauth = oauthRaw ? JSON.parse(oauthRaw) : saParsed?.refresh_token ? saParsed : null;
  if (oauth) {
    who = `運営者の Google アカウント（${oauthRaw ? 'GSC_OAUTH_JSON' : 'GSC_SERVICE_ACCOUNT_JSON に入った OAuth 情報'}）`;
    token = await getAccessTokenFromRefresh(oauth);
  } else if (saParsed) {
    const sa = saParsed;
    who = `サービスアカウント ${sa.client_email}（GSC_SERVICE_ACCOUNT_JSON）`;
    token = await getAccessToken(sa);
  } else {
    console.log('GSC_OAUTH_JSON も GSC_SERVICE_ACCOUNT_JSON も未設定のため、Search Console の取得をスキップします。');
    return;
  }

  const sites = (await api(token, 'https://www.googleapis.com/webmasters/v3/sites')).siteEntry ?? [];
  const candidates = sites.map((s) => s.siteUrl).filter((u) => u.includes(SITE_HOST));
  const siteUrl = candidates.find((u) => u.startsWith('sc-domain:')) ?? candidates[0];
  console.log(`認証: ${who}`);
  console.log(`見えているプロパティ: ${sites.map((s) => s.siteUrl).join(', ') || '（なし）'}`);
  if (!siteUrl) {
    throw new Error(`${who} が見られるプロパティに ${SITE_HOST} がありません。`);
  }
  const q = (body) =>
    api(token, `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, body);

  // 検索の数字は 2〜3 日遅れで確定するので、3 日前までの 28 日間と、その前の 28 日間を比べる
  const cur = range(3, 28);
  const prev = range(31, 28);
  const [totalCur, totalPrev, queries, pagesRows, daily] = await Promise.all([
    q({ ...cur }),
    q({ ...prev }),
    q({ ...cur, dimensions: ['query'], rowLimit: 50 }),
    q({ ...cur, dimensions: ['page'], rowLimit: 50 }),
    q({ ...range(3, 56), dimensions: ['date'], rowLimit: 100 }),
  ]);

  // 主要ページのインデックス状況（URL 検査 API。1 日 2,000 件まで）
  const inspect = [];
  for (const p of [...KEY_PATHS, ...guidePaths()].slice(0, MAX_INSPECT)) {
    try {
      const r = await api(token, 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
        inspectionUrl: `${PUBLIC_ORIGIN}${p}`,
        siteUrl,
      });
      const s = r.inspectionResult?.indexStatusResult ?? {};
      inspect.push({ path: p, verdict: s.verdict, coverageState: s.coverageState, lastCrawlTime: s.lastCrawlTime ?? null });
    } catch (e) {
      inspect.push({ path: p, error: String(e.message).slice(0, 200) });
    }
  }

  const data = {
    fetchedAt: new Date().toISOString(),
    siteUrl,
    periods: { cur, prev },
    totals: { cur: totalCur.rows?.[0] ?? null, prev: totalPrev.rows?.[0] ?? null },
    queries: queries.rows ?? [],
    pages: pagesRows.rows ?? [],
    daily: daily.rows ?? [],
    inspect,
  };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'gsc-latest.json'), `${JSON.stringify(data, null, 1)}\n`);
  fs.writeFileSync(path.join(OUT_DIR, 'gsc-report.md'), buildReport(data));
  console.log(`保存しました: ${OUT_DIR}/gsc-latest.json, gsc-report.md（検索語 ${data.queries.length}・ページ ${data.pages.length}・検査 ${inspect.length}）`);
}

function fmt(row) {
  if (!row) return 'データなし';
  return `クリック ${row.clicks} / 表示 ${row.impressions} / CTR ${(row.ctr * 100).toFixed(1)}% / 平均掲載順位 ${row.position.toFixed(1)}`;
}

function buildReport(d) {
  const L = [];
  L.push(`# Search Console（${d.fetchedAt.slice(0, 10)} 取得・${d.siteUrl}）`, '');
  L.push('自動生成（scripts/benchmark/fetch-gsc.mjs）。編集しないこと。', '');
  L.push('## 合計', '');
  L.push(`- 直近 28 日（${d.periods.cur.startDate}〜${d.periods.cur.endDate}）: ${fmt(d.totals.cur)}`);
  L.push(`- その前の 28 日（${d.periods.prev.startDate}〜${d.periods.prev.endDate}）: ${fmt(d.totals.prev)}`, '');
  L.push('## 検索語（表示回数の多い順・直近 28 日）', '');
  L.push('| 検索語 | 表示 | クリック | 順位 |', '|---|---|---|---|');
  for (const r of [...d.queries].sort((a, b) => b.impressions - a.impressions).slice(0, 40)) {
    L.push(`| ${r.keys[0]} | ${r.impressions} | ${r.clicks} | ${r.position.toFixed(1)} |`);
  }
  L.push('', '## ページ（表示回数の多い順・直近 28 日）', '');
  L.push('| ページ | 表示 | クリック | 順位 |', '|---|---|---|---|');
  for (const r of [...d.pages].sort((a, b) => b.impressions - a.impressions).slice(0, 30)) {
    L.push(`| ${r.keys[0].replace(PUBLIC_ORIGIN, '')} | ${r.impressions} | ${r.clicks} | ${r.position.toFixed(1)} |`);
  }
  L.push('', '## 主要ページのインデックス状況（URL 検査）', '');
  L.push('| ページ | 状態 | 最終クロール |', '|---|---|---|');
  for (const r of d.inspect) {
    L.push(`| ${r.path} | ${r.error ? `取得失敗` : `${r.coverageState ?? '-'}`} | ${r.lastCrawlTime?.slice(0, 10) ?? '-'} |`);
  }
  return `${L.join('\n')}\n`;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
