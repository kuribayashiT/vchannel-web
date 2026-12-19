// ベンチマーク（data.vmato.jp）と Search Console の要約をもとに、改善タスクを AI に作らせて
// COPILOT_TASK.md の「AI 提案タスク」セクションに追記する。
//
//   node scripts/benchmark/propose.mjs --count 4 --source weekly   … 週 1 回のベンチマーク後
//   （scripts/weekly-ai-analyzer.js からも proposeTasks() を呼ぶ … 毎日の補充）
//
// 費用を抑えるため、FRONTEND_SPEC.md 全文は渡さず見出しだけ、レポートも文字数を切って渡す。
// AI の出力は JSON（構造化出力）で受け取り、対象ファイルがパイプラインで書けるものかをここで検査してから
// Markdown に組み立てる（AI に COPILOT_TASK.md を直接書かせない）。
// 担当: Claude Code（パイプライン保守）。
import Anthropic from '@anthropic-ai/sdk';
import fs from 'fs';
import path from 'path';
import {
  appendToAiSection,
  countOpenPipelineTasks,
  isPipelineWritable,
  readTaskFile,
  taskTitleLines,
  writeTaskFileSafely,
} from '../task-md.mjs';

const MODEL = 'claude-sonnet-5-5';
const BENCH_DIR = path.join('docs', 'benchmark');
const SITE = 'https://www.vchannel.net';
const MAX_FILES = 6;

function readIf(file, maxChars) {
  if (!fs.existsSync(file)) return '';
  const t = fs.readFileSync(file, 'utf8');
  return t.length > maxChars ? `${t.slice(0, maxChars)}\n…（以下省略）` : t;
}

/** app/ 配下の page.tsx / route.ts から、このサイトの URL 一覧を作る（管理画面と API は除く） */
function siteRoutes() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'page.tsx' || e.name === 'route.ts') {
        const r = `/${path.relative('app', path.dirname(p)).split(path.sep).join('/')}`.replace(/\/$/, '') || '/';
        if (!/^\/(admin|api)(\/|$)/.test(r)) out.push(r);
      }
    }
  };
  walk('app');
  return out.sort();
}

async function sitemapSummary() {
  try {
    const xml = await (await fetch(`${SITE}/sitemap.xml`)).text();
    const counts = {};
    for (const m of xml.matchAll(/<loc>https:\/\/www\.vchannel\.net([^<]*)<\/loc>/g)) {
      const parts = m[1].replace(/^\/|\/$/g, '').split('/');
      const key = parts[0] ? `/${parts[0]}${parts.length > 1 ? '/*' : ''}` : '/';
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `- ${k}: ${v}`)
      .join('\n');
  } catch {
    return '（取得できませんでした）';
  }
}

function specHeadings() {
  return readIf('FRONTEND_SPEC.md', 1e7)
    .split('\n')
    .filter((l) => /^#{2,3} /.test(l))
    .join('\n');
}

const SCHEMA = {
  type: 'object',
  properties: {
    tasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'タスク名（30 字程度）' },
          aim: { type: 'string', enum: ['access', 'adsense', 'both'] },
          background: { type: 'string', description: 'なぜやるか。ベンチマークや検索の数字のどこを根拠にしたか' },
          target_files: {
            type: 'array',
            items: {
              type: 'object',
              properties: { path: { type: 'string' }, optional: { type: 'boolean' } },
              required: ['path', 'optional'],
              additionalProperties: false,
            },
          },
          spec: { type: 'array', items: { type: 'string' } },
          done_criteria: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'aim', 'background', 'target_files', 'spec', 'done_criteria'],
        additionalProperties: false,
      },
    },
  },
  required: ['tasks'],
  additionalProperties: false,
};

function buildPrompt({ count, source, taskFile }) {
  return `あなたは VTuber データサイト「Vちゃんねる」（${SITE}）の PM です。
運営の目標は (1) 検索からのアクセスを増やすこと、(2) Google AdSense の審査に合格すること です。
下の資料をもとに、自動開発パイプラインが 1 回（1 PR）で実装できる改善タスクを ${count} 件作ってください。

# 守ること（必ず）
- 対象ファイルは app/・components/・lib/・hooks/・types/ 配下の .ts / .tsx / .css だけ。最大 ${MAX_FILES} ファイル。新規作成も可。
  変更しなくてもよいファイルは optional: true にする。FRONTEND_SPEC.md は optional: true でのみ入れてよい。
- app/admin・app/api/admin・components/admin・lib/admin・proxy.ts、content/・scripts/・.github/ は対象にしない。
- 中身の薄いページを大量に作るタスクは出さない（2026-12 に、薄いページが多いせいで検索の評価が大きく下がった）。
  新しい種類のページを作るなら、1 ページに十分な情報（表・要約文・比較など）があり、件数が少ないものは noindex にすること。
- 既存のタスク（完了済みを含む）と同じ内容は出さない。
- 競合のデザインや文章をまねるのではなく、「競合にあって Vちゃんねるにない、利用者に役立つ情報や導線」を作る。
- 実在しないデータを前提にしない（使えるのは YouTube の登録者数・再生数・動画、配信予定、誕生日・デビュー日、事務所、ニュース、掲示板）。
- spec は、実装者が迷わない具体的な日本語で書く（表示する文言、並び順、件数、どのデータを使うか）。
- done_criteria には必ず「npx tsc --noEmit と npm run build が通る」を入れる。
- 根拠（background）には、下の資料のどこを見てそう考えたかを書く。

# 今回の依頼の種類
${source === 'weekly' ? '週 1 回のベンチマーク調査のあと。競合の新しい動きや、検索の数字から見える改善を優先する。' : 'パイプラインのタスクが残り少ないための補充。小さく確実に効くものを優先する。'}

# 資料 1: 競合 data.vmato.jp の構造と先週からの変化（自動取得）
${readIf(path.join(BENCH_DIR, 'vmato-report.md'), 14000) || '（まだ取得していません）'}

# 資料 2: Vちゃんねるの Search Console（自動取得。未設定なら空）
${readIf(path.join(BENCH_DIR, 'gsc-report.md'), 8000) || '（未設定）'}

# 資料 3: Vちゃんねるのページ（app/ のルート）
${siteRoutes().join('\n')}

# 資料 4: Vちゃんねるの sitemap に載っているページ数
${'__SITEMAP__'}

# 資料 5: 仕様書 FRONTEND_SPEC.md の見出し
${specHeadings()}

# 資料 6: 既存のタスク名（完了済みを含む。重複させないこと）
${taskTitleLines(taskFile)}
`;
}

