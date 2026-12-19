// Search Console を運営者の Google アカウントで読むための、一度だけの許可手続き。
//
// 使い方（運営者が自分のターミナルで実行する。出力に秘密の値が出るので、AI には実行させない）:
//   node scripts/benchmark/gsc-oauth-setup.mjs <ダウンロードした OAuth クライアントの JSON のパス>
//
// 1. 表示された URL をブラウザで開き、Search Console のオーナーのアカウントで許可する
// 2. 最後に開く「localhost」のページはエラー表示でよい。そのページのアドレス欄の URL を丸ごとコピーして、ターミナルに貼る
// 3. 表示された 1 行の JSON を、GitHub Secret GSC_OAUTH_JSON に貼る
//
// 担当: Claude Code（パイプライン保守）。
import fs from 'fs';
import readline from 'readline';

const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const REDIRECT_URI = 'http://localhost:8765';

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error('使い方: node scripts/benchmark/gsc-oauth-setup.mjs <OAuth クライアントの JSON のパス>');
  process.exit(1);
}
const json = JSON.parse(fs.readFileSync(file, 'utf8'));
const client = json.installed ?? json.web ?? json;
if (!client.client_id || !client.client_secret) {
  console.error('JSON に client_id / client_secret が見つかりません。「デスクトップ アプリ」のクライアントの JSON を指定してください。');
  process.exit(1);
}

const authUrl =
  'https://accounts.google.com/o/oauth2/v2/auth?' +
  new URLSearchParams({
    client_id: client.client_id,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
  });

console.log('\n1) 次の URL をブラウザで開いて、Search Console のオーナーのアカウントで許可してください:\n');
console.log(authUrl);
console.log('\n2) 最後に「localhost」のページ（エラー表示で OK）が開いたら、アドレス欄の URL を丸ごとコピーして、ここに貼ってください。\n');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const pasted = await new Promise((resolve) => rl.question('URL: ', resolve));
rl.close();

let code;
try {
  code = new URL(pasted.trim()).searchParams.get('code');
} catch {
  code = pasted.trim();
}
if (!code) {
  console.error('URL に code が見つかりません。もう一度やり直してください。');
  process.exit(1);
}

const res = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: client.client_id,
    client_secret: client.client_secret,
    redirect_uri: REDIRECT_URI,
  }),
});
const data = await res.json();
if (!res.ok || !data.refresh_token) {
  console.error('トークンの取得に失敗しました:', data.error, data.error_description ?? '');
  process.exit(1);
}

// 動作確認: 見えるプロパティの一覧（秘密の値ではない）
const sites = await fetch('https://www.googleapis.com/webmasters/v3/sites', {
  headers: { Authorization: `Bearer ${data.access_token}` },
}).then((r) => r.json());
console.log('\n✅ 許可できました。見えている Search Console のプロパティ:');
for (const s of sites.siteEntry ?? []) console.log(`   - ${s.siteUrl}（${s.permissionLevel}）`);

console.log('\n3) 次の 1 行を、GitHub Secret「GSC_OAUTH_JSON」の値として貼ってください（チャットには貼らないこと）:\n');
console.log(
  JSON.stringify({ client_id: client.client_id, client_secret: client.client_secret, refresh_token: data.refresh_token }),
);
console.log('\n貼り終えたら、このターミナルの表示を消して（clear）、ダウンロードした JSON ファイルも削除してください。\n');