export function render(task, id) {
  const L = [`- [ ] **${id}. ${task.title.trim()}**`];
  L.push(`  - **ねらい**: ${{ access: 'アクセス増', adsense: 'AdSense 合格', both: 'アクセス増・AdSense 合格' }[task.aim]}`);
  L.push(`  - **背景**: ${task.background.trim().replace(/\n+/g, ' ')}`);
  L.push('  - **対象ファイル**:');
  for (const f of task.target_files) L.push(`    \`${f.path}\`${f.optional ? '（任意）' : ''}`);
  L.push('  - **仕様**:');
  for (const s of task.spec) L.push(`    - ${s.trim().replace(/\n+/g, ' ')}`);
  L.push('  - **完了条件**:');
  for (const s of task.done_criteria) L.push(`    - ${s.trim().replace(/\n+/g, ' ')}`);
  return L.join('\n');
}

/** パイプラインが実装できる形かを検査し、問題があれば理由を返す */
export function problemsOf(task) {
  const files = task.target_files ?? [];
  if (!files.length) return '対象ファイルがない';
  if (files.length > MAX_FILES) return `対象ファイルが ${files.length} 個（上限 ${MAX_FILES}）`;
  for (const f of files) {
    if (f.path === 'FRONTEND_SPEC.md' && f.optional) continue;
    if (!isPipelineWritable(f.path)) return `パイプラインが書けないファイル: ${f.path}`;
  }
  if (!files.some((f) => !f.optional && isPipelineWritable(f.path))) return '必須の対象ファイルがない';
  if (!task.spec?.length || !task.done_criteria?.length) return '仕様か完了条件が空';
  return null;
}

/** 未完了タスクがこれ以上あるときは、週次でも追加しない（手動で何度も回したときに積み上がるのを防ぐ） */
const MAX_OPEN_BEFORE_PROPOSE = 8;

export async function proposeTasks({ count, source }) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY が未設定です。');
  const before = readTaskFile();
  const open = countOpenPipelineTasks(before);
  if (open >= MAX_OPEN_BEFORE_PROPOSE) {
    console.log(`未完了タスクが ${open} 件あるため、今回は提案しません（上限 ${MAX_OPEN_BEFORE_PROPOSE} 件）。`);
    return 0;
  }
  count = Math.min(count, MAX_OPEN_BEFORE_PROPOSE - open);
  const prompt = buildPrompt({ count, source, taskFile: before }).replace('__SITEMAP__', await sitemapSummary());

  const client = new Anthropic();
  // 拒否されたときは同じリクエストを別モデルで自動でやり直す（server-side fallback）
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{ role: 'user', content: prompt }],
  });
  console.log(`使用トークン: 入力 ${response.usage.input_tokens} / 出力 ${response.usage.output_tokens}`);
  if (response.stop_reason === 'refusal') throw new Error('AI が応答を拒否しました。');
  if (response.stop_reason === 'max_tokens') throw new Error('出力が途中で切れました。');
  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const { tasks } = JSON.parse(text);

  const jst = new Date(Date.now() + 9 * 3600 * 1000).toISOString();
  const prefix = `AI-${source === 'weekly' ? 'BM' : 'RF'}-${jst.slice(0, 10).replace(/-/g, '')}`;
  const existing = taskTitleLines(before);
  // 同じ日に何度実行しても番号が重ならないよう、既存の最大番号の続きから振る
  const used = [...before.matchAll(new RegExp(`${prefix}-(\\d+)`, 'g'))].map((m) => Number(m[1]));
  let next = used.length ? Math.max(...used) + 1 : 1;
  const blocks = [];
  tasks.slice(0, count).forEach((t) => {
    const problem = problemsOf(t);
    if (problem) return console.log(`捨てました（${problem}）: ${t.title}`);
    if (existing.includes(t.title.trim())) return console.log(`捨てました（同名のタスクあり）: ${t.title}`);
    blocks.push(render(t, `${prefix}-${next++}`));
  });
  if (!blocks.length) {
    console.log('追記できるタスクがありませんでした。');
    return 0;
  }
  let after = before;
  for (const b of blocks) after = appendToAiSection(after, b);
  writeTaskFileSafely(before, after);
  console.log(`COPILOT_TASK.md に ${blocks.length} 件追記しました:\n${blocks.map((b) => b.split('\n')[0]).join('\n')}`);
  return blocks.length;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (name, def) => {
    const i = process.argv.indexOf(`--${name}`);
    return i === -1 ? def : process.argv[i + 1];
  };
  proposeTasks({ count: Number(arg('count', '4')), source: arg('source', 'weekly') }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
