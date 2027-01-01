# Vちゃんねる フロントエンド仕様書（Next.js 移行・AI駆動開発用）

Flutter アプリ（`lib/`, v2.22.2）の現行実装を元にまとめた仕様。Next.js 版の要件定義と、Claude Code / GitHub Copilot へのコンテキスト共有を目的とする。
既存の [SPEC.md](../SPEC.md) は概要版で、コードと差異がある（末尾「SPEC.md との差異」参照）。**本書はコードを正とする。**

---

## 1. 概要

| 項目 | 内容 |
|---|---|
| サービス | VTuber ファン向け：配信スケジュール／ニュース／VTuber 情報／ランキング／掲示板 |
| 現行 | Flutter（iOS / Android / Web）。Web は `build/web` を Firebase Hosting で配信 |
| バックエンド | Firebase プロジェクト `vtuber-335811`（Cloud Functions 1st Gen / GCS / Firestore / RTDB / Remote Config / FCM） |
| 言語・TZ | 日本語のみ。日付判定は端末ローカル時刻（実質 JST） |

### サイトアイコン
- ブラウザのタブと iPhone のホーム画面アイコンには `public/logo.png` を使用する。

### 本番ドメイン（2026-11-13 変更）
- 正式な URL は **`https://www.vchannel.net`**（www あり）。Vercel Pro プランで運用する（Hobby は商用利用不可のため）。
- `vchannel.net`（www なし）と旧ホスト `vchannel-web.vercel.app` は、Vercel の Domains 設定で `www.vchannel.net` へ **308 恒久リダイレクト**する（コード側のリダイレクトは不要）。プレビューデプロイのホストは対象外。
- `SITE_URL`（`lib/site.ts`）の決め方: 環境変数 `SITE_URL` → 本番（`VERCEL_ENV=production`）なら `https://www.vchannel.net` → `VERCEL_PROJECT_PRODUCTION_URL` → `http://localhost:3000`。canonical・sitemap・OGP・JSON-LD はすべてこの値から作る。URL の直書きは禁止。

### Search Console 確認タグ
- 旧 URL プレフィックス プロパティ `https://vchannel-web.vercel.app` の所有権確認に、`app/layout.tsx` の `metadata.verification.google` を使用する。アドレス変更ツールで旧プロパティの確認が必要なため、移行後も残す。
- 新ドメインは Search Console の **ドメイン プロパティ** `vchannel.net`（DNS TXT で確認）で管理する。

### 移行方針（推奨）
- 読み取りデータは **公開 JSON（GCS）を fetch するだけ**。サーバー実装不要。Next.js では ISR/`revalidate`（60〜300 秒）または SWR で取得する。
- 認証なし。ユーザー状態（お気に入り・選択事務所）は **localStorage**。
- Web ではネイティブ専用機能（Push通知・AdMob・共有ネイティブ）は省く。

---

## 2. データソース（バックエンド契約）

### 2.1 GCS 公開 JSON（主要データ。GET のみ、認証なし）

ベース: `https://storage.googleapis.com/vtuber-335811.appspot.com/<file>`
Cloud Functions が定期更新する。アプリは 1 時間 TTL でキャッシュ。

| ファイル | 内容 | 使用画面 |
|---|---|---|
| `officedataList.json` | `{ "<事務所名>": [VTuber, ...] }` | VTuber / 絞り込み |
| `livevideoList.json` | `[Video, ...]`（配信中の動画） | 配信タブ全般 |
| `allvideos.json` | `[Video, ...]` | お気に入り、VTuber 詳細の動画一覧 |
| `news.json` | `[News, ...]`（`origin: "serpapi" \| "hololive" \| "gnews"` を含む） | ニュース |
| `news/archive/YYYY-MM.json` | `[News, ...]`（月ごとの蓄積。削除しない。NEWS-5） | VTuber 詳細の関連ニュース |
| `newsSourceScores.json` | `{ "<ホスト名>": { adCount, sampled, checkedAt } }`（媒体ごとの広告量。NEWS-7。無いときは空データ扱い） | ニュースの並び順（表示はしない） |
| `eventList.json` | `[ { "<M/D>": [Event, ...] }, ... ]` | イベントカレンダー |
| `rankingYoutubeRegiData.json` | 登録者数ランキング元データ（`youtubeSubscriberCount`）。旧形式 `{jsonData: ...}` 両対応 | ランキング |
| `rankingTwitterData.json` | `twitterFollowerCount`。同上 | ランキング（現状 UI 未使用の可能性。要確認） |
| `weeklyLiveViewRanking.json` | `[ {..., concurrent_viewers} ]` | ランキング |
| `rankingVideoCountData.json` | `[ {..., videoCount} ]` | ランキング |
| `vtuberIndex.json` | `{ "<事務所名>": [VTuber, ...] }`。`officedataList.json` から `videos`・`youtubeSubscriberCountTransition`・`twitterSubscriberCountTransition` と Web で使わない `youtubeChId`・`createdAt`・`updateTime`・`twicasID`・`twitterID`・`twitterName` を除き、`latestTransitionDate`（登録者推移の最終日 `YYYY-MM-DD`、無ければ `""`）を足したもの。`channeID` は必ず入る。並び順は元と同じ（約 0.7MB） | VTuber 一覧・絞り込み・事務所一覧・順位・サイトマップ（P0-COST） |
| `vtuberDetail/{NN}.json` | `{ "<channelId>": { videos: { <videoID>: Video }, youtubeSubscriberCountTransition: { "YYYY-MM-DD": 数 }（直近 30 日） } }`。`NN` = シャード番号（下記） | VTuber 詳細（P0-COST） |
| `videoShards/{NN}.json` | `{ "<videoID>": Video }`。`allvideos.json` を videoID で 64 分割 | お気に入り（P0-COST） |
| `weeklyLiveViewTop.json` | `weeklyLiveViewRanking.json` と同じ形で、同時視聴者数の多い順に上位 500 件だけ（約 0.3MB。5 分ごと更新） | ランキングの同時視聴者数・月間レポート・特集（P0-COST） |
| `streamVideos.json` | `[Video, ...]`。前日 0 時（JST）〜9 日後の動画すべて＋それより前の新しい順 100 件。項目は `videoID`・`title`・`channelId`・`channelTitle`・`thumbnail`・`comparisonDay` のみ（約 0.5MB） | トップの配信一覧（P0-COST） |

**シャード番号（`NN`）**: ID（channelId または videoID）の UTF-16 コード単位（`charCodeAt`）の合計を 64 で割った余りを 2 桁ゼロ埋め（`"00"`〜`"63"`）。バックエンド `backend-repo/functions/splitData.js` の `shardOf()` と同じ計算にすること。

> **⚠ `officedataList.json`（約 20MB）と `allvideos.json`（約 18MB）を Web から読まない（2026-11-22 P0-COST）。** Next.js の fetch キャッシュは 2MB 超を保持できないため、サーバーインスタンスごと・再検証ごとに丸ごとダウンロードされ、GCS の外部転送料が月約 2,800 円（165GB）かかっていた。上の 4 ファイルで代替する（どれも 1.5MB 未満なので `next: { revalidate }` の共有キャッシュが効く。上限の考え方は 6 章）。2 ファイルは旧アプリ互換のためバックエンドは書き続ける。
> 公開 JSON はすべて gzip で保存されている（`Content-Encoding: gzip`）。サーバー側の `fetch` は自動で解凍するので、Web 側の対応は不要。

> 旧 Cloud Functions（`getOfficeListData` など `https://us-central1-vtuber-335811.cloudfunctions.net/<name>`）は現行アプリでは未使用。新規実装では使わない。

### 2.2 Firestore（掲示板のみ）
- `threads` コレクション：`office`（事務所名。RTDB `officeMapping` で表示名に変換）, `lastUpdated`, `postCount`
- `posts` コレクション：`threadId`, `content`, `author`, `postNo`, `parentNo`, `createdAt`（serverTimestamp）, （Bot 投稿の判別フィールドあり）
- クエリ（Flutter アプリ）: `posts where threadId == X order by createdAt asc`（realtime snapshots）
- クエリ（Web、CHAT-1R）: `posts where threadId == X [and postNo < before | postNo > after] order by postNo desc limit N`（既定 50・最大 100）。複合インデックス `threadId` 昇順 + `postNo` 降順（`CICAgJim14AK`）を使う。`GET /api/chat/posts?threadId=&before=&after=&limit=` は `{ posts（昇順）, hasMore }` を返す。Web の画面は、初回 50 件・`さらに古い投稿を読み込む` で `before`・15 秒ごとに `after` で新着だけを取得し、タブが非表示の間はポーリングしない。
- 書き込み: `posts` に追加し、`threads/{id}` の `lastUpdated` / `postCount(+1)` を同じ commit で更新。`>>N` アンカーの最小値を `parentNo` に格納。
  - Web の `postNo` は**スレッド内の最大 postNo + 1**（`nextPostNo`）。thread 側の書き込みに `currentDocument.updateTime` を付けた楽観ロックで、競合（`FAILED_PRECONDITION`）なら最大 3 回やり直し、だめなら 409 `混み合っています。もう一度お試しください`（CHAT-2R）。
- **本番ルール（2026-11-08 Console で確認、2026-11-23 に `topics` を追加して Console から公開）**: `threads` / `topics` / `posts` は read 公開。
  - `threads`: update は `lastUpdated == request.time` かつ `postCount` +1 のみ許可。create / delete は不可。
  - `posts`: create のみ許可。主な条件は以下のとおり。update / delete は不可。
    - フィールドは `threadId`, `content`, `author`, `postNo`, `parentNo`, `createdAt`, `isBot` に限定する。
    - `content` は 1〜500 字、`author` は 20 字以内。
    - `createdAt == request.time`。
    - `isBot` は false または省略。
    - `threadId` は `threads/{threadId}` が存在する、**または** 書き込み後に `topics/{threadId}` が存在する（`existsAfter`）。話題スレの最初の投稿は、topic の作成と**同じ commit** で書かないと拒否される。
  - `topics`: create は ID `^v_[A-Za-z0-9_-]{11}$`・フィールドは `kind`/`videoId`/`postCount`/`lastUpdated`/`createdAt` のみ・`kind == 'video'`・ID == `v_` + `videoId`・`postCount == 1`・時刻 == `request.time`。update は `lastUpdated == request.time` と `postCount` +1 のみ。delete 不可。
  - その他のコレクションは全拒否。
- ⚠ リポジトリ内 `backend-repo/firestore.rules` は 2022 年の期限切れルールのままで、本番と一致していない。**`firebase deploy --only firestore` を実行すると本番ルールが上書きされるため禁止**。本番ルールは Console 側が正。
- ⚠ 既知の不整合: Flutter アプリは投稿後に thread の `lastUpdated` だけを更新しようとし、ルールで拒否されている（エラーは握りつぶし）。このため Flutter からの投稿分は `postCount` と `lastUpdated` に反映されず、**`postCount` は実際のレス数より小さい**。採番には `postCount` を使わないこと。
- `postNo` はルール上 `>= 1` のみの検証で、一意性は保証されない。Web 同士の重複は CHAT-2R の楽観ロックで防ぐが、Flutter アプリの投稿は thread を更新しないため、Web とアプリの同時投稿の重複は残る（許容）。
- **`topics` コレクション（話題スレ・2026-11-23 追加。ルールは 2026-11-23 に Console で公開済み）**:
  - 配信ごとのスレッド。文書 ID は `v_{動画ID}`。フィールドは `kind`（`"video"`）, `videoId`, `postCount`, `lastUpdated`, `createdAt` のみ。**タイトルやサムネは保存しない**（ルールで中身を検証できないため。表示は Web の配信データから引く）。
  - 投稿は既存の `posts` に `threadId = "v_{動画ID}"` で入れる（フィールドは事務所スレッドと同じ）。
  - 最初の投稿で topic を作成（`postCount: 1`、`currentDocument.exists: false`）、2 件目以降は `postCount` +1・`lastUpdated` 更新。どちらも post と同じ 1 回の commit。
  - ルール: read 公開。create は ID 形式・フィールド限定・`postCount == 1`・時刻 == `request.time`。update は `postCount` +1 と `lastUpdated` のみ。delete 不可。
  - Web の API は、`getTopicVideo(videoId)` で配信データに動画があるときだけ書き込む（存在しない動画のスレを立てない）。
  - 一覧は `topics` を `lastUpdated` 降順で 30 件読み、48 時間以内かつ動画が見つかるものだけ出す（インデックス追加不要）。
  - Flutter アプリと NewsBot は `threads` しか読まないため、`topics` の影響を受けない。

### 2.3 Realtime Database
- 読み取りは `officeMapping` のみ（Firestore の事務所名 → 表示名の変換表、約 600B）。`office` ノードは管理画面が REST で読む。
- **RTDB ルールは `.read:false` を既定とし `officeMapping` / `office` のみ公開**（2026-11 に料金急増対策で変更済み）。Web から `/` などを読まないこと。
- `livevideoList.json` は `scheduledLiveDataUpdate`（5 分ごと）で更新する。基本は Holodex の `status=live` を使い、取りこぼし対策として `streamVideos.json` の近傍時刻（6 時間前〜5 分後）から Holodex 未掲載の動画 ID を YouTube Data API `videos.list(part=snippet,liveStreamingDetails)` で 50 件ずつ再確認して補完する。`liveBroadcastContent === "none"` は関数メモリで一時的に除外し、`upcoming` は次回も再確認する。補完失敗時も Holodex 分は必ず書き込む。

### 2.3.1 VTuber 自動発見・自動登録（バックエンド、2026-11-11 追加）
- 実装: `backend-repo/functions/vtuberDiscovery.js`。`index.js` の `scheduledVtuberDiscovery`（毎日 0:30 JST）が実行し、`previewVtuberDiscovery`（HTTP GET）は書き込みなしの試走結果を返す。
- 流れ: Holodex（`type=vtuber`、登録者数の多い順）→ 未登録チャンネルを YouTube API で再確認 → Wikidata で照合 → 判定 → RTDB `vtuber` / `officeMapping` / `office` に 1 回のマルチパス更新で書き込む。登録後の登録者数・ランキング・`officedataList.json` は既存の 24 時間／30 分ジョブがそのまま拾う。
- 登録条件: 登録者数が `minSubscribers` 以上（YouTube API の値。既定 5 万、2026-11-25 から RTDB 設定で 3 万）、Holodex で `inactive` でない、チャンネル ID・Twitter ID が既存と重複しない、本人確認シグナル（Wikidata の P2397 一致／既知の事務所所属／チャンネル名・概要・キーワードに VTuber 関連語）が 1 つ以上。個人勢と新規事務所は日本語圏のみ（名前にかな・カナ、または概要にかな・カナ 30 字以上）。
- 事務所チャンネル: 事務所に所属していて、名前に「公式」「official」がある、または名前がほぼ事務所名だけ（例: `hololive ホロライブ - VTuber Group`、`KAMITSUBAKI STUDIO`）のチャンネルは `officeFlg: true` で登録する（一覧で先頭に出る）。新規事務所を作る際の人数には数えない。
- 所属の判定: Holodex の org と `group`（例: hololive の `English -Promise-`）を、登録済み VTuber の実際の `office` と照らして学習した対応を優先する（`group` 単位 → 地域 EN/ID/KR → 自動作成時の学習 → org 全体 → 静的マップ）。個人勢（Independents / Twitch Independents）は常に `personal`。実在の事務所を `personal` として学習しない。
- 保留（`vtuberDiscovery/pending`、登録しない）: 本人確認シグナルなし／Twitter 重複・Holodex `extra_ids` が登録済み（サブチャンネル）／名前に「切り抜き」「まとめ」「翻訳」／個人勢なのに「公式」を名乗る／メンバー 1 人だけの未知の事務所。
- 事務所の自動追加: 未知の Holodex org は、条件を満たすメンバーが 2 人以上いれば `officeMapping` と `office` に追加する（表示名は Holodex の英語名。`vtuberDiscovery/offices/{key}.needsNameReview` が true のものは日本語名に手で直す）。30 分ジョブにより、新しい事務所の掲示板スレッドが自動で作られる点に注意。
- 上限: 1 回あたり登録 30 人（2026-11-14 から RTDB 設定で 200 人）・新規事務所 3 件。超過分は翌日以降に繰り越す。
- 自動登録された VTuber の行には `registeredBy: "auto-discovery"` と `discovery`（Holodex org、登録時の登録者数、Wikidata ID、判定シグナル）が付く。`debut` / `birthday` は空で登録し、下記 2.3.2 の補完ジョブが埋める（チャンネル開設日はデビュー日と一致しないため使わない）。
- 設定・停止（2.3.1）: `vtuberDiscovery/config`（`enabled` / `minSubscribers` / `maxRegisterPerRun` / `maxNewOfficesPerRun` / `minMembersForNewOffice`）で上書きできる。`enabled: false` で停止する。実行記録は `vtuberDiscovery/runs`（直近 30 件）に残る。`vtuberDiscovery/*` は公開読み取り不可。
- 除外リスト（2026-11-12 追加、5.12）: `vtuberDiscovery/excluded/{channelId}` にあるチャンネルは、登録済みと同じ扱いで候補から外す（`registeredIds` に加える。`extra_ids` の照合には使わない）。管理画面で削除した VTuber が翌日に再登録されるのを防ぐ。YouTube API で確認する前の「未登録の絞り込み」の段階で外し、件数を実行記録の `excluded` に残す。

### 2.3.2 誕生日・デビュー日（周年）の自動補完（バックエンド、2026-11-11 追加）
- 実装: `backend-repo/functions/vtuberProfiles.js`。`scheduledFillVtuberProfiles`（0:45 / 6:45 / 12:45 / 18:45 JST、1 回約 7 分）が実行し、`previewVtuberProfiles?limit=20`（HTTP GET）は書き込みなしの試走結果を返す。
- 対象: 事務所チャンネル以外で `birthday` か `debut` が空のもの（新しく登録された順）。**既存の値は上書きしない**。調べたものは `vtuberProfiles/checked/{channelId}` に記録し、30 日間は再検索しない。
- 取得元: 誕生日は Wikidata（チャンネル ID 一致・P569 の日単位の値）→ Virtual YouTuber Wiki。デビュー日は Virtual YouTuber Wiki の `debut_date` の最初の日付のみ（Wikidata の P2031 は告知日などが入りずれるため使わない）。Wiki の記事は、channel 欄の `@handle` / チャンネル ID が YouTube と一致した場合だけ採用する。
- 形式: `birthday` は `MM-DD`、`debut` は `YYYY/MM/DD`（既存データの多数派・`eventList` の周年計算と同じ）。出典を `profileSource.birthday` / `profileSource.debut`（`wikidata:Q…` / `fandom:記事名`）に残す。
- 誕生日は `birthdayJobs.js`（2026-11-04 導入）の `scheduledFillVtuberBirthdays`（1:00 JST、Wikipedia/Wikidata 照合・信頼度 high/medium のみ反映、照合結果は `birthdayLookup/{key}`）も補完する。GPT による補完は「記入例の 06-21 をそのまま返す」不具合があったため廃止済み（375 件を `birthdayBackup/` に退避してクリア）。
- `vtuber/{key}` への書き込みは `onVtuberWriteForEventList` が誕生日を `MM-DD` に正規化して `meta/eventListDirty` を立て、`scheduledRebuildEventList`（10 分ごと）が `eventList.json` を作り直す。両関数・`rebuildEventList` は削除しないこと。
- 検証（2026-11-11、既存値ありの 40 人で値を消して再取得）: 誕生日 39/39 一致、デビュー日 27/39 完全一致・3/39 は 3 日以内。未入力 40 人では 24 人が埋まった。

### 2.4 Remote Config
| キー | 用途 |
|---|---|
| `noticeJson` | お知らせ（タイトル/本文のリスト）。前回値と比較して "New" バッジ |
| `YoutubeNativeADInterval` | ネイティブ広告の挿入間隔（件数） |
| `InterstitialADInterval`（`IntersticialADInterval` も読む） | インタースティシャル広告の間隔 |

fetch timeout 1 分 / 最小 fetch 間隔 5 分。Next.js では `noticeJson` のみ必要（広告は Web 未使用）。

---

## 3. データモデル

### VTuber（`officedataList.json` の要素）
`channeID`（※綴りは原文のまま。YouTube チャンネル ID）, `name`, `office`, `officeKey`, `officeFlg`（true=事務所公式アカウント。一覧で先頭に表示）, `officeName`, `channelThumbnail`, `title`, `subscriberCount`/`youtubeSubscriberCount`, `viewCount`, `videoCount`, `youtubeSubscriberCountTransition`（`{ "YYYYMMDD": 登録者数 }`、折れ線グラフ用）, `twitterName`/`twitterID`, `twitterFollowerCount`, `twitterSubscriberCountTransition`, `birthday`, `debut`, `createdAt`, `updateTime`, `order`
※ 数値が文字列で入る場合がある（例 `"videoCount":"2135"`）。必ず `Number()` で変換。

### Video（`livevideoList.json` / `allvideos.json`）
`videoID`（旧表記 `videoId` が混在）, `title`, `channelId`, `channelTitle`, `channelThumbnail`, `thumbnail`, `office`, `officeKey`, `concurrent_viewers`（文字列）, `scheduledStartTime`, `actualStartTime`, `actualEndTime`（未終了は `""`）, `comparisonDay`（ISO8601 UTC。**画面の日付振り分けに使う基準時刻**）, `publishedAt`

### News
`channel`（媒体名。空/`YouTube` など。未設定時は「ブログ記事」表示）, `title`, `publishedAt`（`YYYY-MM-DD HH:mm:ss`）, `description`, `url`, `urlToImage`, `sourceName`, `sourceUrl`, `creator`, `videoUrl`（任意。解説動画の YouTube URL）, `origin`（任意。取得元 `serpapi` / `hololive` / `gnews`。NEWS-4 以降）

### Event
`eventType`（`createAt` = 周年 / `birthday` = 誕生日）, `channelId`, `channelThumbnail`, `name`, `office`, `createdAt`（`YYYY/MM/DD`。周年計算に使用）

### Push ペイロード（FCM、ネイティブのみ）
`notificationId`, `videoID`, `title`, `thumbnail`, `comparisonDay`, `channelTitle`

---

## 4. ローカル状態（Web は localStorage で再現）

| キー（Flutter の SharedPreferences） | 型 | 意味 |
|---|---|---|
| `favoriteOffices` | string[] | 選択中の事務所（絞り込み対象） |
| `selectedChannelIds` | string[] | Web の絞り込み対象チャンネル。**空の場合は絞り込みなし（すべて表示）**。UI では全選択状態として表示する。全チャンネルを選んだ状態は空に正規化して保存し、全 ID は保存しない（自動登録で増えた VTuber が漏れないようにするため）。旧 UI の `全選択` で全 ID が残っている場合は、初回に 1 回だけ「現在の全 ID の 95% 以上を含むなら空に戻す」移行を行う（FILTER-9） |
| `selectionMigratedV1` | `"1"` | FILTER-9 の移行を実行済みかどうか（1 回だけ実行するため） |
| `favorites` | string[] | お気に入り動画の videoID |
| `cached*` / `lastUpdate_*` | JSON 文字列 / ISO 日時 | データキャッシュ（TTL 1 時間）。Next.js では不要（fetch キャッシュに任せる） |
| `interAdCount` | int | 広告カウンタ（Web 不要） |

グローバル状態（Provider）：`SelectedCategorie`（選択事務所・VTuber/チャンネル ID、事務所順）, `FavoriteVideoData`, `YoutubePlayerState`（再生中動画 ID）, `PushRegisterState`, `ChangeTopTitle`。

---

## 5. 画面仕様

### 5.0 アプリシェル
- 下部ナビ（現行 4 項目）：**配信 / ニュース / VTuber / チャット**。ランキングはシェル下部に無く、ランキング画面内に独自のタブバーがある（現行のねじれ。Next.js 版は 5 タブにそろえてよい）。
- 右上メニューから **フィルター（サイドメニュー）** を開く。ヘッダーに「設定（Option）」「お気に入り」「イベントカレンダー」への導線。
- 初回アクセス時は事務所選択を表示せず、絞り込みなしで表示する。
- フィルターの「すべて表示」は保存値が空の状態を示し、全事務所・全 VTuber にチェックを表示する。ここから事務所または VTuber を選ぶとその対象だけに絞り込み、全チャンネルを選択した場合は空に正規化して保存する。
- 下部ナビ・ヘッダーのリンクは `useLinkStatus()` による押下中表示を出す。リンク内容（アイコン／ラベル）の opacity を 100ms 遅らせて下げ、短い遷移でのちらつきを避ける。下部ナビ・上部ナビは遷移開始時点で選択中の色に切り替え、遷移完了後は現在のパスに合わせる。
- 絞り込み中（選択が空でない）はヘッダーのフィルターボタンの左にチップを出す（`N = 選択チャンネル数`）。表示文言は `sm` 以上で `絞り込み中 N人`、小画面では `N人` に短縮する。チップのタップでフィルターを開き、`X` で `resetSelection()` して全件表示に戻す。選択が空なら出さない。
- 共通フッター（指標の説明・注意書き・フッターリンク）は表示しない。
- 動画をタップすると画面下部の **YouTube プレーヤー** が出る（グローバル状態で動画 ID 管理）。YouTube 埋め込み不可時は WebView（Web では新規タブ）に遷移。
- 通知タップ/受信で動画ダイアログ（ネイティブのみ）。
- **お気に入り件数バッジ（AI-20261119-21）**: ヘッダーのお気に入りリンク（`/favorites`）のアイコン右上に、件数バッジ（`FavoriteCountBadge`、Client Component）を重ねる。マウント後に表示し、0 件は非表示、100 件以上は `99+` と表記する。
  - 件数は `hooks/useFavorites.ts` の `useFavoriteCount()`（読み取り専用。マウント前は `null`）から取得し、新しい保存キーは作らない。同じタブ内の追加・削除は独自イベント、別タブの変更は `storage` イベントで反映する。
  - リンクは `relative`。バッジは `absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] font-semibold leading-4 text-white tabular-nums` で `aria-hidden="true"`。リンクの `aria-label` は `お気に入り（N件）`（0 件は `お気に入り`）。
  - 件数が増えた瞬間だけ、`transition-transform`（200ms）と `scale-125` で軽く拡大して戻す。`motion-reduce:transition-none` で止められる。

### 5.1 サイドメニュー「フィルター」
- 検索: `VTuber名で検索...`（名前の部分一致、結果なし: `該当するVTuberが見つかりません`）。
- 事務所リストの先頭に `すべて表示` 行を置く（検索中は出さない）。選択が空のときは `すべて表示`・全事務所の丸・全 VTuber チップをチェック済みの見た目にし、補足 `事務所やVTuberをタップすると、そこだけに絞り込みます` を出す。選択があるときに `すべて表示` をタップすると選択を空に戻す。
- 「すべて表示」の状態で事務所の丸をタップすると、その事務所のメンバーだけの選択になる。VTuber チップをタップすると、その 1 人だけの選択になる。選択があるときは従来どおりトグルし、最後の 1 人を外すと「すべて表示」に戻る。
- `すべて表示` 行は検索中は隠す。選択操作で全チャンネル ID が選択状態になった場合は空に正規化して保存し、全 ID を localStorage に保存しない。
- 事務所リスト：行タップで展開/折りたたみ、左の丸で事務所内全員をトグル。状態は 全選択=青塗り＋チェック / 一部=薄い青 / なし=グレー。
- 事務所行は「選択丸 → 事務所アイコン → 事務所名 → ▲/▼」の順。事務所アイコンは公式アカウント（`officeFlg: true`）のチャンネルサムネイル（`OfficeSummary.thumbnail`、`shortenYtThumb()` で短縮し `ytThumbUrl(..., 48)` で表示）。公式アカウントが無い事務所は `Building2`、`個人` は `User` アイコン。サムネイルは `SafeImage` で表示し、事務所の選択状態では色を変えない。事務所名は `truncate`、開閉表示は `shrink-0` とする。
- VTuber個別の選択 UI は丸みの強いチップ（左にチャンネルのサムネイル、右端にチェック）で表示し、選択時はグラデーション背景で強調する。名前が長いときは `…` で省略し、チェックの丸は縮めない（`shrink-0`）。
  - サムネイルは全ページの HTML に埋め込まない。フィルターを開いたときに `/api/office-thumbnails`（`{ channelId: 短縮URL }`、1 時間キャッシュ）を 1 回だけ取得し、`=s48` の小さい画像を `SafeImage` で遅延読み込みする。取得前・失敗時は名前の頭文字の丸を出す。
- 事務所・チャンネルはサイドメニュー内で直接選択し、設定から絞り込みを解除できる。
- 事務所・VTuber の一覧（`OfficeSummary[]`）は、全ページの HTML に入れない。
  - ルートレイアウトでは取得しない。
  - サイドメニューを開いたときに `/api/offices`（1 時間キャッシュ）から 1 回だけ取得する。
  - 取得中は「読み込み中…」、失敗したときは「再読み込み」ボタンを出す。
  - 旧選択の移行は、`selectedChannelIds` が保存されている人に限って一覧を取得して行う（CRAWL-2）。
- **選択中チャンネル ID が 配信・VTuber・ランキングの全データを絞り込む。** 掲示板は絞り込まない（5.6）。

### 5.2 配信タブ（5 サブタブ）
横スクロールタブ。**初期表示は「配信中」**（index 1）。Web ではスワイプ無効（タップのみ）。

| タブ | 抽出条件（`comparisonDay` をローカル時刻に変換） | 表示 | 空表示 |
|---|---|---|---|
| 過去アーカイブ | `allvideos.json` の `comparisonDay` が今日より前 | 新しい順の一覧（30 日制限はコード上なし） | `配信済みの動画はありません` |
| 配信中 | `livevideoList.json` の全動画（選択チャンネルで絞り込み、開始・終了時刻では絞り込まない） | JSON の順序で一覧表示、同時視聴者数 `concurrent_viewers` 付き | `配信中の動画はありません` |
| 今日の配信 | `allvideos.json` の `comparisonDay` が今日 | **0〜23 時の時間帯別グルーピング** | `配信予定の動画はありません` |
| 明日の配信 | `allvideos.json` の `comparisonDay` が明日 | 同上（時間帯別） | 同上 |
| 明日以降の配信 | `allvideos.json` の `comparisonDay` が 2 日後以降 | 日付順 | 同上／エラー `動画の読み込みに失敗しました。` |

- ローディング: `配信予定を読み込み中…`
- 共通：選択チャンネルで絞り込み。カード＝サムネイル・タイトル・チャンネル名・日時。タップで再生。お気に入りボタン。
- 取得処理は `/api/streams` を `cache: "no-store"` で読み込む `load()` に共通化し、再取得中も表示中の一覧は維持する。初回取得だけ失敗時は `動画の読み込みに失敗しました。` を表示し、再取得失敗時はタブ列右の時刻表示を一時的に `更新に失敗しました` に切り替える。
- サブタブ列の右端に更新ボタン（`RotateCw` + 最終取得時刻 `HH:mm 更新`）を置く。取得中はアイコンを回転し、ボタンを無効化する。狭い幅では時刻表示を省略し、ボタン自体はタブ横スクロール領域の外に固定する。
- タッチ端末ではトップページ最上部（`window.scrollY === 0`）からの引っ張って更新に対応する。インジケーターは引っ張り量の半分だけ移動し最大 80px、64px 以上で指を離した場合に `load()` を実行する。横スクロール・上方向スクロール・ピンチは妨げない。トップページ表示中は `overscrollBehaviorY = "contain"` で Android のページ再読み込みと二重発火を防ぐ。プレーヤー表示中は無効。
- 自動更新は `visibilitychange` で復帰時に最終取得から 60 秒以上経過していれば再取得し、表示中は 3 分ごとに再取得する（非表示中は実行しない）。`pageshow` で `event.persisted === true`（bfcache 復帰）時にも再取得する。
- トップページではサーバー側で `allvideos.json` を当日〜7日後と過去60件に絞り、カード表示に必要な項目だけをクライアントへ渡す。
- 予定動画（今日以降）には **通知スイッチ**（ネイティブのみ。Web では非表示でよい）。
- グリッド：幅 >1000px で 3 列、>600px で 2 列、それ以下 1 列。
- ネイティブ広告をリスト内に挿入（Web は AdSense 等で別途検討）。
- **チャンネル名の内部リンク（AI-20261114）**: `VideoCard` は `channelId` がある場合だけ、チャンネル名を `next/link` の `<Link href={`/vtuber/${channelId}`}>` にする（サムネイル・名前・チャンネル名から `/vtuber/{channelId}` へリンクする）。`channelId` が空ならテキスト表示のまま。
  - リンクを入れ子にしないため、動画リンク（`<a>`）は `after:absolute after:inset-0` でカード全体に広げ、チャンネル名の `<Link>` を `relative z-10` で上に出す。リンクのクリックでは `e.stopPropagation()` を呼ぶ。カード本体のタップは従来どおりプレーヤーで再生する。
  - スタイル: ホバーで下線＋violet 系の文字色（ダーク対応）、名前は `truncate`（行の高さを変えない）。
- **サブタブの件数バッジと LIVE ドット（AI-20261115）**: `StreamTabs` は、「配信中」「今日の配信」「明日の配信」「明日以降の配信」のラベル右に、選択チャンネルで絞り込んだ後の件数バッジを出す。件数は、一覧の抽出に使う `groups[tab].length` から求める（二重のフィルタ処理はしない）。「過去アーカイブ」は、サーバーで最大 60 件に絞っていて件数が実態を表さないため、バッジを付けない。
  - 件数 0 のタブはバッジを出さず、非選択時のラベルを `text-zinc-400` 系にする（選択中は通常色）。100 件以上は `99+` と表示する。
  - 「配信中」タブは、件数が 1 以上のときにラベルの左へ赤いドット（`size-2 rounded-full bg-red-500 animate-pulse motion-reduce:animate-none`）を出す。
  - バッジの色は、非選択が `bg-zinc-100 text-zinc-600`（ダーク `dark:bg-zinc-800 dark:text-zinc-300`）、選択中が `bg-white/20 text-white`。`text-[10px] font-semibold tabular-nums` で、タブは `whitespace-nowrap shrink-0` にして、横スクロール列で高さが変わらず折り返さないようにする。
  - アクセシビリティ: 件数のあるタブの `aria-label` は `配信中 3件` の形にする。バッジとドットは `aria-hidden="true"`。
  - 新しい props やサーバーからのデータは追加しない。
- **配信中の並び替えチップ（AI-20261118）**: 「配信中」の一覧は、初期は JSON の順序。一覧の上の並び替えチップで `視聴者数順` / `開始が新しい順` に切り替えられる（保存しない）。
  - チップは `おすすめ`（= `default`、従来の順序）/ `視聴者数順` / `開始が新しい順` の 3 つ。先頭に `ArrowDownWideNarrow`（`size={12}`）付きの `並び替え` ラベルを置く。配信中が（選択チャンネル絞り込み後に）2 件未満のときはチップ列を出さない。「配信中」タブだけに出し、他のタブの並び順と表示は変えない。
  - 並び替えは `lib/stream.ts` の純粋関数 `sortLiveVideos(items, mode)`（元の配列は変更しない）。`viewers` は同時視聴者数の降順（数値化できない値・空は 0 で最後、同数は元の順序）、`newest` は `actualStartTime` の新しい順（日時が無い・不正は最後、同時刻は元の順序）。`StreamCardVideo` のフィールド名は `concurrentViewers` のため、`concurrent_viewers` が無ければそちらを読む。
  - 選択状態は `StreamTabsInner` の `useState`（保存しない）。タブを切り替えても、`load()`（更新ボタン・引っ張って更新・自動更新）が再実行されても変わらない。並び替えは選択チャンネルの絞り込み後の配列に `useMemo` で行い、再 fetch はしない。
  - 見た目は `rounded-full border px-3 py-1 text-xs whitespace-nowrap shrink-0`。非選択は `border-zinc-200 text-zinc-600`（ダーク `dark:border-zinc-700 dark:text-zinc-300`）、選択中は `bg-violet-600 text-white border-violet-600`。チップ列は `overflow-x-auto` でページ全体の横スクロールを出さず、`aria-pressed` のトグルボタンにする（`role="tablist"` にしない）。
- **今日の誕生日帯（AI-20261119-15）**: 配信セクション（`#streams`）の直前に、今日（JST）が誕生日の VTuber の帯を出す（最大 5 人＋`ほかN人`、`/events/MM-DD` への `すべて見る` リンク、0 人の日は枠ごと出さない）。
  - データは `lib/events-data.ts` の `getUpcomingBirthdays(days = 4)`（`"use cache"` + `cacheLife("hours")`）。JST の今日から 4 日分の誕生日だけを `{ slug, month, day, total, people[最大5人: channelId, name, thumb?] }` で返す。並びは `eventList.json` の順で、既存のイベント集計を再利用し、新しい GCS 取得は増やさない。取得に失敗したときは `[]` を返す。
  - `app/page.tsx` は `<Suspense>` で包み、ISR が日付をまたいでも動くよう 4 日分（誕生日のいる日だけ）を `TodayBirthdayStrip`（Client Component）へ渡す。
  - `TodayBirthdayStrip` はマウント後に `todayJstParts()` で今日の `slug` を判定する（マウント前は何も描画しない）。`min-h-14` の枠の中に `rounded-xl border border-amber-200 bg-amber-50 px-3 py-2`（ダーク: `dark:border-amber-900/50 dark:bg-amber-950/20`）の帯を出す。
  - 左に `Cake`（16px）と `今日は{total}人の誕生日`、中央に `SafeImage`（`ytThumbUrl(thumb, 48)`、`size-8 rounded-full`）のアイコンを `/vtuber/{channelId}` の `<Link>` で並べ、`thumb` が無いときは頭文字（`avatarInitial`）の丸を出す。右端に `すべて見る`（`ChevronRight` 付き）。
  - アイコン列は `overflow-x-auto`（スクロールバー非表示）で、375px 幅でも 1 行に収める。選択チャンネルの絞り込みの影響は受けない。
- **配信のキーワード検索（AI-20261120-02）**: サブタブ列の下、一覧の上に検索欄を 1 つ置く。5 つのサブタブで共通に使う。
  - 対象は `title` と `channelTitle`。`lib/stream.ts` の純粋関数 `filterStreamsByKeyword(items, keyword)` で絞り込む。`lib/search.ts` の `normalizeForSearch()` で正規化した語を、`title` と `channelTitle` を連結して正規化した文字列に部分一致で照合する。空白（全角含む）区切りの複数語は AND。キーワードが空（空白のみ含む）なら渡された配列をそのまま返す。元の配列は変更せず、順序も保つ。語の分割は `lib/search.ts` の `parseSearchTerms()`（空白で分けてから各語を正規化）。
  - 入力値は `useState` で持ち、保存しない。サブタブを切り替えても、`load()` の再実行（更新ボタン・引っ張って更新・自動更新）でも維持する。絞り込みは `useDeferredValue` で遅延させ、取得済みの配列に `useMemo` で適用する（再 fetch はしない）。順序は「選択チャンネルでの絞り込み → サブタブの抽出条件 → キーワード」。今日・明日の時間帯別グルーピングはキーワード適用後の動画で作る。配信中の並び替えもキーワードで絞った結果に適用する。
  - 検索欄は `type="search"`、左に `Search`（`size={16}`）、placeholder `タイトル・チャンネル名で探す`、`aria-label="配信をキーワードで探す"`、`h-10 text-base`（iOS Safari のズーム防止）。入力があるときだけ右端に `X` のクリアボタンを出し、`Esc` でも空にする。
  - 件数バッジはキーワードの影響を受けず、選択チャンネル絞り込み後の件数のまま。
  - 検索欄の下に、キーワードがあるとき `text-xs text-zinc-500` で `現在のタブ N件 / 他のタブ M件`（M は他のサブタブのヒット件数の合計）を出す。現在のタブが 0 件で他のタブにヒットがあれば `「{keyword}」に一致する配信はこのタブにありません（他のタブに M件）`、全タブ 0 件なら `「{keyword}」に一致する配信はありません` と `検索をクリア` ボタンを出す。キーワードなしの空表示は従来どおり。
  - 「過去アーカイブ」タブでは、検索欄の下に `text-xs text-zinc-400` で `過去アーカイブは直近の最大60件が対象です` を出す（サーバーで 60 件に絞っているため）。
  - 引っ張って更新（`PullToRefresh`）は、検索欄にフォーカスがある間は `disabled` にして発火させない。
- **`/api/streams?channelId=`（AI-20261120-15）**: 任意のクエリ `channelId` を受け付ける。VTuber 詳細ページの「配信中／次の配信予定」カードが使う。
  - 形式は `^[A-Za-z0-9_-]{1,64}$` のみ許可し、不正値（空文字を含む）は 400（`Cache-Control: no-store`）を返す。
  - 指定があるときは、`liveVideos` を `channelId` で絞る。`allVideos` は `comparisonDay` が今日以降（JST）のもので、同じ `channelId` のものだけに絞って返す。過去アーカイブは返さない。絞り込みには `lib/stream.ts` の純粋関数 `pickChannelStreams(live, upcoming, channelId)`（`channelId` 一致のみ・順序維持・元の配列は変更しない・空文字なら両方空）を使う。
  - 指定がないときの挙動とレスポンスの形は従来どおり。`Cache-Control: no-store` を維持する。
- **カレンダーに追加（AI-20261120-21）**: 予定の配信カード（未来の `scheduledStartTime` があり、終了前（`actualEndTime` が空）で、配信中でないもの）に `カレンダーに追加` を出す。`components/AddToCalendar.tsx`（Client Component）を `VideoCard` の動画リンクの外側（`感想を書く` / `この配信のスレ` と同じ位置・同じ区切り線 `border-t border-zinc-100 dark:border-zinc-800`）に置く。
  - 種類は 2 つ。`Google カレンダー`（`buildGoogleCalendarUrl` の URL を新しいタブで開く）と `.ics をダウンロード（iPhone・Outlook など）`（`buildIcsContent` の結果を Blob にしてダウンロード。ファイル名 `vtuber-stream-{videoId}.ics`）。どちらも `lib/calendar-link.ts` の純粋関数で、現在時刻は使わない（`.ics` の `DTSTAMP` は `opts.now` で渡す）。
  - 終了時刻は開始の 1 時間後で固定。`text` は `【{チャンネル名}】{タイトル}`、`details` は YouTube の URL と `Vちゃんねるから追加`。`.ics` のテキスト値は `\`・`;`・`,`・改行をエスケープし、75 オクテットを超える行は折り返す。
  - 表示の判定（現在より後か）はマウント後にクライアントで行う（マウント前は `null`。ISR の HTML とのハイドレーション不一致を避ける）。`<details>` の項目を押す・外側をタップする・`Esc` で閉じる。
  - `VideoCard` は、現在時刻を使わないデータ条件（`live` でない・`actualEndTime` が空・`scheduledStartTime` が有効）を満たすカードにだけ `min-h-9` の領域を確保し、レイアウトのずれを防ぐ。終了済みの過去アーカイブには確保しない。過去アーカイブ・お気に入り・VTuber 詳細の終了済み動画には出ない。
- **今日のデータまとめ（AI-RF-20261224-2）**: トップ `/` の「今日が誕生日のVTuber」帯の直下（配信セクション `#streams` の前）に、`components/HomeDataSummary.tsx`（Server Component）で h2 `今日のデータまとめ` のカードを 1 つ出す。既存セクションの順序・内容は変えない。
  - 3 行: `データ更新日: YYYY年M月D日`（`loadVTubers()` の `latestTransitionDate` の最新値）、`登録者数1位: 名前(◯◯万人)`（公式チャンネルを除く登録者数の最大）、`今週の登録者増加1位: 名前(+◯◯万人)`（`getGrowthData().week` の先頭）。数値は `formatCompact`、名前は `displayVtuberName` で短くして `/vtuber/{channelId}` へのリンクにする。
  - 取れない行は非表示にし、3 行とも取れないときはカード自体を出さない。取得失敗でもページはエラーにしない。キャッシュ済みデータから算出し、新しい外部 fetch は追加しない。

### 5.3 ニュース（2026-11-19 改訂: P1-NEWS）

> 方針: Google News 由来の記事は同じ話題が何件も並び、切り抜き動画や X のプロフィールも混ざる。人気や記事の質を示すデータも無い。そこで「同じ話題を 1 枚にまとめる → 報道した媒体の数・媒体の種類・サイト内のクリック数で並べる」ことで、注目の話題と一次情報（公式発表）を目立たせる。実データ（2026-11-19 の 93 件）で、ノイズ除去とまとめにより約 70 枚になり、誤ってまとめた例は無かった。

#### 5.3.1 データの加工（`lib/news.ts`、サーバー側。NEWS-1）
`news.json` をそのまま並べず、次の順に加工してから描画する。加工はサーバーで行い、クライアントには表示に必要な項目だけ渡す（`description`・`sourceUrl`・`creator` は渡さない）。
`News` 型は RSS 由来の識別用に `origin?: string` を許容する。

1. **ノイズ除去**: 記事 URL のホストが `youtu.be` / `youtube.com` / `t.co` / `x.com` / `twitter.com` / `howl.link`（サブドメイン含む）、または `channel` が `YouTube` / `Howl.Link` のものを除く。`publishedAt` が今から 14 日より古いもの、タイトルが空のもの、URL が `safeHttpUrl` を通らないものも除く。
2. **媒体の区分**（`lib/news-sources.ts` の手作業の表。ホスト名 → 媒体名の順で照合。表記ゆれは NFKC＋空白除去＋小文字で吸収）:

   | 区分 | 値 | 例 | 表示 |
   |---|---|---|---|
   | 公式・一次情報 | `official` | ホロライブ公式（`hololivepro.com`・`cover-corp.com`）、にじさんじ（`nijisanji.jp`・`anycolor.co.jp`）、PR TIMES（`prtimes.jp`）、媒体名が `株式会社` / `合同会社` / `公式` を含むもの、自治体 | `公式` バッジ |
   | 専門メディア | `media` | PANORA、KAI-YOU、インサイド、ファミ通、4Gamer.net、電撃オンライン、電撃ホビーウェブ、Game*Spark、PASH! PLUS、リアルサウンド、オリコンニュース、モデルプレス、MoguLive、コラボカフェ | なし |
   | 転載・まとめ | `aggregator` | Yahoo!ニュース、Infoseek、ｄメニューニュース、ニコニコニュース、livedoor、エキサイト、goo、auone、グノシー、SmartNews | なし |
   | その他 | `other` | 上記以外 | なし |
3. **同じ話題をまとめる**（クラスタ）: タイトルを正規化し（末尾の `| 媒体名` と `(媒体名)` を除く → 日付・時刻 `2026年` `11月20日` `(金)` `18時` `19:00` を除く → よく出る語 `にじさんじ` `ホロライブ` `hololive` `NIJISANJI` `VTuber` `グッズ` `登場` `発売` `販売開始` `販売` `開催` `決定` `から` `公式` `記念` `配信` `開始` を除く → 記号・空白を除く → 小文字化）、2 文字ずつの組（bigram）の集合を作る。重なり度 = 共通の組の数 ÷ 小さい方の組の数。新しい順に見て、既存のクラスタの**代表記事とだけ**比べ、0.5 以上なら同じクラスタに入れる（記事同士を連鎖的につなぐと、別のグッズ記事が 1 つにまとまってしまうため）。
4. **代表記事**: クラスタ内で `official` → `media` → `other` → `aggregator` の順に優先し、同じ区分なら `publishedAt` が古いもの（元記事）を代表にする。カードの公開日時はクラスタ内で最も新しい時刻を使う。
5. **カテゴリ**: 代表記事のタイトルに対し、上から順に最初に一致したもの 1 つ。
   `graduation` 卒業・休止（卒業｜引退｜契約解除｜活動終了｜活動休止｜休止）→ `debut` デビュー（デビュー｜初配信｜新人｜オーディション）→ `notice` お知らせ（お知らせ｜謝罪｜注意喚起｜漏えい｜漏洩｜不正アクセス｜声明｜法的措置）→ `event` ライブ・イベント（ライブ｜フェス｜イベント｜コンサート｜展示｜ポップアップ｜カフェ｜ビューイング｜開催）→ `goods` グッズ（グッズ｜フィギュア｜ぬいぐるみ｜プライズ｜ガシャポン｜予約｜発売｜受注｜スタンプ）→ `game` ゲーム（ゲーム｜Steam｜アプリ）→ `collab` コラボ・出演（コラボ｜タイアップ｜出演｜起用｜アンバサダー）→ `other` その他。
6. **VTuber との紐づけ**: `loadVTubers()` の名簿のチャンネル名から呼び名を取り出し（`【】《》[]（）()` の中身を除く → `Ch.` `Ch。` `Channel` `Official` `チャンネル` `ちゃんねる` `公式` `所属` を除く → 空白・`/` `|` `-` `_` `:` `、` `!` などで区切る → かな・漢字を含み 3 文字以上で、事務所名・`にじさんじ` `ホロライブ` `切り抜き` でないものを残す。`・` では区切らない）、クラスタ内のどれかのタイトルに含まれる VTuber を最大 3 人まで紐づける。公式アカウント（`officeFlg`）は対象外。2 人以上に同じ呼び名がある場合はその呼び名を使わない。英語名だけのチャンネル（例 `Suisei Channel`）は拾えないので、`lib/news-sources.ts` の `EXTRA_ALIASES`（`channelId` → 呼び名の配列）で補う。2026-11-19 の実データで 93 件中 24 件が紐づき、誤りは無かった。
7. **注目度スコア**（並び替えには使わない。「今日の注目」と NEWS-7 の調整だけに使う）:
   `score = (媒体数 − 1) × 3 + 区分点（official 2 / media 1 / それ以外 0）+ min(24 時間のクリック数, 50) ÷ 5 − 経過時間(h) ÷ 12 + 媒体補正`。媒体数はクラスタ内の異なる媒体名の数。クリック数は NEWS-6 まで 0。媒体補正は NEWS-7 の `newsSourceScores` を使い、代表記事のホストの `adCount` が 20 以上なら `-2`、5 以下なら `+1`、それ以外は `0`。

#### 5.3.2 画面（`/news`。NEWS-2）
- サーバー描画のページ本体（`app/news/page.tsx`）と、クライアント側の絞り込み一覧（`components/NewsList.tsx`）・カード表示（`components/NewsClusterCard.tsx`）に分離する。
- **見出しの下の説明文**（1〜2 行、`text-sm text-zinc-600`）: 「VTuber 関連のニュースを、同じ話題ごとにまとめて新しい順に並べています。事務所や企業の発表には「公式」と表示します。」＋ `最終更新 HH:mm`。
- **今日の注目**: 48 時間以内のクラスタのうち、媒体数 2 以上（NEWS-6 以降はクリック 3 以上でも可）を `score` の高い順に最大 3 件。大きめのカード（サムネ横幅いっぱい、`aspect-video`）で、`N媒体が報道` バッジ（lucide `Newspaper`）を付ける。該当が 0 件なら節ごと出さない。
- **Vちゃんねるで読まれている**（NEWS-6 で追加）: 24 時間のクリック数 3 以上のクラスタを多い順に最大 5 件、順位付きのコンパクトな行で表示。
- **カテゴリチップ**: `すべて`、（お気に入り VTuber ＝お気に入りにした動画のチャンネル〔FAV-2〕に紐づく記事があるときだけ）`♥ お気に入り`、件数 1 以上のカテゴリを `名前 件数` で。ラジオ的に 1 つ選択、初期 `すべて`、`aria-pressed` のトグルボタン、保存しない。見た目は AI-20261117 で決めたチップと同じ（`rounded-full border px-3 py-1 text-xs`、選択中 `bg-violet-600 text-white`）。横スクロールでページ全体の横スクロールを出さない。
- **一覧**: 日付ごとの小見出し（`今日` / `昨日` / `11月17日(火)`、JST）で区切り、各日の中は新しい順。絞り込みは並び順を変えずに `filter` する。0 件なら `該当するニュースがありません` と `すべて表示に戻す`。
- **クラスタカード**: 従来のカード（サムネ・媒体名・タイトル・日時）に次を足す。
  - 媒体名の横に区分バッジ（`official` のみ `公式`、emerald 系）とカテゴリ名（`text-zinc-500`）。
  - 紐づいた VTuber のアイコン（24px の丸、最大 3 人）と名前。アイコンは `/vtuber/[channelId]` へのリンク。お気に入り登録済みの VTuber がいれば小さな `♥`。
  - 媒体数 2 以上なら `ほか N 媒体` の `<details>`。開くと他の記事を `媒体名 — タイトル` の行で並べ、それぞれ外部リンク（`target="_blank" rel="noopener noreferrer"`）。
  - リンクを入れ子にしない。カード全体を `<a>` で包むのをやめ、サムネとタイトルを記事へのリンク、VTuber アイコンは別リンクにする。
  - **タップ範囲（2026-11-21 追加・NEWS-TAP）**: カードの上段（サムネ・媒体名・タイトル・日時）のどこを押しても代表記事が開くようにする。タイトルの `<a>` に `after:absolute after:inset-0 after:content-['']` を付け、`<article>` を `relative` にする（ガイドの TAP-1 と同じ方式）。サムネの `<a>` は `tabIndex={-1}` と `aria-hidden` にして、読み上げとフォーカスの重複をなくす。VTuber チップ・`ほか N 媒体`・`▶ 解説動画を見る` は `relative z-10` にして、広げたリンクより上に出す（それぞれ自分のリンク先・開閉が優先される）。
  - 押した瞬間の反応: `active:bg-zinc-50`（ダーク: `active:bg-zinc-800`）、`transition`、`touch-manipulation`、`hover:border-blue-400`。外部サイトを新しいタブで開くので、遷移待ちの表示は付けない。
  - 小さすぎるタップ対象を広げる: `ほか N 媒体` の `<summary>` は `py-2` で高さ 32px 以上、`ほか N 媒体` を開いたときの各記事の行は `block py-1.5`、VTuber チップは高さ 32px 以上（`py-1.5`）。
  - 相対時刻（`3時間前`）は使わず `M/D HH:mm` 表示（ハイドレーションのずれを避ける）。
- お気に入りの判定・`♥ お気に入り` チップはクライアントで行う（`useFavorites`）。お気に入り有無で並び順は変えない。
- ローディング・エラー表示（`ニュースデータの取得に失敗しました（空データ）` ＋ `再読み込み`）は従来どおり。
- `/news` の初期 HTML サイズの目安: 改修前の 1.5 倍以内。
- NEWS-TAP 実装済み: `<article>` は `relative rounded-xl border … transition touch-manipulation hover:border-blue-400 active:bg-zinc-50 dark:active:bg-zinc-800`。タイトルの `<a>` は `after:absolute after:inset-0 after:content-[''] after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-blue-500` で、フォーカス枠をカード全体に出す。タイトルの `<a>` 自体には `relative` を付けない（広げたリンクの基準を `<article>` にするため）。
- サムネの `<a>` は `NewsExternalLink` の `tabIndex={-1}` と `ariaHidden`（`aria-hidden="true"`）で、読み上げと Tab 移動から外す（`NewsExternalLink` に任意 props として追加）。
- VTuber チップ（`py-1.5`）・`ほか N 媒体` の `<details>`（`<summary>` は `py-2`、開いた中の記事リンクは `block py-1.5`）・`▶ 解説動画を見る` は `relative z-10`。`今日の注目`（`featured`）も同じ。

#### 5.3.2.1 関係ない記事の除外とサムネイル（2026-11-22 追加・NEWS-FIX-1・NEWS-THUMB）
- **調査結果（2026-11-22、`news.json` 150 件）**: サムネが出ない 60 件のうち 58 件は Google News RSS（`origin: "gnews"`）由来。Google News の RSS には画像が無い。さらに gnews の 58 件のうち VTuber 関係は 3〜4 件だけだった。NEWS-4 の検索語の `.LIVE` が「LIVE」全般に一致し、EXILE・ビルボードライブ・スポーツ中継などを拾っていた（PM の仕様ミス）。SerpApi 由来の画像は正常に読み込めている。
- **gnews の記事は VTuber に関係あるものだけ残す**（フロントの `clusterNews` とバックエンドの両方）。次のどれかを満たすものだけ残す。
  - タイトルが `VTuber|Vtuber|ブイチューバー|バーチャル|Vぷろ|ホロライブ|hololive|にじさんじ|NIJISANJI|ぶいすぽ|ネオポルテ|ななしいんく|774inc|どっとライブ|アップランド` のどれかを含む（英字は大文字小文字を区別しない）。
  - VTuber の呼び名（5.3.1 の 6）に一致する（フロントのみ）。
  - 媒体が VTuber 専門メディア（PANORA、MoguLive / Mogura VR）。
  - SerpApi・ホロライブ公式の記事にはこの条件をかけない（検索語が VTuber 向けのため）。
  - 実装は `lib/news-sources.ts` の `VTUBER_KEYWORDS`・`VTUBER_MEDIA` を使う（フロントはキーワード + 呼び名 + 専門メディア、バックエンドはキーワード + 専門メディア）。
- **サムネの補い方**: クラスタの `imageSrc` は、代表記事に画像があればそれ、無ければ `others` のうち画像がある最初の記事の画像にする（同じ話題の別媒体の画像を借りる）。それでも無いもの、または読み込みに失敗したものは、次の代替サムネを出す。
- **代替サムネ**（`components/NewsThumbFallback.tsx`）: 壊れた画像アイコン（`ImageOff`）はやめ、カテゴリごとの淡いグラデーションにアイコンと媒体名を載せたカードにする。

  | カテゴリ | 背景（ライト） | アイコン（lucide） | 色 |
  |---|---|---|---|
  | デビュー | `from-pink-100 to-rose-200` | `Sparkles` | rose |
  | 卒業・休止 | `from-indigo-100 to-violet-200` | `Flower2` | violet |
  | お知らせ | `from-amber-100 to-orange-200` | `Megaphone` | amber |
  | ライブ・イベント | `from-sky-100 to-blue-200` | `Mic` | sky |
  | グッズ | `from-emerald-100 to-teal-200` | `ShoppingBag` | emerald |
  | ゲーム | `from-violet-100 to-purple-200` | `Gamepad2` | purple |
  | コラボ・出演 | `from-fuchsia-100 to-pink-200` | `Handshake` | fuchsia |
  | その他 | `from-zinc-100 to-slate-200` | `Newspaper` | zinc |

  - `bg-gradient-to-br`。ダークモードは `from-<色>-500/20 to-<色>-500/30`、アイコンは `text-<色>-500`（ダーク `text-<色>-300`）。
  - 中央にアイコン（一覧 24px、今日の注目 40px）を白の半透明の丸（`bg-white/60 dark:bg-white/10 rounded-full p-2`）に入れ、その下に媒体名（一覧 `text-[10px]`、今日の注目 `text-sm`、`font-bold line-clamp-1`、アイコンと同じ色）。
  - 大きさと角丸は元のサムネと同じ（一覧 `h-20 w-32 rounded`、今日の注目 `aspect-video w-full rounded`）。`aria-hidden`。
  - Tailwind がクラス名を拾えるよう、色のクラスは文字列を組み立てず、カテゴリごとに完全なクラス名を書いた表（オブジェクト）で持つ。
  - 将来マスコットのイラストを用意したら、この部品の中身を差し替えるだけで済むようにする。

#### 5.3.3 VTuber 詳細の関連ニュース（NEWS-3）
- `/vtuber/[channelId]` の「よくある質問」の前に `<h2>関連ニュース</h2>` を置き、その VTuber に紐づいたクラスタを新しい順に最大 5 件、コンパクトな行（媒体名・タイトル・日付）で出す。0 件なら節ごと出さない。NEWS-5 以降は蓄積分（直近 60 日）も対象。
- 取得は `getCachedVTuberRelatedNews(channelId, 5)`（`lib/server-data.ts`）を使う。`news.json` に加えて `getNewsArchive(month)` で今月・前月の `news/archive/YYYY-MM.json` を読み、URL 重複を除いて `clusterNews(..., { maxAgeDays: 60 })` に渡す。ニュース取得に失敗したときは節を出さず、ページ全体はエラーにしない。

#### 5.3.4 クリック数の記録（NEWS-6）
- 記事リンクのクリック時に `navigator.sendBeacon("/api/news/click", JSON.stringify({ id }))`。`id` は記事 URL の FNV-1a 32bit を 36 進数にしたもの（`newsId(url)`）。同じ記事は 1 日 1 回だけ送る（`localStorage` の `newsClicked:YYYYMMDD`、読み書きは try/catch）。
- サーバーは Realtime Database の `newsClicks/{YYYYMMDD(JST)}/{id}` を原子的に +1 する。`id` は形式チェック（`^[0-9a-z]{1,8}$`）と、現在のニュース一覧に存在するかを確認し、それ以外は 204 を返して捨てる。
- 24 時間のクリック数は今日と昨日のノードを読み、10 分キャッシュする。自サイトの読者の偏り（にじさんじ・ホロライブのファンが多い）がそのまま出ることに注意。
- クリック集計のサーバー処理は `FIREBASE_SERVICE_ACCOUNT` と `FIREBASE_DATABASE_URL` が無い環境では無効化し、加算は行わず読み取りは空データ `{}` として扱う（画面表示は継続）。

#### 5.3.5 バックエンド（`scheduledNewsUpdate`。NEWS-4・NEWS-5・NEWS-7）
- 取得元: SerpApi（従来）＋ ホロライブ公式 RSS `https://hololivepro.com/news/feed/`（`channel: "ホロライブ公式"`、`origin: "hololive"`）＋ Google News RSS（無料）の追加検索 2 本（`origin: "gnews"`）。にじさんじ公式は RSS が無く、ページもクライアント描画なので直接は取らない（Google News に `にじさんじ` 媒体として載る）。
- Google News RSS の検索語は `ぶいすぽ OR ネオポルテ OR ななしいんく OR 774inc OR どっとライブ` と `VTuber デビュー OR 個人勢VTuber`（`.LIVE` は使わない）。
- SerpApi は `runWith({ secrets: ["SERPAPI_KEY"] })` と `process.env.SERPAPI_KEY` を使う。鍵が未設定でも SerpApi だけをスキップし、他の取得元は続行する。
- gnews はバックエンドでも 5.3.2.1 の「キーワード」または「VTuber 専門メディア」を満たす記事だけ `news.json` に入れる（呼び名の照合はフロントのみ）。
- バックエンドでも 5.3.1 の 1 と同じノイズ除去と 14 日の期限をかけ、新しい順に最大 150 件を `news.json` に書く。`cacheControl: 'public, max-age=600'`。
- 同時に `news/archive/YYYY-MM.json`（`publishedAt` の月）へ URL 重複を除いて追記し、消さない。
- `scheduledNewsUpdate` の 6:30 実行時に、RTDB `newsClicks` の 7 日より古い日付ノードを削除する。
- 週 1 回（月曜 4:00 JST）の `scheduledNewsSourceAudit` で、今月と前月の `news/archive` から記事数 3 件以上のホストごとに新しい 2 記事を取り、HTML から広告マーカーの出現数（`googlesyndication`、`adsbygoogle`、`doubleclick` など）を数えて平均を `adCount` として `newsSourceScores.json` に保存する（`cacheControl: 'public, max-age=3600'`）。
- 監査時は `news.google.com` を除外し、User-Agent を指定、1 リクエスト 10 秒タイムアウト、各リクエスト間に 1 秒待機する。広告量は「今日の注目」の `score` 補正にだけ使い、画面には出さない（媒体名を名指しで低評価しない）。

### 5.4 VTuber
- `/vtuber` は Server Component で `loadVTubers()` の index を取得し、`getCachedVTuberPageData()`（`"use cache"` + `cacheLife("hours")`）で 1 時間キャッシュする。取得できた index（軽量版）を `VTuberTabs` の `initialIndex` として渡し、初期 HTML に一覧を含める。
- `VTuberTabs` は `initialIndex` がある場合に `/api/vtuber` を再 fetch しない。`/api/vtuber/[channelId]` の詳細取得は従来どおりクライアントで行う。
- h1 直下に要約文を表示し、`generateMetadata` で title を `VTuber一覧（事務所別）`、description に事務所数・人数を含める。
- **選択が空 = すべて表示**（2026-11-14 改訂、FILTER-2）: 選択が空のときは全 VTuber をタブに出す（配信・ランキングと同じ「空 = すべて」）。PC は事務所ごとの折りたたみ（表示中の事務所だけ開く）、スマホは事務所チップ＋メンバーチップで、スマホの事務所チップ `すべて` は選択が空のときは出さない。「選択中か」の判定は `channelIds.length === 0 || sel.has(id)` に一本化し、検索の `選択外` バッジ・`検索から表示中` ラベルも同じ判定を使う。選択があるのに該当 0 人なら `Vtuberリストがありません（フィルターで事務所を選択してください）`。
- **タブ・事務所アイコン（VT-ICON-1）**: VTuber のサムネイル短縮 URL はフィルターと共有の `useChannelThumbnails()` で `/api/office-thumbnails` からマウント後に一度だけ取得し、`ytThumbUrl(..., 48)` と `SafeImage` で表示する。タブは `size-7`、検索結果は `size-8`。取得前・取得失敗・画像 URL がない場合は同じ寸法の名前頭文字アイコンを表示し、選択中タブでは `bg-white/20 text-white` にする。事務所は公式チャンネルの短縮サムネイルを初期データに含め、PC 見出しは `size-5`、スマホチップは `size-4`。公式チャンネル画像がない場合は事務所名の頭文字を表示し、個々の VTuber サムネイルを初期 HTML に追加しない。
- タブ UI の下に `VTuberDirectory`（Server Component）を配置し、見出し `事務所から探す` で全事務所をサーバーレンダリングする（フィルターの影響を受けない）。事務所ごとに `<details>`（初期は閉じる）で包み、`<summary>` 内の `<h2>` に事務所名・人数・開閉矢印を出す。中身は各メンバーへのリンク（`/vtuber/{channelId}`、名前＋登録者数）を丸チップで並べる。リンクは CSS で隠さず、閉じた `<details>` の中身として初期 HTML に含める。
- **事務所から探す の見た目（VDIR-2、2026-11-17 改訂）**: 事務所ごとの別カード（影付きの箱が 33 個縦に並ぶ）をやめ、左の事務所一覧（VT-GROUP-1）と同じトーンの **1 枚のパネル＋区切り線の行** にする。
  - セクションに `id="offices"` を付ける。見出しは `<h2>` 相当の大きさの `事務所から探す`、その下に `text-sm text-zinc-500` で `{事務所数}事務所・{人数}人のVTuberを事務所ごとに一覧できます。`。
  - パネル: `rounded-xl border border-zinc-200 bg-white shadow-sm divide-y divide-zinc-100`（ダーク: `dark:border-zinc-800 dark:bg-zinc-900 dark:divide-zinc-800`）。行ごとの枠線・影は付けない。
  - 行（`<summary>`）: 事務所アイコン `size-6`（`VTuberOfficeGroup.thumbnail` を `ytThumbUrl(..., 48)`、`loading="lazy"`。無ければ頭文字の丸）＋ `<h2>` 事務所名（`text-sm font-semibold`）＋ 人数（`text-xs tabular-nums text-zinc-500`）＋右端の `ChevronDown`。名前の下に、登録者数上位 3 人の名前を `text-xs text-zinc-500 truncate` で `ときのそら、ロボ子さん、さくらみこ ほか87人` の形で出す（閉じた状態でも中身が分かるように）。行の高さは `py-2.5`、ホバーで `bg-zinc-50`（ダーク: `bg-zinc-800/60`）。
  - 開いた中身: メンバーチップを `flex-wrap gap-1.5` で並べる（`rounded-full border px-3 py-1 text-xs`、名前＋小さい登録者数、ホバーで violet 系）。メンバーが 60 人を超える事務所は中身を `max-h-72 overflow-y-auto` にして、ページが極端に伸びないようにする（リンクは HTML に全件残す）。
  - h1 下の要約文の右（または次の行）に、`#offices` へのページ内リンク `事務所から探す ↓`（`text-sm text-blue-600`）を置く。スマホでは最新動画 30 件の下まで遠いため。
  - HTML サイズの制約は VDIR-1 と同じ（メンバー一覧は `escapeHtml` した文字列を `dangerouslySetInnerHTML` で出し、`<Link>` は使わない）。
- `/vtuber/[channelId]` は Server Component で `loadVTubers()` から詳細を取得し、存在しない `channelId` は `notFound()` で 404 を返す。データは `getCachedVTuberDetail()`（`"use cache"` + `cacheLife("hours")`）で 1 時間キャッシュする。
- 詳細ページは `generateMetadata` で個別 title/description/canonical を生成し、OGP 画像にチャンネルサムネイルを設定する。本文先頭に「誰が・何人・いつ時点」を含む要約文を置く。
  - 要約文はページごとに固有の文にする。`office === "個人"` は「個人で活動するVTuberです」、それ以外は「{office}に所属するVTuberです」。増減は推移データが 2 件以上ある場合のみ出し、増減 0 は「過去30日間の登録者数は横ばいです」とする。
  - 要約文には順位と数値を含める。`Vちゃんねるに登録している{total}人のVTuberのうち、登録者数は{overall}位`、事務所所属なら `{officeTotal}人中{inOffice}位` も追加する。`viewCount` / `videoCount` が 0 でないときだけ「YouTubeの総再生数」「動画本数」を含める。
- 詳細ページは `app/vtuber/[channelId]/opengraph-image.tsx` で動的 OGP 画像（1200x630）を生成し、`generateMetadata` の `openGraph.images` / `twitter.images` に設定する。`twitter.card` は `summary_large_image` を使う。
- 詳細表示は `VTuberTabs` の `Detail` を「取得（Detail）」と「表示（DetailView）」に分離し、一覧タブはクライアント取得したデータを `DetailView` へ渡す。詳細ページはサーバー取得したデータを `DetailView` へ直接渡す。
- 詳細ページにはパンくず（ホーム › VTuber › 名前）、`ProfilePage` + `Person` と `BreadcrumbList` の JSON-LD、同じ事務所の他メンバー（登録者数上位12人）へのリンクを表示する。
- 関連 VTuber は所属で出し分ける。
  - `office === "個人"`: 「同じ事務所のVTuber」は出さず、「登録者数が近いVTuber」を 12 人表示する（前後の順位から選ぶ）。カードは既存と同じ見た目で、名前の下に登録者数（`formatCompact`）を小さく出す。
  - 事務所所属: 「同じ事務所のVTuber（登録者数上位）」12 人を出し、その下に「登録者数が近いVTuber」を 6 人出す。2 つのブロックで同じ VTuber は重複させない。
- 関連 VTuber の下に「よくある質問」セクション（`<h2>` + `<dl>`）を置き、データがある項目だけ出す。
  - `{name}のYouTube登録者数は？` → `{日付}時点で{人数}人（全体{overall}位）です。`
  - `{name}の誕生日はいつ？` → `{m}月{d}日です。` + `/events/MM-DD` へのリンク。
  - `{name}のデビュー日はいつ？` → `{y}年{m}月{d}日です。` + `/events/MM-DD` へのリンク（年があるときは今年の周年数も出す）。
  - `{name}はどこの事務所？` → 事務所名、または「個人で活動しています。」
  - FAQPage の JSON-LD は追加しない。
- **プロフィール行（VT-PROFILE-1、2026-11-14 追加）**: 詳細の数値（登録者数・総再生数・動画本数）の下、グラフの上に、誕生日とデビュー日を出す。
  - 行は 2 つ。lucide-react の `Cake` ＋ `誕生日 5月15日`、`PartyPopper` ＋ `デビュー 2017年9月7日` の形にする。日付は `/events/{MM-DD}` への `<Link>` にする。まとまりは半透明の白（ダークは半透明の暗色）背景にし、相対表示が 375px 幅で長い場合は次行へ折り返す。
  - 値がない行は出さない（`不明` とは書かない）。両方ないときは、プロフィール行のまとまりごと出さない。
  - 日付の右に、相対表示を添える。
    - 誕生日: `あと N 日`。1〜30 日以内なら violet 系の `もうすぐ` バッジ、当日なら amber 系の `今日は誕生日！` バッジ。
    - デビュー: `N周年`。次の周年まで 30 日以内なら `もうすぐ N周年（あと D 日）`、当日なら amber 系の `今日で N周年！` バッジ、未来の日付なら `デビューまであと D 日`。
    - 年なしデビュー日は誕生日と同じカウントダウンのみを出す。2/29 はうるう年でない年には 3/1 として数える。
    - 相対表示は JST の今日を基準に、マウント後にクライアントで計算する（キャッシュされた HTML と日付がずれて、ハイドレーションの不一致が起きないようにするため）。絶対日付とリンクはサーバー HTML に含める。
  - 元データの書き方はそろっていない（`05-15` / `05/23`、`2018/3/22` / `2018/09/07` など）。`lib/profile-date.ts` で正規化し、`VTuberDetail` には `birthday?: { month; day }` と `debut?: { year?; month; day }` の形で持たせる。
  - 詳細ページの要約文の末尾に、ある分だけ `誕生日は5月15日、デビューは2017年9月7日です。` を足す。JSON-LD の `birthDate` は、誕生日に年が無いため入れない。
- 詳細の「登録者数の推移」と「最新動画」の間に `AffiliateLinks` を表示する（キーワード `${name} グッズ`、見出し横に `PR` バッジ、楽天ボタン1つ）。
- 選択事務所のメンバー（選択が空なら全員）を **1 人 1 タブ**で横並び。順序：事務所の初出順 → 各事務所内で `officeFlg == true` を先頭。
- 背景：選択中チャンネルのサムネをぼかして拡大＋暗いオーバーレイ。
- 詳細：サムネ・名前・事務所、登録者数・総再生数・動画本数、**登録者数推移の折れ線グラフ（30 日、`youtubeSubscriberCountTransition`）**、最新動画（最大 30 件、サムネ・お気に入り・再生）。
- 空/エラー: `Vtuberリストがありません` / `Vtuberリストの取得に失敗しました` / `Vtuberリストを読み込み中…`、チャート空 `データなし`、動画なし `動画データがありません`。
- 読み込み中（P0-7）: 一覧の取得中は `VTuberTabsSkeleton`（タブ列＋詳細）、詳細の取得中はタブ列を残したまま `VTuberDetailSkeleton` を表示する（`Vtuberリストを読み込み中…` はスクリーンリーダー用ラベルとしてのみ使う）。詳細の取得失敗は `VTuberの詳細を取得できませんでした`。
- **VTuber 検索（VT-SEARCH-1、2026-11-14 追加）**: タブ一覧の上に検索欄（`type="search"`、lucide-react の `Search` アイコン、placeholder `VTuber名で探す`）を置く。
  - 対象は**フィルターの選択に関係なく全 VTuber**（`initialIndex` の全件。新たな取得はしない）。
  - 照合は `lib/search.ts` の `normalizeForSearch()` で正規化した部分一致。正規化は NFKC、小文字化、ひらがな→カタカナ、空白・中黒（`・`）の除去。`OfficeSelector` の検索も同じ関数を使う。
  - 入力中はタブ一覧の代わりに結果リストを出す。各行は名前と事務所名で、最大 50 件。超えた分は `ほか N 人` と表示する。0 件なら `該当するVTuberが見つかりません`。
  - フィルターで選んでいない人の行には、小さな `選択外` バッジを付ける。
  - 結果をタップすると、検索欄を空にしてその人の詳細を表示する。選択外の人の場合は、タブ一覧の先頭に `検索から表示中` のラベル付きで一時的に 1 行足す。別のタブを選ぶと、この行は消える。
  - 選択が空（すべて表示）のときは、全員が選択中の扱いになるため `選択外` バッジと `検索から表示中` ラベルは出ない。
- **事務所ごとの折りたたみ（VT-GROUP-1、PC `lg` 以上）**: 左の縦タブ一覧を事務所ごとの見出しでまとめる。
  - 見出し行には、事務所名・人数（例: `12人`）・`ChevronDown` を表示する。開いているときは矢印を回転させる。
  - **最初の開閉（VT-GROUP-3、2026-11-17 改訂）**: フィルターの選択が空（全事務所を表示）のときは、**最初はすべての事務所を閉じる**（どんな事務所があるかを一覧で見せるため。ホロライブ 90 人を開くと他の事務所が画面外に押し出される）。選択があるときは従来どおり、表示中の VTuber がいる事務所だけを開く。事務所が 1 つだけなら見出しを出さず、従来どおりのフラットな一覧にする。
  - 閉じていても、表示中の VTuber がいる事務所の見出しは、文字を `text-blue-600`（ダーク: `text-blue-400`）にし、人数の左に小さな青い丸（`size-1.5 rounded-full bg-blue-600`）を出して「いま右に出ているのはこの事務所の人」と分かるようにする。
  - 検索結果・前後ナビ（VT-NAV-1）で別の事務所の VTuber に切り替えたときは、その事務所を自動で開く（ほかの事務所は閉じない）。
  - 開閉の状態はコンポーネント内で持つ（保存しない）。タブを切り替えても、ほかの事務所は自動で閉じない。
- **スマホの 2 段チップ（VT-GROUP-2、`lg` 未満）**: 選択中のメンバーが 2 事務所以上にまたがるときは、1 段目に事務所チップ（`すべて` ＋事務所名。横スクロール）、2 段目にその事務所のメンバーのタブ（従来の横スクロールチップ）を出す。
  - 初期の事務所チップは、表示中の VTuber の事務所にする。
  - 1 事務所だけなら 1 段目は出さない。
- **アイコン（VT-ICON-1、2026-11-14 追加）**: タブのボタン・検索結果の行には VTuber のアイコン、PC の事務所見出し・スマホの事務所チップには事務所のアイコンを出す（フィルターとそろえる）。
  - VTuber のアイコンは HTML に入れず、`useChannelThumbnails()`（`/api/office-thumbnails` をマウント後に 1 回取得。`OfficeSelector` と共有）から取る。事務所のアイコンは `VTuberOfficeGroup.thumbnail`（公式チャンネルのサムネイルの短縮形）から取る。
  - 大きさ: タブ `size-7`、検索結果 `size-8`、PC 事務所見出し `size-5`、スマホ事務所チップ `size-4`。画像が無いとき・取得前は同じ大きさの頭文字の丸を出す（選択中のタブでは `bg-white/20 text-white`）。
- 事務所の区切りはサーバーで作る。`getCachedVTuberPageData()` は `officeGroups: { name: string; count: number }[]`（`tabItems` の並び順。同じ事務所は連続させる）も返し、`VTuberTabs` に渡す。`tabItems` の各行に事務所名は持たせない（HTML 増加を事務所 24 件分に抑えるため）。`/api/vtuber` で取得した場合は、各行の `office` から同じ形に組み立てる。
- 取得済みの詳細はクライアント側で保持し、タブのホバー／フォーカス時に先読みする。`/api/vtuber` と `/api/vtuber/[channelId]` は成功時のみ `Cache-Control: public, s-maxage=600, stale-while-revalidate=3600` で CDN にキャッシュする（エラー時は `no-store`）。
- **前後の VTuber へ移動（VT-NAV-1、2026-11-17 追加）**: `/vtuber` の詳細（右側）に、一覧の前後の VTuber へ移動するナビを付ける。スワイプ操作は採用しない（縦スクロール中の誤操作、横スクロールするチップ列・グラフとの競合、操作の存在に気付けないため）。
  - 順番は左のタブ一覧と同じ（`listItems`。事務所の区切りをまたいで続く）。先頭では `前` を、末尾では `次` を出さない（ループしない）。
  - 詳細の **上** に 1 行のナビ: 左に `ChevronLeft`＋前の人のアイコン（`size-6`）＋名前、右に名前＋アイコン＋`ChevronRight`。名前は `truncate`（375px 幅で 1 行に収める）。`text-sm`、ボタンは `rounded-full px-2 py-1 hover:bg-zinc-100`。
  - 詳細の **下**（最新動画の後）に、`次のVTuber` ラベル付きの大きめのカード型ボタン（アイコン `size-10`＋名前＋事務所名＋`ChevronRight`）。押したら次の人に切り替え、詳細の先頭（ナビ行）までスクロールする。
  - PC（`lg` 以上）では `←` / `→` キーでも移動する。入力欄にフォーカスがあるときは反応しない。
  - 移動したら、その人のタブを選択状態にし、`scrollIntoView` で見える位置に出す。PC はその事務所の見出しを開く。スマホは事務所チップをその事務所に切り替える。
  - 表示中の人の前後 1 人ずつを先読みする（`prefetchDetail`）。
  - ナビは `VTuberTabs` 側で `Detail` の外に描画する。`DetailView` は変更せず、`/vtuber/[channelId]` には出さない。
- **配信中・次の配信予定カード（AI-20261120-15）**: `/vtuber/[channelId]` の `DetailView` の直後（掲示板カードの前）に `VTuberUpcomingStreams`（Client Component、props は `channelId`）を置く。`/vtuber` のタブ UI の詳細には出さない。
  - サーバー描画の HTML には含めない。マウント後に `/api/streams?channelId=` を `cache: "no-store"` で取得する（`"use cache"` の詳細ページと配信の鮮度を分けるため）。取得失敗、または配信中・予定とも 0 件のときは `null` を返し、エラー文言も空の枠も出さない。
  - 表示は `pickChannelStreams` の結果。配信中があれば最大 2 件、予定は開始が近い順に最大 3 件（配信中と同じ動画は予定から除く）。配信中を上、予定を下に並べる。カードは既存の `VideoCard`（新しい props なし）で、画面幅 600px 以上で 2 列、未満で 1 列。
  - `<section aria-label="配信情報" className="mt-6">`。配信中の見出し `配信中`（`text-base font-bold`）の左に赤いドット（`size-2 rounded-full bg-red-500 animate-pulse motion-reduce:animate-none`）、予定の見出し `次の配信予定`（`text-base font-bold`）の横に `CalendarClock`（`size={16}`）を置く。
  - 画面の表示中は 3 分ごとに再取得し、非表示中は取得しない。`visibilitychange` で復帰したときは最終取得から 60 秒以上たっていれば再取得する（トップの配信タブと同じ方針）。
- **共有ボタン（AI-20261121-02）**: `/vtuber/[channelId]` の h1 直下の要約文の下に、`components/ShareButtons.tsx`（Client Component）を 1 つ置く。`X で共有`（新しいタブで X の投稿画面を開く。`rel="noopener noreferrer"` のみで `nofollow` は付けない）・`リンクをコピー`・`共有…`（端末の共有シート）の 3 つ。
  - props は `url`（`SITE_URL` と該当パスから作った canonical と同じ絶対 URL。直書き禁止）・`title`・`xText`。URL とクエリの組み立ては `lib/share.ts` の純粋関数 `buildXShareUrl` / `appendShareUtm` を使う（現在時刻は使わない）。
  - 文面の型: `xText` は `{表示名}のYouTube登録者数は約{formatCompact(登録者数)}人（{日付}時点）。登録者数の推移・誕生日・デビュー日をまとめています #VTuber`。表示名は `displayVtuberName`、日付は要約文と同じ取得データの最新日付。登録者数が 0 のときは「YouTube登録者数は…」の文を省く。`title` は `{表示名}の登録者数・配信情報`。
  - UTM は `utm_source=share&utm_medium=x|copy|native`。運営者の X 投稿案（`utm_source=x`）とは区別する。
  - `共有…` は `navigator.share` が使える端末だけ、マウント後に追加で出す（`useSyncExternalStore`。サーバー HTML とずれないよう行は `min-h-9`）。キャンセル（`AbortError`）では何も表示しない。コピー結果（`コピーしました` / `コピーできませんでした`）は 2 秒表示し、`aria-live="polite"` の領域でも通知する。
- **順位チップ（AI-20261121-09）**: `/vtuber/[channelId]` の h1 直下の要約文の下、`ShareButtons` と `DetailView` の上に、`components/RankChips.tsx`（Server Component、hooks なし）で順位チップ（全体順位・事務所内順位）を出す。1〜3 位は amber で強調し、どちらも `/ranking` へリンクする。事務所公式チャンネル（`ranks` が `null`）と `個人` の事務所内順位は出さない。
  - props は `overall`・`total`・`office?`・`inOffice?`・`officeTotal?`。ページでは要約文と同じ `ranks`（既存の `getCachedRanks`）を渡し、順位の数値を要約文と一致させる。新しいデータ取得は追加しない。
  - 全体チップは `Trophy`（14px）＋`登録者数 全体{N}位`＋小さく `/{total}人`。事務所内チップは `Building2`（14px）＋`{事務所}内 {N}位`＋小さく `/{officeTotal}人`。事務所名は `truncate max-w-[14rem]` で省略し、375px 幅でも崩れない。
  - チップは `flex flex-wrap gap-2` で横並び。共通は `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold`、通常は zinc 系、1〜3 位は amber 系（ダーク対応）、ホバーで `hover:border-violet-400`。サーバー HTML に含め、`Date.now()` は使わない。`/vtuber` 一覧のタブ UI 内の詳細には出さない。
- **次の節目カード（AI-20261121-13）**: `/vtuber/[channelId]` の h1 直下の要約文・順位チップ・共有ボタンの下、`DetailView` の上に、`components/MilestoneForecast.tsx`（Server Component、hooks なし）で「次の節目」カードを出す。`/vtuber` 一覧のタブ UI 内の詳細（`VTuberTabs`）には出さない。
  - 節目は `lib/milestone.ts` の `MILESTONES`（1万, 2万, 3万, 5万, 10万, 15万, 20万, 30万, 40万, 50万, 60万, 80万, 100万, 150万, 200万, 300万, 500万, 1000万）。`getNextMilestone(current)` は `current` より大きい最小の節目（最大超えは `null`）。
  - `estimateMilestone(transition, current)` は純粋関数。`transition` のキー `YYYYMMDD` と数値だけを日付順に並べ、最古〜最新の日付差が 7 日未満または 2 点未満なら `null`。`dailyGain = (最新値 − 最古値) ÷ 日数差`（0 以下は `null`）、`remaining = milestone − current`、`days = Math.ceil(remaining / dailyGain)`（730 日超は `null`）。`eta` は基準日 `asOf`（推移の最新日付）に `days` 日を足した日の年月（UTC の暦計算）。`Date.now()` は使わず、現在時刻との差は表示しない。日数差は `getTransitionSpanDays()` で得る。
  - カードは `rounded-xl border border-zinc-200 bg-white p-3`（ダーク対応）。`Target`（16px）＋`次の節目`、本文 `登録者数{節目}人まで、あと{N}人`、violet の進捗バー（`role="progressbar"`、直前の節目から次の節目までの達成率）、目安の文（日数差・1日あたりの増加・`{年}年{月}月ごろ（約{days}日後）`・`あくまで目安です。`）を表示する。推定できないとき（横ばい・減少・7 日未満・730 日超）は何も出さない。
  - 事務所公式チャンネル（`officeFlg === true`）のページには出さない。
  - 「よくある質問」に、推定できるときだけ `{name}のYouTube登録者数が{節目}人になるのはいつ？`（回答は `直近{日数差}日の増加ペースが続いた場合、{年}年{月}月ごろの見込みです（目安）。`）を 1 項目追加する（FAQPage の JSON-LD は追加しない）。カードと FAQ の `eta` は同じ値を使う。
- **最近の活動の文章と「最新動画」欄の出し分け（QUAL-4）**: `lib/vtuber-activity.ts` の純粋関数 `summarizeRecentActivity(videos, now)` が `{ count30d, liveCount30d, latestAt, latestTitle }` を返す。日時は `actualStartTime` → `publishedAt` → `scheduledStartTime` の順で最初に有効なものを使い、`now` より未来の日時は数えない。`count30d` は `now` から 30 日以内の件数、`liveCount30d` はそのうち `actualStartTime` が有効なもの。
  - `/vtuber/[channelId]` は、要約文（`buildSummary`）の下に `<p>` で「{名前}は直近30日間に{count30d}本の動画・配信を公開しました（うち配信{liveCount30d}本）。最新は{M月D日}の「{latestTitle}」です。」を出す。`count30d` が 0 のときは出さない。`liveCount30d` が 0 のときは「（うち配信…）」を省く。日付は JST。現在時刻を使うため `"use cache"`（`cacheLife("hours")`）の関数の中で組み立て、サーバーで描画して HTML に含める。
  - `DetailView` の「最新動画」の `<section>` は、`videos.length === 0` のとき見出しごと出さない（`動画データがありません` の表示は廃止）。
- **データの出どころ表示（ADS3-1）**: `components/DataSourceNote.tsx`（Server Component、props は任意の `updatedAt`＝`YYYY-MM-DD` または `YYYYMMDD`）が、`text-xs text-zinc-500` の `<h2>データについて` と、YouTube Data API の公開データを毎日集計している旨・登録者数が概数である旨・`最終更新：YYYY年M月D日`（`updatedAt` があるときだけ）・`/contact` と `/about` へのリンクを出す。`/vtuber/[channelId]` では「よくある質問」の後に `updatedAt` = 推移データの最新日付で置く。`/ranking` ではランキング（`RankingTabs`）の下に `updatedAt` なしで、`/events/month/[month]` ではページ下部に `updatedAt` なしで置く。
- **VTuber 詳細のデータ取得の一本化（COST-1）**: `app/vtuber/[channelId]/page.tsx` の `getCachedVTuberPageBundle(channelId)`（`"use cache"` + `cacheLife("hours")`）が、`detail`・`officeMembers`・`nearby`・`ranks`・`currentYear`・`relatedNews`・`threadNames`・`activityText`・`officeKey`・`noindex` を 1 つのオブジェクトで返す。`detail` が null なら `null` を返し、ほかは取得しない。
  - 関連ニュース・スレ名・最近の活動・事務所キー・`getIndexableVTuberIds`（失敗時は `noindex = false`）は、関数内で `.catch` して `null` / `false` にし、1 つが失敗しても全体は失敗させない。返す値はシリアライズ可能な形のみで、`Set` や `Date` は入れない。
  - `generateMetadata` と `VTuberDetailPage` は、この関数を 1 回ずつ呼ぶだけにする（`getCachedVTuberDetail` や `getIndexableVTuberIds` を直接呼ばない）。bundle が null のとき、メタデータは既定のもの、ページは `notFound()`。表示と HTML は変えない。
- **同じデビュー年の仲間（AI-BM-20261219-5）**: `/vtuber/[channelId]` の「同じ事務所のVTuber」の後（個人勢は「登録者数が近いVTuber」の前）に、`components/SameDebutYearList.tsx`（Server Component）で `同じ{year}年デビューのVTuber` を出す。`/vtuber` 一覧のタブ UI 内の詳細には出さない。
  - `lib/debut-peers.ts` の純粋関数 `getSameDebutPeers(year, selfChannelId, debutYears)` が、`getDebutYears()` の結果から同じデビュー年の VTuber を登録者数の降順で最大 5 人（本人除く）返す（`DebutPeer`: channelId / name / thumbnail / office / subscriberCount）。
  - 計算は `getCachedVTuberPageBundle` の中で行い、bundle の `debutPeers` に入れる。ページ側で新しい取得は追加しない。取得に失敗しても全体は失敗させず空配列にする。
  - 公式チャンネル（`officeFlg`）・デビュー年が不明・2010 年より前・今年より後は対象外。該当者が 3 人未満（`MIN_DEBUT_PEERS_TO_SHOW`）なら欄ごと出さない。
  - カードは アイコン・名前（`displayVtuberName`）・事務所（`個人` は `個人勢`）・登録者数（`formatCompact`）。一覧の下に `{year}年デビューのVTuber一覧を見る`（`/debut/{year}`）のリンクを置く。
- **事務所ページの登録者規模別内訳表（AI-BM-20261219-6）**: `/office/{officeKey}` の要約文の下、メンバー一覧の表より上に、`components/OfficeScaleTable.tsx`（Server Component）で h2 `{事務所名}の登録者規模別メンバー数` と規模・人数・割合の表（100万人以上／50万〜100万人未満／10万〜50万人未満／10万人未満の 4 行）を出す。表の下に合計・平均・中央値の文と `{事務所名}には登録者10万人以上のVTuberがN人在籍しています。` を置く。
  - 集計は `lib/office-stats.ts` の純粋関数 `computeOfficeScaleStats(subscriberCounts)`（合計・平均・中央値・10万人以上の人数・各規模の割合を返す。割合は小数第 1 位表示）。新しいデータ取得は追加せず、`getOffices()` のメンバー（公式チャンネル除外済み）の登録者数を使う。
  - 所属が `MIN_MEMBERS_FOR_SCALE_TABLE`（5）人未満の事務所では表・文とも出さない。個人は `個人勢` 表記。
- **事務所ページの登録者規模別の内訳（AI-BM-20261221-1）**: `/office/{officeKey}` の要約文の下、メンバー一覧の表より上に `components/OfficeSizeBreakdown.tsx`（Server Component）を置く。AI-BM-20261219-6 の `OfficeScaleTable` はページから外し、この部品に置き換えた。
  - h2 `登録者規模別の内訳`、直前に要約 `{事務所名}には{N}人が所属し、最も多いのは{区分}（{N}人）です。`、表（規模／人数／割合）の順。区分は 100万人以上／50万〜100万人未満／10万〜50万人未満／10万人未満の 4 行で、割合は小数第 1 位。
  - 登録者数が取得できない（0 以下・非数）メンバーは集計から除き、割合の分母にも含めない。1 人以上いるときだけ表の下に `登録者数が未取得の◯人は除いています。` を出す。
  - メンバーが `MIN_MEMBERS_FOR_SCALE_TABLE`（5）人未満の事務所では表を出さず、要約文のみにする。
  - 集計は `lib/office-stats.ts` の純粋関数 `computeOfficeSizeBreakdown(subscriberCounts)`（memberCount / measuredCount / unknownCount / buckets / topBucket。同数のときは大きい規模を優先）。新しいデータ取得は追加しない。
- **事務所内の近い規模の比較表（AI-BM-20261221-3）**: `/vtuber/[channelId]` の順位チップ（`RankChips`）の下、`ShareButtons` の上に、`components/NearbyRankTable.tsx`（Server Component）で h2 `登録者数が近いメンバー` の表を出す。`/vtuber` 一覧のタブ UI 内の詳細には出さない。
  - 同じ事務所の登録者数順（公式チャンネルを除く）で、本人の前 2 人・後ろ 2 人と本人の最大 5 行。本人行は強調（violet 系背景・太字・`（本人）`・`aria-current`）しリンクにしない。他の行は `/vtuber/{channelId}` へリンクする。
  - 列は `事務所内順位`・`名前`（`displayVtuberName`）・`登録者数`（`formatCompact`）・`本人との差`（本人は `—`、他は `+1.2万` / `-3,400` の符号付き短縮表記）。
  - 個人勢・事務所が空・所属が 1 人・本人の登録者数が欠けているときは表を出さない。登録者数が欠けている（0 以下・非数）人は除外し、順位はそれらを除いて数える。
  - 抽出は `lib/nearby-rank.ts` の純粋関数 `getNearbyInOffice(items, selfChannelId, office)`（`NearbyRankRow[]` を返す）。ページの `getCachedVTuberPageBundle` が `nearbyRank` として返し、新しい GCS 取得は追加しない。取得に失敗しても全体は失敗させず空配列にする。
- **誕生日・デビュー日の記念日カード（AI-RF-20261223-2）**: `/vtuber/[channelId]` の `DetailView` の直後（配信中・次の配信予定カードの前）に、`components/VTuberAnniversaryCard.tsx`（Server Component）で h2 `{表示名}の誕生日・デビュー日` のカードを出す。`/vtuber` 一覧のタブ UI 内の詳細には出さない。誕生日もデビュー日も無いときはカード自体を出さない。
  - 文章は `lib/anniversary-text.ts` の純粋関数 `buildAnniversaryText({ name, birthday, debut, today })`（現在時刻は使わない）が作る。誕生日は `{名前}の誕生日は{M}月{D}日です。`＋`/events/MM-DD` へのリンク。デビュー日（年あり）は `{名前}のデビュー日は{Y}年{M}月{D}日。デビューから{N}年{M}か月です。`、次の周年までの日数が分かれば `次の周年まであと{N}日（{n}周年）。`（当日は `今日は{n}周年の記念日です。`）を足す。年なしは `{名前}のデビュー日は{M}月{D}日です。` のみ。デビュー日が未来のときは経過・周年の文を出さない。2/29 はうるう年でない年には 3/1 として数える。
  - 表示は `dl`（`dt` に `Cake` / `PartyPopper` アイコン付きの 見出し、`dd` に文とリンク）。デビュー年が `/debut/{year}` のあるデビュー年（公式チャンネルを除く 2010 年〜今年）のときは `{year}年デビューのVTuber一覧へ` も出す。
  - 現在日は `getCachedVTuberPageBundle` の `today`（`"use cache"` 内で `todayJstParts()` から取得）を使い、`Date.now()` をプリレンダーで直接使わない。
  - 重複していた、要約文末尾の `誕生日は…、デビューは…です。` と「よくある質問」の誕生日・デビュー日の 2 項目は削除し、カードに統合した（`DetailView` のプロフィール行は `/vtuber` のタブ UI と共有のため残す）。
- **VTuber 一覧の導入文と「あわせて見る」（AI-RF-20261225-2）**: `/vtuber` の h1 直下に、サーバーで 4 文の導入文を出す。掲載人数は `getCachedVTuberPageData()` の `memberCount` から算出し、固定の数字は書かない（取得失敗時は人数を含まない文面にする）。内容は 掲載人数／YouTube 登録者数・誕生日・デビュー日・配信予定が見られること／データは YouTube の公開情報であること／事務所別の一覧と名前検索で探せること。
  - 導入文の下に `あわせて見る` ラベルと、`/ranking`・`/office`・`/debut`・`/milestones` への丸いチップ（`next/link`、`min-h-9`、横並び・折り返し）を置く。続けて `事務所から探す ↓` のページ内リンク。
  - `metadata.description` は導入文の要約（約 120 字、人数を含む）。title は `VTuber一覧（事務所別）` のまま。事務所別メンバーリンク（`VTuberDirectory`）と検索 UI（`VTuberTabs`）は変更していない。
- **登録者数の規模別表（AI-RF-20261227-2）**: `/vtuber` の導入文の直下に、`components/vtuber/SizeBandSummary.tsx`（Server Component）で h2 `登録者数の規模から探す` と表（区分／人数／割合／上位3人）を出す。区分は 100万人以上／50万〜100万人未満／10万〜50万人未満／1万〜10万人未満／1万人未満の 5 つで、割合は小数第 1 位。表の下に `登録者数は YouTube の公開データをもとに毎日更新しています。` を添える。
  - 区分の定義と集計は `lib/size-band.ts`（`SIZE_BANDS`・`computeSizeBandSummary`）。事務所公式チャンネル（`officeFlg`）は除き、`getCachedVTuberPageData()` の `directoryItems` を使う（新しい取得なし）。集計はサーバーで行い、クライアントには渡さない。
  - 各区分の行に登録者数上位 3 人の名前を `/vtuber/{channelId}` へのリンクで出す。取得に失敗したとき・0 件のときは表を出さない。
- **同じ誕生月の仲間（AI-BM-20261228-4）**: `/vtuber/[channelId]` の記念日カード（`VTuberAnniversaryCard`）の直下に、`components/BirthMonthLinks.tsx`（Server Component）で h2 `{M}月生まれのVTuber` の欄を出す。誕生日が無い VTuber では出さない。`/vtuber` 一覧のタブ UI 内の詳細には出さない。
  - 本文 `{M}月生まれのVTuberは全{N}人。同じ月の誕生日一覧を見る`（`/events/month/{M}` へのリンク）と、同じ誕生月で登録者数の多い他の VTuber 最大 5 人を名前と登録者数（`formatCompact`）付きで `/vtuber/{channelId}` へリンクする（本人は除く）。人数は本人を含み、事務所公式チャンネルは数えない。
  - 集計は `lib/birthdays.ts` の `getBirthMonthPeers(month, selfChannelId)`（`"use cache"` + `cacheLife("hours")`、`vtuberIndex.json` の既存データのみ使用）。`parseBirthMonth()` が `MM-DD` / `M/D` / `M月D日` などから月を読む。結果は `getCachedVTuberPageBundle` の `birthMonth` に入れ、取得に失敗しても全体は失敗させず null にする（欄は出さない）。
- **データ出典注記の統一（AI-RF-20261231-1）**: `components/DataSourceNote.tsx` の既定表示を共通の出典注記に統一した。props は任意の `updatedAt`（`YYYY-MM-DD` / `YYYYMMDD`）と `items`（補足の文字列配列）、`variant`（`default` / `source`）。
  - 既定の文言は「データの出どころ：YouTube Data API の公開情報（登録者数・再生数）。更新：毎日 1 回程度。」と「集計方法は編集方針ページをご覧ください。」。後者は `/editorial-policy` へのリンク。`updatedAt` が有効なときだけ `最終更新：YYYY年M月D日` を出し、無いときは行ごと出さない。`text-xs text-zinc-500`。
  - `/ranking`・`/vtuber`・`/office`・`/debut`・`/milestones` の本文末尾（フッター直前）に 1 回だけ置く。`/ranking` は旧「最終更新: yyyy/MM/dd HH:mm」の行を廃止し、ランキングの更新日（`loadRankingSummaryData().updatedYmd`）をこの部品に渡す。`/vtuber` は更新日を取得できないため `updatedAt` なし。
  - `variant="source"`（ガイド・月報）は従来どおり。

### 5.5 ランキング（3 カテゴリのタブ）
1. **週間同時視聴者数**（見出し `MM/dd 〜 MM/ddの同時視聴者数`＝今日から 6 日前〜今日、`weeklyLiveViewRanking.json`）
2. **YouTube 登録者数**（`rankingYoutubeRegiData.json`）
3. **動画本数**（`rankingVideoCountData.json`）
- `weeklyLiveViewRanking.json` の 6 日判定は、動画ごとに `actualStartTime` → `scheduledStartTime` → `publishedAt` の順で最初に有効な日時を使う。いずれも無い・不正な行と `concurrent_viewers` が空の行は除外する。
- 集計はサーバー側。フロントは取得済みの値で降順表示（選択チャンネルで絞り込み）。行：順位・サムネ・名前・事務所・数値。「トップへ戻る」FAB。
- 各タブ（登録者急上昇を含む）はサーバー側で表示項目だけの上位100件に絞る。追加の事務所別上位30件は含めないため、選択チャンネルの絞り込みはこの上位100件の範囲内となる。
- 初期表示は週間同時視聴者数のみを読み込み、他のランキングデータはタブ選択時に `/api/ranking` から取得する。
- `/ranking` の h1 直下に要約文（集計期間と1位）を表示し、ページ下部に `最終更新: yyyy/MM/dd HH:mm` を表示する。
- `/ranking` は表示中タブの TOP10 を JSON-LD `ItemList` で出力する。
- **VTuber 詳細への内部リンク（AI-20261114）**: ランキング各タブ（週間同時視聴者数・YouTube 登録者数・動画本数・登録者急上昇）の行と表彰台カード、トップの `GrowthTop3` は、サムネイル・名前から `/vtuber/{channelId}` へ `next/link` の `<Link>` でリンクする。行全体は包まない。
  - サムネイル側の `<Link>` は `tabIndex={-1}` と `aria-hidden` で読み上げ・Tab 移動から外し、名前側を正とする。
  - 週間同時視聴者数タブでは、配信タイトルと数値を従来どおり YouTube 動画へのリンク（新規タブ）にし、VTuber 詳細リンクとタップ領域を分ける。
  - `channelId` が空の行はリンクにせずテキスト表示のまま。名前は `truncate`、ホバーで下線＋violet 系の文字色（ダーク対応）。`RankingRow` に新しいフィールドは追加しない。
- **登録者 伸び率タブ（AI-BM-20261219-1）**: `/ranking` のタブに `登録者 伸び率（週間）` / `登録者 伸び率（月間）` を急上昇タブの直後に追加した。新しい URL は作らず、`?tab=rate`（月間は `&period=month`）で切り替える。タブ UI は既存と同じで、週間・月間をそれぞれ 1 つのタブとして並べる。
  - データは急上昇と同じ `SubscriberGrowthItem`（新しい外部データなし）。伸び率(%) = 増加数 ÷ 期間開始時の登録者数 × 100（`item.rate`）。小数第1位まで表示する。
  - `lib/ranking.ts` の `toRateRankingRows()` がサーバー側で、現在の登録者数が `RATE_MIN_SUBSCRIBERS`（1 万人）未満を除外し、伸び率の高い順に最大 100 件へ絞る。`toGrowthRankingPeriod()` が結果を `RankingGrowthPeriod.rateItems`（`RateRankingRow`: channelId / name / office / current / growth / rate）として返し、props・`/api/ranking` にはこの 100 件分だけが含まれる。
  - 表の列は 順位／名前（`/vtuber/{channelId}` へのリンク）／事務所／現在の登録者数／増加数／伸び率。表の上に、増加数は規模の大きい人が有利・伸び率は小さくても勢いのある人が見つかる違いと、1 万人以上が対象であることを書いた説明文（3 文）を置く。選択チャンネルでの絞り込みは他タブと同じ。
  - `lib/rankingQuery.ts` の `RankingQueryTab` に `rate` を追加し、title・description・canonical も伸び率用にした。`/ranking` の要約文・JSON-LD も `rate` タブでは伸び率の上位を使う。
- **規模別の絞り込みチップ（AI-BM-20261219-2）**: `/ranking` の各タブの表の上に、`components/RankingScaleChips.tsx`（Client Component）で `すべて` / `100万人以上` / `50万〜100万人` / `10万〜50万人` / `10万人未満` のチップを出す。選択は `RankingTabs` の `useState`（URL は変えず、新しい URL も作らない。初期は `すべて`）。
  - 絞り込みは選択チャンネルの絞り込み後の行に適用し、タブの並び順は維持する。順位は絞り込んだ集合の中で 1 から振り直す（表彰台・通常行・伸び率の表とも）。
  - 規模の判定には `RankingRow.subscribers`（任意の登録者数）を使う。登録者数・急上昇・動画本数・週間同時視聴者数の各行にサーバー側で付与し、伸び率の表は `current` を使う。登録者数が不明な行は `すべて` 以外では除外する。
  - チップの下に `該当 N 人` を表示する（同じ VTuber が複数行になる週間タブはチャンネルの重複を除いて数える）。絞り込みの結果が 0 人のときは `この規模に当てはまる VTuber はいません` を表の代わりに出す。
  - チップは `min-h-11`（44px 以上）で、`overflow-x-auto` により横スクロールできる。`aria-pressed` のトグルボタン。
  - `/ranking` の説明文に `登録者規模で絞り込めます。` を足した。
- **ランキングの読み方（AI-BM-20261219-4）**: `/ranking` の `RankingTabs` の下、`DataSourceNote` の上に、折りたたみなしの節 `components/RankingGuide.tsx`（Server Component）を置く。h2 `ランキングの読み方` と h3 の 4 項目（1. 登録者数ランキングは何を表すか / 2. 増加数と伸び率の違い / 3. 集計の基準日と更新頻度 / 4. 数字の注意点）で、各項目は 2〜3 文。
  - props は `topGrowth: { name: string; growth: number } | null`。項目 2 に `今週の増加数 1位は{name}（+{N}人）です。` を差し込む。ページ側の `loadTopGrowth()` が `getGrowthData()`（既存の `"use cache"`）の週間先頭を使い、取得失敗・先頭なし・増加数 0 以下のときは `null` にして固定文のみ表示する。新しい GCS 取得は増やさない。
  - 節の末尾に `/editorial-policy`（編集方針・データについて）へのリンクを置く。伸び率の対象下限は `RATE_MIN_SUBSCRIBERS` から文言を作る。
- **今日の更新日と先週比の要約（AI-BM-20261221-4）**: `/ranking` の title を `VTuber登録者数ランキング（{YYYY年M月D日}時点）| Vちゃんねる`（`title.absolute`）にし、description にも同じ日付を入れて 120 字以内に収める。タブ指定時（`?tab=`）は既存の title の後ろに `（{日付}時点）`、description の先頭に `{日付}時点。` を付ける。日付は `lib/ranking-summary.ts` の `loadRankingSummaryData()` が返す `updatedYmd`（`getGrowthData().week.to`、登録者推移の最新日）を使う。
  - ランキング表（`RankingTabs`）の上に `components/RankingSummary.tsx`（Server Component）で `{M}月{D}日時点の登録者数1位は{名前}（{N万}人）。今週の増加数1位は{名前}（+{N}人）。` を出す。名前は `/vtuber/{channelId}` へのリンク。
  - 更新日が取得できないとき、または登録者数 1 位が取れないときは、title・description から日付を省き、要約も出さない（エラーにしない）。増加数 1 位だけ取れない場合は後半の文を省く。取得失敗は例外にせず、取れた分だけで表示する。
- **更新日と先週比の要約文（AI-RF-20261223-1）**: `/ranking` の `RankingGuide`（ランキングの読み方）の直後に、`components/RankingSummary.tsx`（Server Component、props は文字列の `summary` と `updated` のみ）で要約文の `<p>` と、直下に小さく `更新日: YYYY年M月D日`（`text-xs text-zinc-500`）を出す。AI-BM-20261221-4 で表の上に置いていた要約はこの位置に移した。
  - 要約文は `lib/ranking-summary.ts` の純粋関数 `buildRankingSummaryText({ updatedYmd, entries })` が作る。形式は `{M}月{D}日時点の登録者数1位は{名前}（{formatCompact}人）。先週から最も増えたのは上位10人中{名前}（+{formatCompact}人）です。`。上位 10 人は登録者数の多い順で、先週値は `getGrowthData().week` の `current - growth`。先週値のある人が 1 人もいない（または増えた人がいない）ときは先週比の文を出さず、更新日と 1 位の文だけにする。
  - `loadRankingSummaryData()` は既存の取得関数（`getYoutubeSubscriberRanking` と `getGrowthData`）だけを使い、失敗しても例外にしない（日付や要約が作れなければ何も表示しない）。新しい GCS 取得は増やさない。
  - description の既定は `{YYYY年M月D日}時点のYouTube登録者数・再生数ランキング。…`（120 字以内）。更新日が取得できないときは日付を省く。
- **事務所別の登録者数まとめ（AI-RF-20261227-1）**: `/ranking` の説明文の下、`ReadingLinks`（chips）の前に、`components/ranking/OfficeSummaryTable.tsx`（Server Component、props は `rows`）で h2 `事務所別の登録者数まとめ` と表（事務所名／所属人数／登録者数合計／中央値）を出す。表の直前に `登録者数の合計が大きい事務所を10件まとめました。データは毎日更新しています。` を置く。
  - 集計は `lib/ranking-office-summary.ts` の純粋関数 `computeOfficeSummary(vtubers, limit = 10)`。公式チャンネル（`officeFlg`）と `officeKey` が空のものは除き、所属 5 人未満の事務所は表から除外、登録者数合計の降順で上位 10 件。個人は `個人勢` と表示する。サーバー側で `loadOfficeSummaryRows()`（`getVTuberIndexRaw()` の既存データを使用。新しい取得先は追加しない）が集計し、表に必要な値だけを渡す。
  - 事務所名は `/office/{officeKey}` へのリンク。取得に失敗したとき・該当 0 件のときは表を出さず、ページはエラーにしない。
- **登録者数の分布（AI-BM-20261228-3）**: `/ranking` の説明文（要約の `<p>`）の下、`OfficeSummaryTable` の前に、`components/RankingDistribution.tsx`（Server Component、props は `stats` と `dateLabel`）で h2 `登録者数の分布（{M}月{D}日時点）` を出す。日付はランキングの更新日（`loadRankingSummaryData().updatedYmd`）と同じ値で、取得できないときだけ当日（JST）を使う。
  - 文章 `登録者数の中央値は約{formatCompact}人です。上位10%の境目は約{formatCompact}人…` と、表（帯／人数／全体に占める割合%）、合計行（100.0%）を出す。帯は 100万人以上／50万〜100万人／10万〜50万人／1万〜10万人／1万人未満。
  - 集計は `lib/rankingStats.ts` の純粋関数 `computeSubscriberDistribution(counts)`。0 以下・非数は除外し、割合は最大剰余法で小数第 1 位に丸めて合計を必ず 100.0% にする。中央値は偶数件なら中央 2 件の平均、上位10%の境目は降順で `ceil(n×0.1)` 番目の値。`loadSubscriberDistribution()` が `getVTuberIndexRaw()` の既存データ（公式チャンネル除外）から作り、取得失敗・0 件のときは `null` を返して欄全体を出さない。新しいルート・取得先は追加しない。
- **AI-RF-20261230-2 実装済み（/ranking の title・description の日付表記とデータ更新日）**: `/ranking`（タブ指定なし）の title を `VTuber登録者数ランキング（YYYY/MM/DD時点）| Vちゃんねる`（`title.absolute`）、description を `YouTubeの登録者数・再生数ランキングと週間・月間の伸びを、YYYY年M月D日時点のデータで掲載。推しのVTuberの順位を確認できます。` にした。日付は `loadRankingSummaryData().updatedYmd` を使う。更新日が取得できないときは日付なしの従来文言にフォールバックし、エラーにはしない。
  - ページ上部の要約の `<p>` の直下に `データ更新日：YYYY年M月D日`（`text-xs text-zinc-500`）を 1 行で出す（更新日が取れないときは出さない）。`RankingGuide` の後ろの `更新日:` は別位置の補足として残している。

### 5.6 チャット（掲示板）
- 画面の構成（上から）: 注意事項（1 行）→ `いま話題のスレ`（配信ごとの話題スレ）→ `事務所の雑談`（事務所スレッドのタブ）→ 選んだスレッドの中身。選択は事務所スレッドか話題スレのどちらか 1 つ。
- **いま話題のスレ**（`ChatTopicList`、`/api/chat/topics` を 60 秒ごとに取得）:
  - カードは縦並び。サムネ（`w-28`）・タイトル 2 行・チャンネル名・`🔴 配信中`・`{件数} 件 · {相対時刻}`。最大 3 件を出し、残りは `もっと見る（+N）`。
  - 並びはライブ中が先、次に `lastUpdated` の新しい順。最後の書き込みから 48 時間を過ぎたスレは出さない。
  - 話題スレが 0 件なら、ライブ中で同時視聴者数の多い配信を最大 3 件「おすすめ」として出す（`スレを立てる`）。最初の投稿でスレが立つ。
  - 話題スレを開くと、先頭に配信ヘッダー（サムネ・タイトル・チャンネル名リンク・`🔴 配信中`・`ここで再生`）。お題チップと未読バッジは出さない。空状態は `まだ書き込みがありません` / `最初のひとことで、この配信のスレが立ちます`。
- スレッド一覧（見出し `事務所の雑談`）は事務所タブ。事務所ごとにスレッド（Firestore `threads`）。**フィルターに関係なく全スレッドを出す**。並びは、選択中チャンネルを含む事務所のスレッド（事務所順、タブ名の前に ★）→ 残り（`lastUpdated` の新しい順）。選択が空なら全件 `lastUpdated` の新しい順。そのうえで `postCount === 0` のスレッドは最後にまとめる（`postCount` は実数より小さいことがあるため、**非表示にはしない**）。
- タブは小さめのカード（スレッド名＋件数、未読 `+N` バッジ付き）。開いたスレッドは既読として未読数を更新する。タブ列の上は見出し `事務所の雑談` のみ（`投稿 N 件` の合計表示は出さない）。
- `📢 掲示板の注意事項` はスレッドタブとは分離した固定パネル。**初期状態は閉じた 1 行**で、`詳しく見る` / `折りたたむ` で開閉する。開くと利用上の注意・モデレーション方針を表示する。
- **並び順は新しい順**: 親コメントのまとまり（親＋返信）を、まとまり内の最大 `postNo` の降順に並べる（返信がつくと上に上がる）。まとまりの中の返信は古い順。末尾に `さらに古い投稿を読み込む`（`hasMore` の間だけ）。自分の投稿が成功したらリスト先頭へスクロールする。
- 投稿 1 件の表示: `No.N`・投稿者・時刻・`NEW`・`📰 Bot`（Bot 投稿）をメタ行に並べ（`No.N` はバッジにせず文字）、右端に文字だけの `返信` ボタン。本文内の `>>N` アンカーは対象レスへスクロール。返信アンカーを含む投稿は返信先プレビューを表示する。
- 返信は親コメントごとに束ね、左のコネクタ線付きインデントで表示する（`返信` バッジは付けない）。件数が多い場合は「返信をさらに表示」「返信を折りたたむ」で開閉できる。
- 絵文字リアクションは**出さない**（サーバー保存がなく件数も出ないため、2026-11-14 に廃止）。
- **お題チップ**: 投稿リストの上に `話題をえらんで書く` とお題チップ 3 つ。お題は `lib/chat.ts` の `CHAT_TOPICS`（10 個）から JST の日付で決まる 3 つ（日替わり・全員共通）。タップで 1 行の入力欄に `【お題】{お題} ` を入れてフォーカスする。
- **1 行の入力欄（`QuickComposer`）**: スレッドの中身の先頭（お題チップの上）に常に置く。
  - 1 行の入力欄（16px、`rounded-full`）＋右に丸い送信ボタン（`SendHorizontal`）。Enter で送信（日本語変換中は送信しない）。空なら送信ボタンは無効。
  - プレースホルダー: 事務所スレッドは `{スレッド名}の話ならなんでもOK（ひとことでも）`、話題スレは `この配信の感想をひとこと`。
  - 下に小さく `名前: {名前}`（タップで編集）と `長文で書く`（入力内容を持って投稿シートを開く）。名前は `localStorage` の `chat:author` に覚え、次回の初期値にする（入力欄・投稿シート共通）。
  - 送信の処理（NG ワード判定・API・エラー文言）は投稿シートと共用。成功したら入力欄を空にしてリスト先頭へスクロールする。
- `投稿する` FAB は目立つグラデーション表示。押すと 1 行の入力欄までスクロールしてフォーカスする。投稿シートは `返信` と `長文で書く` から開く。投稿シートは名前欄あり（空は `投稿内容を入力してください`）。
  - ボタンの行の上に、注意書きを 1 段落で出す: `誹謗中傷・個人情報の書き込みは禁止です。投稿前に利用規約（/terms へのリンク）をお読みください。`
  - ボタンの行は `キャンセル`（枠線付き）と `投稿する` の 2 つだけ。どちらも折り返さず（`whitespace-nowrap`）、高さ 44px 以上。
  - 名前欄・本文欄はスマホで 16px（`text-base md:text-sm`）。iOS Safari のフォーカス時の自動ズームを防ぐため。viewport の `maximum-scale` でズームを止めることはしない。
  - シートは `max-h-[100dvh]` で、はみ出す分はシート内で縦スクロールする（横スクロールは出さない）。下端は safe-area 分の余白を取る。
- **ディープリンク**: `/chat?channel={channelId}&draft={本文}`、`/chat?topic=v_{動画ID}&draft={本文}`。
  - `topic` があればその話題スレを開く（スレがまだなくても、動画が配信データにあれば空のスレとして開く）。`topic` は `channel` より優先する。
  - `channel` の所属事務所のスレッドを初期タブにする（なければ先頭スレッド）。
  - `draft`（100 字まで）があれば 1 行の入力欄の初期値にする（自動送信はしない）。初期値を入れたらクエリを消して `/chat` に戻す。`/chat` の canonical は `/chat`。
- **掲示板の外の入口**（すべて `rel="nofollow"` の `next/link`）:
  - VTuber 詳細ページ: `DetailView` の直後に `{事務所名}の掲示板` カードと `{VTuber名}さんについて書く` ボタン（`draft` = `{VTuber名}さん `）。対応スレッドがない事務所では出さない。
  - 配信中カード（`VideoCard` の `live` のみ）: カード下部に `この配信のスレ`（`/chat?topic=v_{動画ID}`）。※ TOPIC-3 の実装前は `感想を書く`（`channel` + `draft` = `「{タイトル先頭30字}」見てる！ `）。
- 空状態: `スレッドがありません` / `まだ投稿がありません` / `お題をえらんで、最初のひとことを書いてみよう`（＋お題チップ）。
- TOPIC-3 実装済み: 配信中カードの `この配信のスレ` は `/chat?topic=v_{動画ID}`（`channel` / `draft` なし、`rel="nofollow"` の `next/link`）。件数は出さない。旧 `感想を書く` は廃止。
- NG ワードは `lib/ngWords.ts`（`containsNgWord`）、お題は `lib/chat.ts`（`CHAT_TOPICS`・`pickTopics`）で管理する。どちらも React・ブラウザ API に依存せず、サーバーからも使える。`isHiddenPost`・`reportHref` は `components/ChatBoard.tsx` に置く。

### 5.7 イベントカレンダー
- `イベントカレンダー`。`table_calendar` 相当（日本語、2015〜2050）。イベントのある日にドット（最大 3、超過は `+N`）。
- `/events` は h1 直下に当日（JST）の要約文を置く。上部の別一覧は置かず、カレンダーの日付選択一覧（初期値は今日）をサーバーレンダリングして初期 HTML に含める。
- `EventCalendar` はマウント待ちの `読み込み中…` を返さず、サーバーから渡した JST の当日日付を初期選択にしてそのままカレンダー UI を表示する。
- 日付選択 → `yyyy年M月d日` 見出し＋イベント行（サムネ・名前・事務所・種別）。`channelId` がある行は行全体を `/vtuber/{channelId}` への内部リンクにし、`/events/{MM-DD}` への詳細リンクも表示する。
- 種別ラベル：周年 `N周年`（`createdAt` からの経過年数）、`誕生日`、未来日 `未来のイベント`、不明 `不明`。
- 日付選択のイベント一覧の下に `AffiliateLinks` を 1 つだけ表示する（見出し `お祝いグッズを探す`、キーワードは先頭イベントの `${name} グッズ`、0件日は非表示）。
- `/events/[date]`（`MM-DD`）は誕生日とデビュー記念日（周年）を分けて表示し、前日/翌日リンク、JSON-LD `ItemList`、一覧下の `AffiliateLinks` を出す。
  - title・OG title・h1 に入れる VTuber 名（最大 3 人）は、`lib/vtuberName.ts` の `displayVtuberName` で作った短い表示名にする（例:「沙花叉クロヱ」。チャンネル名「Chloe ch. 沙花叉クロヱ - holoX -」は使わない）（EVTTITLE-1）。
- 日付別ページの `title` / `description` は、その日の VTuber を登録者数の多い順で最大3人入れる（1人なら名前のみ、2人以上なら `名前1・名前2ほか`）。0人の日は従来の文言のまま。
- ページ末尾に「前後の日の誕生日・記念日」を出し、前後3日（計6日）の日付リンクと VTuber 名（最大5人＋`ほかN人`）を並べる。0人の日は `該当なし` のみ表示する。
- その日の誕生日・記念日が合計0人の日は `robots` を `noindex,follow` にし、`/sitemap.xml` の日付URLから除外する。イベント取得に失敗したときだけ、`/sitemap.xml` は従来どおり全日付を出す。
- **共有ボタン（AI-20261121-02）**: `/events/[date]` の見出しと要約文の下にも、5.4 と同じ `ShareButtons` を 1 つ置く。`url` は `SITE_URL` と `/events/{MM-DD}` から作る。`xText` は `{M}月{D}日が誕生日・デビュー記念日のVTuber（誕生日{n}人・周年{m}人） #VTuber`（0 人の日は括弧を省く）、`title` は `{M}月{D}日が誕生日・デビュー記念日のVTuber`。
- **月別ページの誕生日の多い日 TOP5（AI-BM-20261219-7）**: `/events/month/{1〜12}` の要約文の下、日ごとの一覧の上に、h2 `{M}月の誕生日の多い日 TOP5`・1 文の要約（`{M}月は合計N人が誕生日です。最も多いのは{M}月{D}日のN人です。`）・表（順位／日付／人数／日付ページ）を出す。
  - 集計は同ページで取得済みの日ごとのイベントのうち `eventType === "birthday"` の件数だけを使い、新しいデータ取得は追加しない。人数の多い順、同数なら日付の早い順で、人数 0 の日は出さない。誕生日が 0 人の月は節ごと出さない。
  - 日付と専用のリンク列は、どちらも既存の `/events/{MM-DD}` へリンクする。
- **月別ページの誕生日の多い日 TOP5（AI-BM-20261221-2）**: `/events/month/{1〜12}` の TOP5 表を `components/BirthdayTopDays.tsx`（Server Component、props は `month`・`items`・`total`）に切り出した。ページ内の集計は `lib/events.ts` の純粋関数 `summarizeBirthdayDays(days, limit)` に置き換えた（誕生日のみ集計・人数 0 の日は除外・人数の多い順で同数は日付の早い順・`total` は月全体の誕生日人数）。
  - 配置は要約文の下、日ごとの一覧の上。h2 `{M}月に誕生日の多い日 TOP5`、表の上に要約文 `{M}月生まれは{N}人。最も多いのは{M}月{D}日の{N}人です。`、列は 順位／日付（`{M}月{D}日`、`/events/{MM-DD}` へのリンク）／人数。誕生日のある日が 5 日未満の月は存在する日数分だけ表示し、誕生日が 0 人の月は節ごと出さない。新しいデータ取得は追加しない。

### 5.8 お気に入り
- `お気に入り`。`favorites`（videoID）を `allvideos.json` から引いて一覧。個別削除 `お気に入りから削除しますか？`／全削除 `お気に入りを全て削除しますか？`（`はい`/`いいえ`）。空: `お気に入りの動画はありません。`
- ヘッダーのお気に入りアイコンの件数バッジ（5.0）で、保存した件数をどのページからでも確認できる。追加・削除すると即座に増減し、0 件になるとバッジは消える。
- FAV-1 実装済み: localStorage に `favoriteVideos`（`Record<string, StreamCardVideo>`）を追加した。`favorites`（string[]）が並び順と件数の正で、`favoriteVideos` は表示用のスナップショット。
  - `useFavorites()` は `snapshots` を返し、`toggle(id, video?)` は追加時に `video` があれば保存する。外す・`remove`・`clear` では `favoriteVideos` からも消す。読み取りは `favorites` と同じ `useSyncExternalStore`・同じイベント（`vchannel:favorites` と `storage`）で、raw 文字列でキャッシュして同じ参照を返す。壊れた値は空として扱う。
  - `VideoCard` は `StreamCardVideo` のフィールドだけを保存し、古い視聴者数を出さないため `concurrentViewers` は保存しない。
  - `FavoritesList` は `ids` の順に、`/api/videos` の結果があればそれを、無ければ `snapshots[id]` を表示する。取得中・再取得中・API 失敗時も、前回の結果とスナップショットで表示を続ける。エラー文は全件出せないときだけ出す。
  - どちらにも無い ID が 1 件以上あるときは、一覧の上に `text-sm text-zinc-500` で「N 件の動画は情報を取得できませんでした（少し時間をおくと表示されます）」と、確認ダイアログ付きの「取得できない動画を削除」ボタンを出す。表示できる動画が 0 件でも出す。取得中は出さない。
  - `favoriteVideos` が無い既存の ID は、従来どおり API の結果で表示する。
- FAV-2 実装済み: 「お気に入り VTuber」の登録機能は作らず、お気に入りにした動画のチャンネルをお気に入り VTuber とみなす。
  - `useFavorites()` に `saveSnapshots(videos)` を追加した。`ids` に含まれ、まだ `favoriteVideos` に無い動画だけを追記する（既存の値は上書きしない。`concurrentViewers` は保存しない）。追記が 0 件なら書き込まず、イベントも出さない。
  - 読み取り専用フック `useFavoriteChannelIds(): Set<string>` を追加した。`ids` に含まれる ID の `favoriteVideos[id].channelId`（空文字は除く）の Set を返す。`useMemo` で `ids` と `snapshots` が変わったときだけ作り直し、マウント前は空の Set を返す。
  - `FavoritesList` は `/api/videos` の結果を受け取ったら `saveSnapshots(結果)` を呼ぶ。FAV-1 より前に登録したお気に入りも、一覧を一度開けばチャンネル情報が入る。
  - `NewsList` は `useFavoriteChannelIds()` の結果を `hasFavoriteVtuber` に渡す。`♥ お気に入り` チップは該当 1 件以上のときだけ出し、お気に入りをすべて削除すると消える。

### 5.9 事務所選択
- 初回の事務所選択画面は表示しない。フィルターから事務所・個別 VTuber を選択できる。

### 5.10 設定（Option）
`設定` / `Push通知`（Web 非表示）/ `お知らせ`（`noticeJson`、New バッジ）/ `このアプリについて`: `共有する`・`アプリ情報`・`利用規約`・`お問い合わせ`（メール）・`おすすめVtuber`（メール）。
- アプリ情報は長い静的ページ。利用規約は現行ほぼプレースホルダー（Next.js 版で正式文面を用意）。
- `プライバシーポリシー・広告について`（`/privacy`）へのリンクを置く（AFF-2）。
- アプリ版への案内（APPLINK-1）:
  - iOS 版の App Store ID は `1611900581`、URL は `https://apps.apple.com/jp/app/id1611900581`。
  - `app/layout.tsx` の `metadata.itunes` で、スマートアプリバナー（`apple-itunes-app`）を全ページに出す。
  - `/settings` の「アプリ情報」の直前に「アプリ版」セクションを置く。中身は説明文（プッシュ通知の訴求）と「App Store で見る」ボタン（`Smartphone` アイコン）。
- 問い合わせ先メールは `vchannel.com.info@gmail.com` を使用し、設定ページと `/privacy` で同じ宛先を表示する。

### 5.11 収益化（アフィリエイト）
- 提携状況（2026-11-23）: **もしも経由の楽天市場: 提携済み（p_id=54）/ もしも経由の Amazon: 申請中 / 楽天アフィリエイト（直接）: 利用中（ウィジェットだけ）**。
- アフィリエイトリンクは `lib/affiliate.ts` の関数だけで生成する（URL の手書き禁止）。
  - グッズ検索リンク（`AffiliateLinks`）はもしも経由にし、`buildMoshimoRakutenUrl(buildSearchUrl(keyword))` で作る。形式は `https://af.moshimo.com/af/c/click?a_id=5935190&p_id=54&pc_id=54&pl_id=616&url=<エンコードした楽天検索URL>`（どこでもリンク）（MOSHIMO-1）。
  - 楽天モーションウィジェットは楽天直接の ID を使う。ID は `NEXT_PUBLIC_RAKUTEN_AFFILIATE_ID` を優先し、未設定時は公開 ID `5964c172.78b60cce.5964c173.d6c6def5` を使う（`getRakutenAffiliateId`）。
- 共通表示は `AffiliateLinks`（`PR` バッジ付き、`rel="nofollow sponsored noopener"`、`referrerPolicy="no-referrer-when-downgrade"`、楽天ボタン1つ）を使う。インプレッション画像（もしもの `i.moshimo.com` を含む）は使わない。
- 設置箇所は VTuber 詳細（`登録者数の推移` と `最新動画` の間）とイベントカレンダー（日付選択のイベント一覧下）とする。
- 楽天モーションウィジェットは `RakutenMotionWidget` で表示し、楽天公式 `https://xml.affiliate.rakuten.co.jp/widget/js/rakuten_widget.js?20230106` を `<iframe srcDoc>` で隔離して描画する。`<base target="_blank">` を付け、リンクは新しいタブで開く。
- ウィジェットサイズは画面幅 640px 未満で `300x250`、640px 以上で `600x200`。`rakuten_size` も同じ値を使う。トップ `/` とランキング `/ranking` のページ下部に各1つ設置する。
- ウィジェットの商品設定は `rakuten_items="ranking"`、`rakuten_genreId="566382"`、`rakuten_recommend="off"`（おすすめ優先 off）を使う。
- ウィジェット枠にも `PR` バッジを表示する。
- `/privacy` は ASP 名を明記しない広告表記を掲載する。現行の掲載項目は「広告の掲載について」「アクセス解析（Vercel Analytics）」「ローカルストレージ」「お問い合わせ」「制定日（2026-11-09）」「改定日（2026-11-11）」。

### 5.12 管理画面 `/admin`（VTuber データ編集、2026-11-12 追加）

自動登録（2.3.1）で増える VTuber のデータを、運営者 1 人がブラウザから直せるようにする。一般ユーザー向けの画面ではない。
**実装・保守は Claude Code が担当し、タスクは `ADMIN_TASK.md` で管理する（`COPILOT_TASK.md` には載せない。Copilot は `/admin`・`/api/admin/*`・`components/admin/`・`lib/admin/`・`proxy.ts` を編集しない）。**

実装ファイル: `proxy.ts`（認証）, `lib/admin/`（`types.ts` 型と入力チェック / `auth.ts` Basic 認証 / `firebaseAdmin.ts` / `server.ts` API 共通処理）, `app/api/admin/**`, `app/admin/`（`layout.tsx` / `page.tsx`）, `components/admin/`（`AdminApp` / `OfficeBoard` / `EditPanel` / `PendingList` / `Toasts` / `api.ts`）。

#### アクセス制御・公開範囲
- `/admin` と `/api/admin/*` は `proxy.ts`（Next.js 16。旧 `middleware.ts`）で Basic 認証をかける。ID・パスワードは環境変数 `ADMIN_USER` / `ADMIN_PASSWORD`。**どちらかが未設定なら 404 を返す**（設定漏れで無防備に公開されないようにする）。
- 検索エンジンに出さない: `app/robots.ts` の `DISALLOW` に `/admin` を足し、`app/admin/layout.tsx` の metadata で `robots: { index: false, follow: false }`。sitemap に含めない。ヘッダー・BottomNav・サイドメニューからリンクしない。
- ルートレイアウトは全ページを AppShell で包むため、`app/admin/layout.tsx` は全画面の `fixed` レイヤー（`z-[60]`）で AppShell を覆って表示する（公開サイト側のファイルを変えないため）。
- `/api/admin/*` は proxy.ts に加えて各 Route Handler でも認証する（`withAdmin()`）。`FIREBASE_SERVICE_ACCOUNT` 未設定なら 503。
- PC での利用が前提（サイドバーは `lg` 以上で表示）。スマホでは編集パネルの「事務所」セレクトで同じ操作ができる。

#### 書き込み経路
- 正本は RTDB（`vtuber` / `office` / `officeMapping`）。RTDB は公開読み書き不可なので、Next.js の Route Handler（`/api/admin/*`、`runtime = "nodejs"`、`dynamic = "force-dynamic"`）から **firebase-admin** で読み書きする。
  - 認証情報: 環境変数 `FIREBASE_SERVICE_ACCOUNT`（サービスアカウント JSON を Base64 にした文字列。JSON そのままも可）。`FIREBASE_DATABASE_URL` で接続先を上書きできる。`databaseURL` は `https://vtuber-335811-default-rtdb.firebaseio.com`。
  - 初期化は `lib/admin/firebaseAdmin.ts` に置き、**呼ばれたときに初めて初期化する**（環境変数が無くても `npm run build` が通ること）。先頭に `import "server-only"`。
- 書き込みは必ず `update()` で、**変更したフィールドのパスだけ**送る（例 `vtuber/123/office`）。行ごと `set()` しない（24 時間ジョブが `thumbnailUrl` を、プロフィール補完ジョブが `birthday` / `debut` / `profileSource` を同じ行に書くため）。
- 変更のたびに `updateTime`（ISO 文字列）を更新し、`adminLog/{pushId}` に `{ at, action, key, channelId, before, after }` を残す（取り消し・調査用）。
- 公開サイトへの反映は既存ジョブまかせ: `officedataList.json` は 30 分ジョブ、`eventList.json` は `onVtuberWriteForEventList` → 10 分ジョブで作り直される。管理画面では保存後に「公開サイトへの反映は最大 30 分後」と表示する。
- 事務所を変えると 2.3.1 の「所属の学習」にも効く（登録済み VTuber の実際の `office` から Holodex org／group の対応を学ぶため）。手で直すほど自動登録の所属判定が良くなる。
- 注意: 手動 HTTP 関数 `addVtuberMetaBatch` は全員の `name` / `description` を YouTube の値で上書きする。管理画面で直した名前も戻るので、実行しないこと。

#### 画面構成
```
┌ VTuber 管理 [事務所ボード|保留中|除外済み]                                         [↻] ┐
├ [検索____] [すべて/自動登録のみ/未入力] 6/6人  (2人を選択中 ×)        [+ 事務所を追加] ┤
│ サイドバー（固定）   │ 事務所セクション（縦に並ぶ）                    │ 編集パネル      │
│  ホロライブ      82  │ ┌ ホロライブ hololive 82人 ✎ ────────────┐ │（右に固定・     │
│  にじさんじ     150  │ │ [card][card][card][card] …（自動折り返し） │ │  カードクリック │
│  Phase Connect ⚠  6  │ └──────────────────────────────┘ │  で開く）       │
│  個人           300  │ ┌ Phase Connect phase ⚠名前未確認 6人 ✎ ─┐ │                 │
│  未分類           1  │ │ [新人A 🤖 誕生日・デビューなし]           │ │                 │
└──────────────┴───────────────────────────┴────────┘
                         [ 新人A を Phase Connect → にじさんじ に移動しました  元に戻す ]
```
- **事務所の並び**: `office` ノードの順（表示名もメンバーもないゴミ行は出さない）→ `office` に無い `officeMapping` のキー → VTuber が使っているが未登録のキー（例 `.LIVE`）→ 最後に `personal`。`office` が空・未知の VTuber は「未分類」セクション（ドロップ先にはならない）。
- **サイドバー**: 全事務所の名前と人数（絞り込み中は `表示数/全体`）。クリックでそのセクションへ移動、**ドロップ先**にもなる（事務所が約 25 件あり、遠いセクションまでドラッグしなくて済むように）。上部の案内文はドラッグ中に「N人を移動先へドロップ」に変わる（高さ固定でリストがずれない）。
- **セクション見出し**: 表示名・キー・人数・✎（名前変更）。`vtuberDiscovery/offices/{key}.needsNameReview` が true なら ⚠「名前未確認」。メンバー 0 人の事務所は「ここにドロップして移動」の枠を出す。検索・絞り込みで 0 件になったセクションは隠す。
- **VTuber カード**: アイコン（`thumbnailUrl`）、名前、登録者数（`officedataList.json` を `channeID` で突き合わせ、無ければ `discovery.subscribersAtRegistration`）、バッジ。
  - 🤖 `registeredBy === "auto-discovery"`（自動登録）
  - 「公式」 `officeFlg === true`
  - 「誕生日なし」「デビュー日なし」 値が空のとき
  - カード内の並びは公開サイトと同じ（`officeFlg` を先頭、続いて `createdAt` 昇順）。並べ替え機能は作らない。
- **検索**: 名前・チャンネル ID・Twitter ID の部分一致。ヒットしたカードだけ残し、0 件の事務所カラムは隠す。
- **絞り込み**: すべて／自動登録のみ／未入力あり（誕生日またはデビュー日が空）。
- **ドラッグ＆ドロップで事務所変更**: カードを別の事務所セクション、またはサイドバーの事務所名へドロップすると、確認なしで即保存（楽観的更新）し、画面下にトースト「○○ を にじさんじ → ホロライブ に移動しました [元に戻す]」を 8 秒表示する。保存に失敗したら元のカラムへ戻してエラートーストを出す。
  - ドロップ先はハイライトする（セクションは青枠、サイドバーは青背景）。
  - 複数選択: カードの Shift / ⌘(Ctrl) クリックで複数選択し、選択中のカードをドラッグするとまとめて移動する（1 回の PATCH）。Esc で選択解除。「元に戻す」は各人の元の事務所へ戻す。
  - 実装は HTML5 Drag and Drop（ライブラリを追加しない）。タッチ端末では編集パネルの「事務所」セレクトで代替する。
- **編集パネル**（カードクリックで右側に開く。URL は `/admin?key=123` で、リロードしても同じ人が開く）

  | 項目 | フィールド | 入力 | 備考 |
  |---|---|---|---|
  | 名前 | `name` | テキスト | 必須 |
  | 事務所 | `office` | セレクト（`officeMapping` の表示名＋個人勢） | D&D と同じ処理 |
  | 事務所公式アカウント | `officeFlg` | チェック | |
  | Twitter ID | `twitterName` | テキスト | 先頭の `@` は取り除いて保存。他の VTuber と重複したら警告（保存は可） |
  | 誕生日 | `birthday` | `MM-DD` | 空・`-`（不明で確定）可。`MM/DD`・`M/D`・`M月D日` なども受け付けて `MM-DD` にそろえる（`eventList.js` の `normalizeBirthday` と同じ解釈） |
  | デビュー日 | `debut` | `YYYY/MM/DD` | 空可。`YYYY/M/D`・`YYYY-MM-DD` なども受け付けて `YYYY/MM/DD` にそろえる |
  | 概要 | `description` | テキストエリア | |
  | チャンネル ID | `channeID` | 表示のみ | YouTube へのリンク。変更不可 |
  | 登録情報 | `createdAt` / `registeredBy` / `discovery` / `profileSource` | 表示のみ | 自動登録の判定根拠を確認できるように |

  - 形式チェックは**編集した欄だけ**。既存データの旧形式（誕生日 `MM/DD` が約 170 件、デビュー日 `YYYY/M/D` が約 70 件。2026-11-12 時点）は保存を止めず、黄色で「旧形式です」と出すだけ（別の項目を直したいだけのときに邪魔しないため）。
  - 「保存」で差分のあるフィールドだけ送る。未保存の変更があるまま別のカードを開く・閉じる・ページを離れる場合は確認する。
  - 手で `birthday` / `debut` を変えたら、`profileSource.birthday` / `profileSource.debut` を `"manual"` にする。
  - 公開ページ `/vtuber/{channelId}` を新しいタブで開くリンクを置く。
- **削除（除外）**: 編集パネル下部の「この VTuber を削除」（赤、確認ダイアログで名前を入力させる）。`vtuber/{key}` を消し、同時に `vtuberDiscovery/excluded/{channelId}` に `{ name, at, reason }` を書く。**除外リストに入ったチャンネルは自動登録で再登録しない**（バックエンド側の対応が必要。2.3.1）。除外リストは画面の「除外済み」タブで一覧でき、「除外を解除」できる（解除しても再登録は翌日の自動登録まかせ）。削除の確認では名前の入力に加え、理由（任意）を残せる。
- **事務所の管理**: 見出しの ✎ で `officeMapping/{key}`（表示名）を変更。変更したら `vtuberDiscovery/offices/{key}/needsNameReview` を false にする。「事務所を追加」で `officeKey`（英数字・`-`・`_` のみ、既存と重複不可）と表示名を入力し、`office` の末尾と `officeMapping` に追加する。事務所の削除は作らない（メンバーを全員移せば公開サイトから消える）。
- **自動登録の保留候補**（タブ「保留中」）: `vtuberDiscovery/pending` を一覧表示（名前・登録者数・Holodex org・保留理由）。「登録する」で事務所（初期値は候補の `officeKey`）と公式アカウントかを選び、`vtuber/{次の数値キー}` に自動登録と同じ形の行を作る（`registeredBy: "admin"`、キーは `transaction` で確保）。登録済みのチャンネルなら 409。「却下」で除外リストに入れる。

#### API（すべて Basic 認証の内側）
| メソッド・パス | 内容 |
|---|---|
| `GET /api/admin/vtubers` | `{ vtubers: { [key]: VTuberRow }, offices: string[], officeMapping, officeReview: { [key]: boolean }, subscribers: { [channelId]: number } }` |
| `PATCH /api/admin/vtubers` | `{ changes: [{ key, fields: Partial<VTuberRow> }] }`。許可フィールドは上表の編集可能項目のみ（それ以外は 400）。1 回の `update()` で反映し、`adminLog` に記録 |
| `DELETE /api/admin/vtubers/[key]` | 削除＋除外リスト追加（body に `reason`） |
| `GET` / `DELETE /api/admin/excluded[/channelId]` | 除外リストの取得・解除 |
| `PATCH /api/admin/offices` | `{ key, name }` 表示名変更 |
| `POST /api/admin/offices` | `{ key, name }` 事務所追加 |
| `GET /api/admin/pending` / `POST /api/admin/pending/[channelId]` | 保留候補の取得・登録（body に `officeKey`, `action: "register" \| "reject"`） |

### 5.12.1 X 投稿案 `/admin/x`（2026-11-16 追加）

検索以外の流入口として、運営者が X に毎日 1〜3 件投稿するための文面を用意する。**X API は使わない**（2026 年 2 月から従量課金で、URL 付き投稿は 1 件約 0.20 ドルのため）。「X で投稿」ボタンで `https://x.com/intent/post?text=…` を開き、運営者が自分のアカウントで投稿する。

- 実装: `app/admin/x/page.tsx`（Server Component。`connection()` 後に `<Suspense>` 内で取得）、`lib/admin/xPosts.ts`（文面を作る純粋関数）、`components/admin/XPostCard.tsx`（編集・文字数・X で投稿・コピー）。`/admin` ヘッダーの「X 投稿案」ボタンから開く。認証は `proxy.ts`（`/admin/:path*`）。Firebase は使わないので `FIREBASE_SERVICE_ACCOUNT` が無くても動く。
- 日付: 既定は今日（JST）。`?date=MM-DD` で前後の日に切り替えられる（前日・翌日の矢印）。
- データ: `eventList.json`（その日の誕生日・周年）、`ranking_youtube`（登録者数）、`getGrowthData().week`（週間の急上昇）。どれかの取得に失敗しても、残りのデータで投稿案を出し、失敗したデータ名を表示する。
- 投稿案の種類（`buildXPostDrafts`）:
  | 種類 | 条件 | リンク先 |
  |---|---|---|
  | 誕生日まとめ | その日の誕生日が 1 人以上。名前は登録者数の多い順で最大 4 人＋「ほか N 人」 | `/events/MM-DD` |
  | デビュー記念日まとめ | 周年（1 周年以上）が 1 人以上 | `/events/MM-DD` |
  | 個別の誕生日 | 登録者 1 万人以上の誕生日の人、上位 3 人 | `/vtuber/{id}` |
  | 週間 急上昇 TOP5 | 週間の増加数上位 5 人 | `/ranking?tab=growth` |
  | 節目の突破 | 週間の増加で 10 万〜90 万（10 万刻み）、100 万〜500 万（50 万刻み）を超えた人、最大 5 人 | `/vtuber/{id}` |
- リンクには `utm_source=x&utm_medium=social` を付ける（Vercel Analytics の UTM で効果を測る。canonical があるので重複扱いにはならない）。
- 名前は `displayName()` で短くする: 【】〖〗『』[] の中を外し、「/」「Ch.」「Channel」で区切った部分のうち日本語を含む側を使い、「 - 事務所名」「日本語名の後ろのローマ字」「末尾のチャンネル」「末尾の hololive / にじさんじ」を外す。ハッシュタグは `#VTuber` と、空白・記号の無い名前だけ `#名前` を付ける。
- 文字数は X の数え方（日本語などは 2、URL は 23、上限 280）で表示し、超えたら「X で投稿」を押せなくする。

### 5.12.2 記事の自動作成：月報の編集部コメント（2026-11-21 追加）

`/reports/YYYY-MM` の「編集部コメント」（`content/reports/YYYY-MM.md`）を、毎月 1 日に Claude API で自動で書く。担当は Claude Code（`ADMIN_TASK.md` の CNT-1）。GitHub Copilot と自動開発パイプラインは触らない。

- 材料: `GET /api/admin/report-data?month=YYYY-MM`（Basic 認証。`checkAdminAuth` のみで Firebase は使わない）。ページと同じ `getMonthlyReport()` の結果と、前月分（`previous`、無ければ `null`）を返す。
- 生成: `scripts/content/write-monthly-report.mjs`。モデル `claude-opus-5-5`（effort `high`、拒否時は server-side fallback `"default"`）。400〜800 字・3〜5 段落・見出しなし。伸びた理由や配信内容は材料に無い限り推測しない。人気配信の材料は直近 1 週間の同接ランキングのうち当月分なので「月間最多」とは書かない。
- 検査（通らなければ 1 回だけ書き直させ、それでも駄目ならファイルを書かずに失敗）:
  - 本文の数字がすべて材料にあること。万・億・% は書いた桁での丸めを許す。31 以下の整数と年は常に可。差や合計など計算で作った数字は不可。
  - リンクは `/vtuber/{材料にある channelId}`、`/ranking`、`/reports/{当月}` のみ。
  - 本文 300〜1200 字（空白を除く）、`#` 見出しなし。
- 上書きの規則: ファイル先頭に `<!-- auto-generated: dataThrough=YYYY-MM-DD -->` を入れる（ページには表示されない）。既存ファイルは、この目印があり、かつ材料の `dataThrough` の方が新しいときだけ書き直す。人が直したら目印の行を消せば以後は上書きされない。`--force` で常に書き直す。
- 実行: `.github/workflows/monthly-report.yml`。毎月 1 日 10:00 JST に先月分。手動実行（`month`・`force` 指定可）もできる。ジョブ内でビルドしたサイトを `next start` で起動し、使い捨ての `ADMIN_USER` / `ADMIN_PASSWORD` で材料を取るので、Vercel の環境変数には依存しない。生成後に再ビルドで確認し、PR（`auto-monthly-report`）を作って自動マージする。必要な Secret は `ANTHROPIC_API_KEY` のみ。

### 5.12.3 記事の自動作成：週刊特集（2026-11-21 追加）

毎週月曜 10:00 JST に、サイトの集計データから特集記事を 1 本書いて `content/guide/{slug}.md`（カテゴリ `特集`）に保存する。担当は Claude Code（`ADMIN_TASK.md` の CNT-2）。AdSense・検索向けには「ランキング表の言い換え」ではなく、データから読める独自の切り口を持つ読み物にすることを品質の基準にする。書き手の名義は既存記事と同じ運営（JSON-LD の Organization）で、架空の人物の署名や体験談は付けない。

- テーマ（週番号で順に回す。手動実行で指定も可）:
  | theme | slug | 材料 |
  |---|---|---|
  | `growth` | `weekly-rising-YYYY-MM-DD` | 週間の増加数上位 6 と、登録者 1 万人以上での増加率上位 6。日ごとの登録者数、期間中の動画（タイトル・日付・再生数、各 3 本） |
  | `events` | `weekly-celebrations-YYYY-MM-DD` | 明日から 7 日間の誕生日・周年（日ごとの件数、登録者の多い順に 6 人、`/events/MM-DD`） |
  | `live` | `weekly-live-YYYY-MM-DD` | 直近 1 週間の最大同接の上位 15 本と、その事務所の内訳 |
- 材料: `GET /api/admin/feature-data?theme=…`（Basic 認証、`lib/admin/feature-data.ts`）。再生数は `normalizeVideo()` で落ちるので `allvideos.json` を直接読む。
- 生成（`scripts/content/write-weekly-feature.mjs`、共通部品は `scripts/content/lib.mjs`）: ① 下書き（文体の手本として既存記事 2 本の冒頭、リンクしてよい既存記事の slug、最近の特集タイトルを渡す）→ ② デスクの推敲（事実の照合と、生成文らしい癖の除去）→ ③ 機械の検査 → 通らなければ 1 回だけ直させ、それでも駄目なら保存しない。
- 検査: 数字が材料にあること（5.12.2 と同じ規則）、リンクは `/vtuber/{材料の channelId}`・`/ranking`・材料の `eventsPage`・`/guide/{既存 slug}` のみ、title 15〜45 字・description 50〜120 字・本文 1800〜4200 字、`##` 見出し 2〜5 個（「はじめに」「まとめ」等は不可、`#`・`###` 不可）、太字 4 か所まで、箇条書き 1 か所まで、絵文字なし、「！」は 3 つまで、使わない言い回し（「いかがでしたか」「目が離せません」「深掘り」など）なし、視聴体験・一人称の創作なし、「この記事では」で書き出さない。「」『』内（動画タイトルの引用）は言い回しの検査から外す。
- frontmatter はスクリプトが付ける: `publishedAt` は実行日、`category: 特集`、`relatedVtubers` は本文でリンクした channelId（最大 8）。同じ slug があれば何もしない（`--force` で書き直す）。
- 実行: `.github/workflows/weekly-feature.yml`。5.12.2 と同じくジョブ内でサイトを起動して材料を取り、記事を足して再ビルドしてから PR（`auto-weekly-feature`）を自動マージする。
- 既知の限界: 材料にある数字どうしの差がたまたま材料の別の値と一致すると、数字の検査を通ってしまう。


### 5.13 読みもの（特集・月間レポート）への導線（2026-11-21 追加）

これまで特集と月間レポートへのリンクは、フッターと、トップの配信一覧のさらに下にある「ガイド・特集」欄だけで、かなり下までスクロールしないと出てこなかった。週刊特集（5.12.3）と月報コメント（5.12.2）の自動作成が始まったので、ファーストビュー付近と、数字に興味がある人が集まるランキングから入れるようにする。

- 共通部品 `components/ReadingLinks.tsx`（Server Component。`"use client"` を付けない）。props は `variant: "card" | "chips"`。
  - 中身は 2 つのリンク:
    1. 最新の特集: `getAllGuides()`（`publishedAt` の新しい順）から `category === "特集"` の最初の 1 本。ラベル「最新の特集」、本文は記事タイトル、リンク先 `/guide/{slug}`、アイコン `Sparkles`。特集が 1 本もなければ、ラベル「ガイド・特集」、本文「VTuberの楽しみ方とデータの読み方」、リンク先 `/guide`、アイコン `BookOpen`。
    2. 月間レポート: `getCurrentReportContext()`（`lib/reports.ts`、`"use cache"` 済み。`cacheComponents` 有効のため `new Date()` を直接使わない）の `month` から、ラベル「月間レポート」、本文「{M}月のVTuber月間レポート」、リンク先 `/reports/{YYYY-MM}`、アイコン `BarChart3`。
  - `variant="card"`（トップ用）: `section`（`aria-label="読みもの"`）の中に、2 行を縦に並べた 1 枚のカード。各行は `<Link>` で行全体がタップ対象（`min-h-11`、`flex items-center gap-3`、左にアイコン、中央に小さいラベル（`text-xs text-zinc-500`）とタイトル（`text-sm font-medium`、`truncate` で 1 行）、右端に `ChevronRight`）。行の間は `divide-y`。カードは `rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900`。押した瞬間の反応は TAP-1 と同じ（`active:bg-zinc-50 dark:active:bg-zinc-800`、`transition`、`touch-manipulation`）。`sm` 以上では 2 行を横並び（`sm:grid sm:grid-cols-2 sm:divide-x sm:divide-y-0`）。
  - `variant="chips"`（ランキング用）: `nav`（`aria-label="読みもの"`）に、丸いチップ型のリンクを横に 2 つ（`flex flex-wrap gap-2`、各 `inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs`、アイコン 14px）。文言は短く「最新の特集」と「{M}月の月間レポート」だけ（記事タイトルは出さない）。表の位置を下げないよう 1 行に収める。
  - リンク名（スクリーンリーダー）はラベル＋タイトル。アイコンは `aria-hidden`。
- 置き場所:
  | ページ | 位置 | variant |
  |---|---|---|
  | `/`（トップ） | `<GrowthTop3>` の直後、配信セクション（`#streams`）の前。`mb-6` | `card` |
  | `/ranking` | 説明文（`summary` の `<p>`）の直後、`<RankingTabs>` の前。`mb-4` | `chips` |
  | `/settings` | `SettingsList` の「共有する」ボタンの前に「読みもの」欄 | 下記 |
- `/settings` の「読みもの」欄（`components/SettingsList.tsx` は Client Component なので `ReadingLinks` は使わず、固定のリンクを並べる）: 見出し「読みもの」、リンク 3 つ（`ガイド・特集` → `/guide`、`月間レポート` → `/reports`、`誕生日・周年カレンダー` → `/events`）。見た目は既存の `btn` と同じ枠のボタン型で、右端に `ChevronRight`。
- トップの既存「ガイド・特集」欄（配信の下）とフッターのリンクはそのまま残す。

---
- READ-3 実装済み: `/ranking` では説明文の `<p>`（下余白 `mb-2`）の直後に `<div className="mb-4"><ReadingLinks variant="chips" /></div>` を置く。`weekly` の成否に関わらず表示するため、ランキングの読み込み失敗時もチップは出る。表の開始位置の下がりを約 44px に抑えるため、説明文の下余白を `mb-4` から `mb-2` に縮めている。
- READ-4 実装済み: `/settings` の `SettingsList` の「共有する」ボタンの前に、`<section>` で見出し `<h2 className="text-sm font-bold">読みもの</h2>` と `next/link` の `<Link>` 3 つ（`ガイド・特集` → `/guide`、`月間レポート` → `/reports`、`誕生日・周年カレンダー` → `/events`）を置いた。各リンクは既存の `btn` と同じ見た目（`flex items-center justify-between`）で、右端に `ChevronRight`（`aria-hidden`）を付ける。`"use client"` のままでデータは使わない。
- **AI-RF-20261225-1 実装済み（トップの「データから探す」欄）**: `app/page.tsx` の `ReadingLinks`（`variant="card"`）の直後、`mb-6` の `<section aria-labelledby="home-data-explore-title">` に h2 `データから探す`（`text-base font-bold`）と 6 件のリンクカードを置いた。順序は 登録者の節目が近いVTuber(`/milestones`)・デビュー年から探す(`/debut`)・事務所から探す(`/office`)・誕生日・記念日カレンダー(`/events`)・月間レポート(`/reports`)・ガイド一覧(`/guide`)。各リンクに 20〜40 字程度の説明文を付ける。
  - すべて `next/link` の `<Link>`（HTML 上は `<a href>`）で、JavaScript なしでもクロールできる。`sm` 以上で 2 列、`lg` で 3 列、`min-h-11` のタップ領域。新しいデータ取得は追加しない。
  - `SiteFooter` には `/debut` と `/milestones` が既に載っているため変更していない。既存の読みもの欄・レポート抜粋・ガイド欄の順序と内容は変えていない。
- **AI-BM-20261228-1 実装済み（/guide の導線強化）**: `/guide` は h2 `まず読みたい注目ガイド`（`how-to-use`・`subscriber-ranking-guide`・`growth-ranking-guide` の 3 件を `GuideCard` で表示。存在しない slug は出さない）と、h2 `もっと読む` の 2 本立てにした。従来のカテゴリー別の見出しはやめた。
  - `もっと読む` の中に h3 `週刊特集`（`weekly-*` を更新日の新しい順で最大 8 件、各カードに日付と 1 行要約）と h3 `そのほかのガイド`（残りを更新日の新しい順。週刊特集の 9 件目以降もここに入れてリンクを残す）を置く。更新日は `updatedAt` があればそれ、無ければ `publishedAt`。
  - 並び替えと分類は `lib/guide.ts` の `getGuideIndexSections()`・`compareGuidesByRecency()`・`guideSortDate()` が行う。
  - ガイド詳細の末尾は、従来の `関連記事` を h2 `関連ガイド` に置き換えた。`getRelatedGuideLinks(slug)` が最大 4 件を返し、同じ週刊特集の種類（`weekly-rising-*` / `weekly-live-*` / `weekly-celebrations-*`）を優先し、足りなければ更新日の新しい順で補う（週刊特集でない記事は新しい順）。
  - リンクはすべて `next/link`（`<a href>`）。canonical・noindex の設定は変えていない。新しいページ・データ取得は追加していない。
- **AI-BM-20261228-2 実装済み（トップの「Vちゃんねるで読む、数字の動き」欄）**: `app/page.tsx` の配信セクション（`#streams`）の直後、`RakutenMotionWidget` の前に、`components/HomeDigest.tsx`（async Server Component、`<Suspense fallback={null}>` で包む）を置いた。h2 `Vちゃんねるで読む、数字の動き`、冒頭にデータの出どころ（YouTube の公開データ）と更新頻度（登録者数などは毎日・特集は毎週・月間レポートは毎月）を説明する 2 文、3 列カード（`md:grid-cols-3`）、4 つのテキストリンクの順。
  - カードは ①最新の月間レポート（`getReportMonths` の最新月を `getMonthlyReport` で取得。更新日は `dataThrough`、無ければ月初。今月は `集計途中` を併記）、②最新の週刊特集（`weekly-*` を `compareGuidesByRecency` で並べた先頭）、③「ランキングの読み方」ガイド（タイトルに `ランキングの読み方` を含む記事、無ければ slug `subscriber-ranking-guide`）。各カードにタイトル・更新日・約 60 字（超過は `…`）の説明文を出し、カード全体をタイトルリンクの `after:absolute after:inset-0` でタップ対象にする。
  - 取得に失敗した、または該当記事がないカードは出さない（空のカードは作らず、例外にもしない）。3 枚とも無ければカード領域を省き、冒頭の説明文とリンクだけを出す。
  - カード下のテキストリンクは `ランキング`（`/ranking`）・`デビュー年別`（`/debut`）・`もうすぐ節目の登録者数`（`/milestones`）・`事務所一覧`（`/office`）。すべて `next/link`。新しい外部データ取得は追加していない。
- **AI-RF-20261229-1 実装済み（トップの「今月の注目ページ」欄）**: `components/MonthlyHubLinks.tsx`（async Server Component）を追加し、`app/page.tsx` の `ReadingLinks`（`variant="card"`）の直後、「データから探す」欄の前に 1 回だけ置いた。h2 `今月の注目ページ` の下に 4 件のカードリンクを並べる。
  - 現在月は `getCurrentReportContext()`（`"use cache"`、JST）の `month` から求め、`n` を作る。リンクは `/events/month/{n}`（`{n}月生まれのVTuber一覧`）・`/debut`（`デビュー年別のVTuber`）・`/milestones`（`もうすぐ節目の登録者数`）・`/office`（`事務所から探す`）の順で、各リンクに説明文を付ける。
  - すべて `next/link` の `<Link>`（HTML 上は `<a href>`）。`sm` 以上で 2 列、`min-h-11` のタップ領域。新しいページ・データ取得は追加していない。
- **AI-RF-20261229-2 実装済み（/guide の更新日と並び順）**: `/guide` の各カード（注目・週刊特集・そのほか）に `更新日: YYYY年M月D日` を `<time dateTime>` で小さく表示する。日付は `updatedAt` があればそれ、無ければ `publishedAt`、どちらも無効なら日付だけ出さない（`components/GuideCard.tsx` の `getGuideDisplayDate()`）。`GuideCard` は任意 prop `dateMode="updated"` のときだけ公開日の代わりに更新日を出し、他ページの表示は従来どおり。
  - 各区分（注目・週刊特集・そのほか）の中を `compareGuidesByRecency` で更新日の新しい順に並べる。区分の分け方と noindex の扱いは変えない。
  - 一覧上部に `Vちゃんねるのデータをもとに、ランキングの見方・事務所・用語をまとめたガイドです。各記事の更新日を確認できます。` を置く。新しいページ・データ取得は追加していない。
- **AI-RF-20261231-2 実装済み（関連ページへの導線欄 `ExploreMore`）**: `components/ExploreMore.tsx`（Server Component、props は任意の `exclude: string[]`）が h2 `ほかのデータも見てみる` と 4 枚のカードを出す。順序は もうすぐ節目の登録者数(`/milestones`)・デビュー年から探す(`/debut`)・事務所から探す(`/office`)・イベントカレンダー（誕生日・周年）(`/events`)。各カードに 1 行の説明文を付け、`exclude` に含まれるパス（現在のページ自身）のカードは出さない。
  - すべて `next/link` の `<Link>`（HTML 上は `<a href>`）で、新しいデータ取得は追加しない。`/ranking`（`RankingSummary` の後・`RakutenMotionWidget` の前）・`/vtuber`（`VTuberDirectory` の後）・`/office`・`/guide` の本文下部、`DataSourceNote` の前に置く。
  - `/vtuber` は旧「あわせて見る」のチップ列（`/ranking`・`/office`・`/debut`・`/milestones`）を取り除き、この欄に置き換えた。`/ranking` の `ReadingLinks`（chips）は用途が違うため残している。
- **AI-RF-20270101-1 実装済み（/ranking の「今月生まれのVTuber」導線）**: `components/BirthdayMonthLink.tsx`（Server Component、props は `month`）を追加し、`/ranking` の `ReadingLinks`（chips）の直下、`RankingTabs` の前に 1 つ置いた。
  - リンクは `/events/month/{月}`、文言は `{月}月生まれのVTuber一覧`（`Cake` アイコン付き、`min-h-11`）。直下に `推しの誕生日をチェックできます。誕生日が近いVTuberの登録者数も確認できます。` を `text-xs text-zinc-500` で添える。
  - 月は `getRankingRenderTime()`（`"use cache"`）の時刻から JST で算出し、サーバーで描画する（クライアント JS は増やさない）。`month` が 1〜12 の整数でなければ何も出さない。
  - 新規ページ・新しいデータ取得は追加せず、`/events/month/{月}` の noindex 判定にも触れていない。

## 6. 非機能・移行時の注意

- **料金**：RTDB の公開読み取りは禁止（過去に無認証スキャンで課金急増）。データ取得は GCS 公開 JSON を使う。`/vtuber` 全体（約 780KB）を RTDB から読まない。
- **キャッシュ**：JSON は 1 時間程度の鮮度で十分（更新は定期バッチ）。`/api/streams` の配信中データ（`livevideoList.json`）は Web 側で毎回 GCS から `no-store` 取得し、`/api/streams` は `Cache-Control: no-store` を返してブラウザ・CDN のレスポンス再利用を避ける。`weeklyLiveViewRanking.json` は `revalidate: 60` のまま。
- `youtubeSubscriberCountTransitionList.json` は 2MB 超のため Next.js の fetch キャッシュに載せない（`revalidate: 0`）。ランキングの増減集計結果は `"use cache"`（1 時間）で保持する。※ 2026-11-22 からバックエンドがインデントなしで書くため約 0.93MB になる見込み（24 時間ジョブの次回実行後）。COST-8 で確認のうえ `revalidate: 3600` に戻す。
- **fetch キャッシュの実質上限は 1.5MB**：Next.js はレスポンス本文を base64 にして保存するため、2MB の上限は元のサイズで約 1.5MB に当たる（例: 1,939,680 バイトのファイルは 2,587,279 バイト扱いで `items over 2MB can not be cached` になった）。`curl --compressed … | wc -c` が 1,500,000 未満のファイルだけキャッシュに載せる。
- **GCS 転送量（2026-11-22 P0-COST）**：GCS からの外部転送は 1GB あたり約 17 円かかる。1.5MB を超える JSON を Web から読まない（fetch キャッシュに載らず、インスタンスごとに毎回ダウンロードされる）。大きなデータが必要になったら、バックエンドに用途別の小さいファイルを作ってもらう（2.1 の分割ファイル参照）。インスタンス内のメモリ保持（`memo`）で済ませない。
- **CORS**：GCS 公開 JSON はブラウザ直 fetch 可（`cors.json` 参照）。確認済みでなければ Next.js のサーバー側 fetch にする。
- **日時**：ISO8601(UTC) → `Asia/Tokyo` で表示・日付振り分け（今日/明日/明後日以降は JST 暦日で判定）。
- **型変換**：数値文字列（`concurrent_viewers`, `videoCount` 等）は数値化。キー名の揺れ（`videoID`/`videoId`, `channeID`/`channelId`/`youtubeChId`）に注意。
- **API キー**：YouTube API キー等を Next.js のクライアントに置かない（Cloud Functions 側にあり、再発行・環境変数化が未対応）。

### 6.1 SEO / AIO 方針（2026-11-09 策定）
- **入口ページはサーバーレンダリング必須**: `/vtuber/[channelId]`、`/vtuber`、`/events/[MM-DD]`、`/ranking`。
  - 主要テキスト（名前・数値・一覧）を初期 HTML に含める。
  - クライアント fetch だけで本文を描画しない。
  - `/events/[MM-DD]` は 366 日分をビルド時に固定生成せず、サーバーで日次キャッシュしながらオンデマンドで返す（ビルド時の過負荷回避）。
- `/vtuber/[channelId]` は `cacheLife("hours")` の 1 時間キャッシュで更新し、`notFound()` を返せることを前提にメタデータ・要約文・JSON-LD をサーバーで出力する。
- **ページごとに固有の title / description / canonical** を `generateMetadata` で出す。共通タイトルは禁止。
  - canonical は公開ページすべてに付ける（`/`、`/vtuber`、`/events`、`/news`、`/chat`、`/privacy` を含む）。`alternates.canonical` に相対パスを書き、`metadataBase`（`SITE_URL`）で絶対 URL にする。robots で disallow 済みの `/favorites`、`/settings` は対象外。
- **要約文（answer-first）**: 入口ページの h1 直下に、1〜2 文で「誰が・何人・いつ時点」を言い切る文を置く。AI 検索や強調スニペットに引用されやすくするため。日付は必ず明記する。
- **構造化データ**:
  - 詳細: `ProfilePage` + `Person`、`BreadcrumbList`
  - 一覧・ランキング・日付ページ: `ItemList`
  - サイト全体: `WebSite` / `Organization`（layout）
    - Organization に `logo`（`/logo.png`）と `sameAs`（iOS アプリ `https://apps.apple.com/jp/app/id1611900581`）、WebSite の `alternateName` に「ブイちゃんねる」を入れ、サイトとアプリを同じ「Vちゃんねる」と結びつける（BRAND-1）。
  - JSON-LD は `<` をエスケープして出力する。
- **内部リンク**: 詳細ページ同士（同じ事務所のメンバー）、日付ページの前日・翌日、一覧から詳細へ、をすべて `<Link>`（`<a href>`）でつなぐ。`onClick` だけの遷移にはしない。
- **sitemap**: 静的ページ＋全 VTuber 詳細＋日付ページ（366 URL）を載せる。
- **Vercel のビルド省略（2026-12-01）**:
  - `vercel.json` の `ignoreCommand` で、直前のコミットからの変更が「ルート直下の `*.md`」と「`.github/` 配下」だけのときは、ビルドを省略する。
  - `content/` 配下の記事（`*.md`）はサイトに出るので、ビルドする。
- **metadata の出力位置（SEO-META-1）**:
  - Googlebot には、title・description・canonical を必ず `<head>` に出す。
  - Next.js 16 は既定で Googlebot にストリーミング metadata（body に後から出す）を返し、Google は body 内の canonical を無視するため、`next.config.ts` の `htmlLimitedBots` に `Googlebot` を含める。
  - 一般のブラウザはストリーミングのままでよい。
- **robots**: AI クローラー（GPTBot / ClaudeBot / PerplexityBot 等）は許可を維持する。
  - `DISALLOW` は `/api/`・`/settings`・`/favorites`・`/admin`・`/chat?` の5つ。
  - `/chat?` は、下書き付きの掲示板 URL（`/chat?channel=…&draft=…`）にクロールの枠を使わせないための指定。`/chat` 本体はクロールを許可する（CRAWL-1）。
- **`/llms.txt`**: AI 向けのサイト案内として提供する。
  - `text/plain; charset=utf-8` を返し、主要ページ案内・データ出典/更新頻度・登録者数上位50人の詳細URLを含める。
- **VTuber 詳細ページの title・description の型（CTR-1）**: `app/vtuber/[channelId]/page.tsx` の `buildTitle` / `buildDescription` が作る。
  - title: `{表示名}の登録者数{・誕生日}{・デビュー日}｜{事務所}`（`｜` の後ろは事務所名。`個人` または空なら `個人勢VTuber`）。誕生日・デビュー日は値があるときだけ付ける。42 字を超える場合は `｜{事務所}` を外す。ルートの title テンプレートで ` | Vちゃんねる` が付く。
  - description: `{表示名}（{チャンネル名}）は{事務所}所属のVTuber。YouTube登録者数約{N}人（{日付}時点）、誕生日{M}月{D}日、デビュー日{Y}年{M}月{D}日。登録者数の推移や最新動画、関連VTuberをまとめています。` 個人は `…は個人勢のVTuber。`。表示名とチャンネル名が同じなら `（{チャンネル名}）` は省く。誕生日・デビュー日は値があるときだけ入れる。
  - 表示名（title・description・h1・JSON-LD の名前）は `lib/vtuberName.ts` の `displayVtuberName` で作る。ページ側に同名の関数を持たず、必ず import して使う。
- **`/news` は noindex（2026-12-01）**: `/news` は外部記事のリンク集のため、`app/news/page.tsx` の `metadata` に `robots: { index: false, follow: true }` を設定する（`title` と `alternates.canonical` は残す）。`/sitemap.xml` の静的ページと `/llms.txt` の主要ページからは外す。ナビ・トップなどの `/news` への内部リンクは残す。`app/robots.ts` では `/news` を Disallow にしない（noindex を Google に読ませるため）。
- **検索に見せるページの絞り込み（P0-QUALITY・2026-12-05）**: テンプレートの薄いページが sitemap の 98% を占め、検索の表示がほぼ 0 になったため、検索に見せるページを絞る。判定は `lib/seo-index.ts` にまとめる。ページ自体は消さず、noindex は `{ index: false, follow: true }` にする。
  - VTuber 詳細: 公式チャンネルを除いた登録者数の上位 `INDEXABLE_VTUBER_LIMIT`（100）人と `ALWAYS_INDEX_CHANNEL_IDS` だけを index・sitemap に載せる。判定の取得に失敗したときは noindex にしない。バックエンドの自動登録で人数が増えても、検索に見せる数は増やさない。
  - 誕生日・記念日（`/events/MM-DD`）: 日付ページは検索に出さない。`MIN_EVENT_COUNT_FOR_INDEX = Number.POSITIVE_INFINITY` にして、`/events/[date]` は常に `noindex,follow`、sitemap にも載せない。
  - 月ごとの一覧（`/events/month/1`〜`12`）: 月の誕生日・周年をまとめたページで、こちらを検索の入口にする。
  - 事務所ページ（`/office/{officeKey}`）: 公式チャンネルを除く所属人数が `MIN_OFFICE_MEMBERS_FOR_INDEX`（10）人以上のページだけを index・sitemap に載せる。10 人未満のページは表示は残し、`noindex,follow` にする。
  - 共有画像（`/vtuber/*/opengraph-image`）: `robots.txt` の Googlebot 専用グループで Disallow（Googlebot は `*` のグループを読まないので、共通の Disallow も同じグループに含める）。X などの共有カードには影響しない。
  - VTuber 詳細の「最新動画」欄は、動画データがないときは見出しごと出さない。動画データがあるときは、要約文の下に「直近30日間の動画・配信の本数と最新の 1 本」の段落をサーバーで描画する（`lib/vtuber-activity.ts`）。
- **QUAL-1 実装済み**: `lib/seo-index.ts` に `INDEXABLE_VTUBER_LIMIT`（300）・`ALWAYS_INDEX_CHANNEL_IDS`（上位 300 人に入らなくても検索に見せるチャンネル。PM が Search Console の実績を見て追加する）・`getIndexableVTuberIds()`（`"use cache"` + `cacheLife("days")`。`officeFlg !== true` を登録者数の降順に並べた先頭 300 件と `ALWAYS_INDEX_CHANNEL_IDS` の Set）を置いた。`/vtuber/[channelId]` の `generateMetadata` は、この Set に含まれないとき `robots: { index: false, follow: true }` を加える（title・description・canonical・openGraph・twitter は残す）。取得に失敗したときは `robots` を付けない。`app/sitemap.ts` の VTuber 詳細は、この Set に含まれる channelId だけを載せる。ページ本文・リンク・一覧・ランキングは変えない。
- **QUAL-2 実装済み**: `lib/seo-index.ts` に `MIN_EVENT_COUNT_FOR_INDEX`（3）と `isIndexableEventCount(count)`（`count >= 3`）を追加した。`/events/[date]` の `generateMetadata` は、取得に成功し（`loaded`）かつ `!isIndexableEventCount(events.length)` のとき `robots: { index: false, follow: true }` を付ける（取得失敗時は付けない）。`app/sitemap.ts` の `eventDateEntries()` は 3 人以上の日だけを載せ、取得失敗時のフォールバックは全日付ではなく `[...staticPages, ...guides]` のみを返す。ページ本文と前後の日付リンクは変えない。
- **QUAL-3 実装済み**: `app/robots.ts` の `rules` の先頭に Googlebot 専用グループ（`allow: "/"`、`disallow: [...DISALLOW, "/vtuber/*/opengraph-image"]`）を追加した。`*` グループと AI ボットのグループは変えず、`<meta property="og:image">` などのメタデータも変えない。X の Twitterbot などは共有画像を取得できるまま。
- **QUAL-5 実装済み（月ごとの一覧 `/events/month/1`〜`/events/month/12`）**: 日ごとの薄いページの代わりに、検索の入口として月単位の厚いページを置く。`app/events/month/[month]/page.tsx`（Server Component）は `month` が 1〜12 の整数（`01` などは不可）でなければ `notFound()`。`getCachedSortedEventsMapByDateSlug()` から `allDateSlugs()` のうち `MM-` で始まる日を順に取り出し、人がいる日だけを表示する（並びは登録者数順のまま）。
  - h1 は `{M}月が誕生日・デビュー記念日のVTuber一覧`、直下に要約文 `{M}月に誕生日を迎えるVTuberは{n}人、デビュー記念日を迎えるVTuberは{m}人です。`（月全体の合計）。日ごとに h2（`{M}月{D}日`、`/events/MM-DD` へのリンク）と、`displayVtuberName` の名前（`/vtuber/{channelId}` へのリンク）・事務所・`誕生日`/`周年` を並べる。下部に前月・翌月（12 月の次は 1 月）と 12 か月すべてへのリンクを置く。
  - `generateMetadata` の title は `{M}月が誕生日のVTuber一覧（{上位3人}ほか）`（登録者数順の上位 3 人）、description は要約文、canonical は `/events/month/{M}`。`GcsFetchError` のときは title だけ返し、本文に `読み込みに失敗しました` を出す。
  - 導線: `/sitemap.xml` に 12 ページ（`daily`・priority 0.6、取得失敗時のフォールバックにも含む）、`/events` のカレンダー下に `月ごとの一覧`、`/events/[date]` に `{M}月の一覧を見る` のリンクを置く。`loading.tsx` は `PageSkeleton`（`list`・`4xl`）。
- **OFFICE-1 実装済み（事務所ページ `/office/{officeKey}`）**: 事務所単位で探す検索（「にじさんじ 登録者数 ランキング」など）の入口。`lib/office-data.ts` の `getOffices()`（`"use cache"` + `cacheLife("hours")`）が `vtuberIndex.json` を `normalizeVTuber` で正規化し、`officeKey` が空でないものを `officeKey` でまとめる。公式チャンネル（`officeFlg`）はメンバーから除く。**メンバーが 5 人以上の事務所だけ**ページを作り、`totalSubscribers` の降順で返す。`getOfficeKeyByName(office)` は事務所名から `officeKey` を返す（なければ `null`）。
  - `app/office/[officeKey]/page.tsx`（Server Component）は、`getOffices()` にない `officeKey` を `notFound()` にする。h1 は `{name}所属VTuber一覧・登録者数ランキング`、直下に人数・登録者数の合計・上位 3 人（デビュー日がわかるメンバーがいれば最近デビューした人）の要約文を置く。表（`<table>`）は順位・名前（`/vtuber/{channelId}` へのリンク、アイコン付き）・登録者数・デビュー日（なければ `—`）で全メンバーを出す。下部に「ほかの事務所」として上位 20 件（自分以外）へのリンクを置く。パンくず（ホーム › VTuber › {name}）と `BreadcrumbList` の JSON-LD を出す。`loading.tsx` は `PageSkeleton`（`list`・`4xl`）。
  - `generateMetadata` の title は `{name}のVTuber登録者数ランキング（{人数}人）`、description は要約文の 1 文目、canonical は `/office/{officeKey}`。
  - `/sitemap.xml` に全事務所ページを `daily`・priority 0.6 で追加する（取得に失敗したときは入れない）。`/vtuber/[channelId]` では、要約文の下に `getOfficeKeyByName(detail.office)` が見つかったときだけ `{事務所名}のVTuber一覧` のリンクを出す。
- **SITE-404 実装済み（404 ページ）**: `app/not-found.tsx`（Server Component、データ取得・`"use cache"` なし）で日本語の 404 ページを出す。h1 `ページが見つかりませんでした`、説明 `URL が間違っているか、ページが削除された可能性があります。`、主要 6 ページ（`/`・`/ranking`・`/vtuber`・`/events`・`/reports`・`/guide`）への一言説明付きカード（`sm` 以上で 2 列）を置く。`metadata` は `title: "ページが見つかりません"`、`robots: { index: false, follow: true }`。HTTP ステータスは Next.js が 404 を返す。
- **OFFICE-2 実装済み（事務所一覧 `/office`）**: `app/office/page.tsx`（Server Component）が `getOffices()` の事務所を `totalSubscribers` の降順で並べる。各行は順位・事務所名（`/office/{officeKey}` へのリンク）・所属人数・合計登録者数（`formatCompact`）・登録者上位 3 人のアイコン。h1 は `VTuber事務所一覧（登録者数順）`、直下の要約文（事務所数・JST の今日の日付・所属 5 人以上が対象の旨）は `"use cache"` の関数内で日付を作る。title は `VTuber事務所一覧｜登録者数の合計ランキング`、description に事務所数を含め、canonical は `/office`。下部に `DataSourceNote`（`updatedAt` なし）と `ItemList` の JSON-LD を置く。取得に失敗したときは見出しとエラー文だけを出す。`loading.tsx` は `PageSkeleton`（`list`・`4xl`）。
  - `/sitemap.xml` の静的ページに `/office`（`daily`・priority 0.7）、フッターに `事務所一覧` のリンクを追加。`/office/[officeKey]` は、パンくずと BreadcrumbList の JSON-LD を `ホーム > 事務所一覧 > {事務所名}` にし、見出しの上に `← 事務所一覧`（`/office`）のリンクを置く。
- **DEBUT-1 実装済み（デビュー年別ページ `/debut` と `/debut/{year}`）**: 「2025年デビュー VTuber」のような検索の入口。`lib/debut-data.ts` の `getDebutYears()`（`"use cache"` + `cacheLife("hours")`）が `vtuberIndex.json` の `debut` から年ごとに `{ year, members }` を返す。公式チャンネル（`officeFlg`）・デビュー日不明（年を読めないもの）・2010 年より前・今年より後を除き、年は新しい順、メンバーは登録者数の降順。`MIN_DEBUT_MEMBERS_FOR_INDEX`（10）と `MIN_DEBUT_YEAR`（2010）を export する。
  - `/debut/{year}`: h1 `{year}年デビューのVTuber一覧（登録者数順）`、要約文（人数・JST の日付・1 位）、事務所別の人数上位 5、順位・アイコン・名前（`/vtuber/{channelId}`）・事務所・デビュー日・登録者数の表、前後の年（データのある年だけ）、`DataSourceNote`。年が 4 桁数字でない・データにない年は `notFound()`。人数が 10 人未満の年は `robots: { index: false, follow: true }`。title `{year}年デビューのVTuber一覧｜登録者数ランキング`、canonical `/debut/{year}`。`loading.tsx` は自前の簡易スケルトン。
  - `/debut`: 年ごとの `{year}年（N人）` リンクと上位 3 人の名前。
  - `/sitemap.xml` に `/debut` と、10 人以上の年の `/debut/{year}` を載せる（取得失敗時は年別ページを入れない）。`/vtuber/[channelId]` は、公式でなくデビュー年が 2010〜今年のときだけ、要約文の下と FAQ のデビュー日に `{year}年デビューのVTuber一覧へ` を出す（bundle の `detail.debut.year` と `currentYear` を使い、新しい取得は追加しない）。
- **MILE-1 実装済み（もうすぐ節目の登録者数 `/milestones`）**: `lib/milestone-data.ts` の `getUpcomingMilestones()`（`"use cache"` + `cacheLife("hours")`）が `getSubscriberTransitionList()` の直近 30 日と VTuber 一覧（公式チャンネルを除く）から `estimateMilestone` を計算し、予測が出たものを `{ channelId, name, thumbnail, office, current, milestone, remaining, dailyGain, days, eta, asOf }` で返す。`buildMilestoneGroups()` が 100 万人・50 万人・10 万人のグループにし、予測日が近い順に最大 20 人、`days` が 365 を超えるものは除く。
  - `app/milestones/page.tsx` は h1 `もうすぐ節目の登録者数に届くVTuber`、要約文（推移の最新日付時点）、グループごとの h2 `100万人まで あと少し` など、各行に名前（`/vtuber/{channelId}` へのリンク）・事務所・現在の登録者数・`あと {remaining} 人`・`{年}年{月}月ごろ（約{days}日後）`、注意書き `伸びが今のペースで続いた場合の目安です`、`DataSourceNote` を出す。title `もうすぐ登録者100万人・50万人・10万人のVTuber｜節目予測`、canonical `/milestones`。3 グループ合計 0 人（取得成功時）は `robots: { index: false, follow: true }`。`loading.tsx` は `PageSkeleton`（`list`・`4xl`）。
  - `/sitemap.xml` の静的ページに `/milestones`（`daily`・0.6）、フッターに `もうすぐ節目` のリンクを追加。
- **CRUMB-1 実装済み（誕生日・月間レポートのパンくず）**: `/events/[date]`・`/events/month/[month]`・`/reports/[month]` の h1 の上に、`/office/[officeKey]` と同じ見た目のパンくず（`nav aria-label="パンくず"`、`ホーム › 誕生日・周年カレンダー › 12月13日` / `ホーム › 誕生日・周年カレンダー › 12月` / `ホーム › 月間レポート › 2026年11月`）と、同じ内容の BreadcrumbList の JSON-LD を置いた。JSON-LD は既存の ItemList・Article とは別の `<script type="application/ld+json">` で、URL は `SITE_URL` から作る。noindex の判定は変えていない。
- **QUAL-6 実装済み**: `lib/seo-index.ts` の `MIN_EVENT_COUNT_FOR_INDEX` を 3 から 10 に変更した。QUAL-2 および「検索に見せるページの絞り込み」の記述にある「3 人以上」は、いずれも「10 人以上」に読み替える。`/events/[date]` の noindex 判定と `/sitemap.xml` の日付ページは `isIndexableEventCount` に従うため、10 人以上の日だけを index・sitemap に載せる（sitemap の `/events/{MM-DD}` は 30 前後になる）。10 人未満の日（例 `/events/12-19`）は削除せず、`robots: { index: false, follow: true }` のまま表示し、月ごとの一覧や前後の日付からのリンクも残す。
- **OFFICE-3 実装済み（事務所ページの上位 100 人表示と「個人勢」表記）**: `app/office/[officeKey]/page.tsx` は `OFFICE_MEMBER_LIST_LIMIT = 100` により、メンバー表を登録者数の上位 100 人までにする。101 人以上のときは表の下に `ほか {N} 人。すべてのメンバーは VTuber一覧（/vtuber） で探せます。` を出す。人数・合計登録者数・要約文・title の人数は全員で計算する。
  - 事務所名が `個人` のとき、画面表示（h1・title・description・パンくず・要約文・JSON-LD・「ほかの事務所」リンク・`/office` の一覧）は `個人勢` にする。title は `個人勢VTuberの登録者数ランキング（N人）`、h1 は `個人勢VTuber一覧・登録者数ランキング`。データの `office` の値と URL（`/office/personal`）は変えない。ほかの事務所の title・h1 は従来どおり。
  - 表示名の変換は `lib/office-data.ts` の `officeDisplayName(name)`（`個人` → `個人勢`）に一本化し、`/office` と `/office/[officeKey]` の両方から使う。`PERSONAL_OFFICE_NAME` も同ファイルから export する。
- **AI-RF-20261226-1 実装済み（/debut・/milestones の関連ページ導線）**: `app/debut/page.tsx` と `app/milestones/page.tsx` の本文末尾（`DataSourceNote` の直前）に h2 `関連ページ` と、1 行の説明文付きの `next/link` の `<Link>` を 4 件置いた。`/debut` は もうすぐ節目の登録者数(`/milestones`)・事務所から探す(`/office`)・誕生日・記念日カレンダー(`/events`)・VTuber一覧(`/vtuber`)、`/milestones` は デビュー年別VTuber一覧(`/debut`)・登録者数ランキング(`/ranking`)・事務所から探す(`/office`)・VTuber一覧(`/vtuber`) の順。データ取得に失敗した場合や 0 件の場合も表示する。トップの「データから探す」欄（AI-RF-20261225-1）に `/debut` と `/milestones` へのリンクが既にあるため、`app/page.tsx` は変更していない。新しいページ・データ取得は追加していない。
- **REVERT-1 実装済み**: `lib/seo-index.ts` の `MIN_EVENT_COUNT_FOR_INDEX` を 10 から 3 に戻した。QUAL-6 および本節にある「10 人以上」はすべて「3 人以上」に読み替える（QUAL-2 の記述が現行）。`/events/[date]` の noindex 判定と `/sitemap.xml` の日付ページは `isIndexableEventCount` に従うため、3 人以上の日だけを index・sitemap に載せる（sitemap の `/events/{MM-DD}` は 300 前後に戻る。`/events/11-25`・`/events/10-03` に noindex は付かない）。
- 2026-12-26: 検索の表示実績があったため 3 人に戻した。
- **PRUNE-1 実装済み**: `lib/seo-index.ts` の `INDEXABLE_VTUBER_LIMIT` を 300 から 100 に変更し、`MIN_EVENT_COUNT_FOR_INDEX` を `Number.POSITIVE_INFINITY` にした。これにより `/vtuber/{channelId}` は上位 100 人中心になり、`/events/[date]` は常に `robots: { index: false, follow: true }`、`/sitemap.xml` の `/events/{MM-DD}` も 0 件になる。`/events/month/{month}` は引き続き index の入口として残す。
- **PRUNE-2 実装済み**: `lib/seo-index.ts` に `MIN_OFFICE_MEMBERS_FOR_INDEX`（10）と `isIndexableOfficeMemberCount(count)` を追加した。`app/office/[officeKey]/page.tsx` の `generateMetadata` は表示人数（`office.members.length`、公式チャンネル除外）で判定し、10 人未満は `robots: { index: false, follow: true }` にする。`app/sitemap.ts` の事務所ページも同じ判定で 10 人未満を除外する。
- **AI-RF-20261230-1 実装済み（日付ページの index 判定の一本化）**: `lib/events.ts` に `isIndexableEventDate(誕生日人数, 周年人数)`（合計 `MIN_EVENT_DATE_TOTAL_FOR_INDEX` = 10 人以上のときだけ true）を追加した。`/events/[date]` の `generateMetadata` と `app/sitemap.ts` の日付ページはどちらもこの関数だけで判定する。
  - false の日付ページ（取得成功時）は `robots: { index: false, follow: true }` を返し、`/sitemap.xml` にも載せない。true の日付は従来どおり title・description・canonical を維持する。ページ本文は変えない。
  - 取得失敗時は `robots` を付けず、sitemap のフォールバックにも日付ページを含めない。これにより、QUAL-2・QUAL-6・REVERT-1・PRUNE-1 の日付ページの閾値（`isIndexableEventCount` / `MIN_EVENT_COUNT_FOR_INDEX`）は日付ページでは使わなくなった（`lib/seo-index.ts` には残る）。

### 6.2 画面遷移の体感速度（2026-11-14 策定）

- **方針**: タップしたら**まず遷移してから読み込む**。遷移先のデータ取得が終わるまで前の画面に留まる作りにしない。
- **原因（2026-11-14 調査）**: サーバーでデータを読むページ（`/`、`/vtuber`、`/vtuber/[channelId]`、`/ranking`、`/events`、`/events/[date]`、`/news`）に `loading.tsx` も `<Suspense>` も無く、ページ本体の先頭で `await` している。さらに複数ページが `export const instant = false` で即時遷移の検証を外している。このため、`cacheComponents` + `partialPrefetching` を有効にしていても先読みできる App Shell が空で、クライアント遷移はサーバーの描画が終わるまで止まる（キャッシュが温まった 2 回目以降だけ速い）。
- **ルール**:
  - サーバーでデータを読むルートには `loading.tsx` を置き、共通スケルトン（`components/PageSkeleton.tsx`）を返す。`PageSkeleton` は Server Component で、`variant` は `"list"`（行の並び）/ `"grid"`（カードの並び）/ `"detail"`（アバター＋見出し＋本文）、`maxWidth` は `"4xl"` / `"6xl"`（省略時 `"6xl"`）を指定する。スケルトンは遷移先の大まかな形に合わせ、読み込み後のレイアウトずれを小さくする。
  - スケルトンの variant: `/`・`/news`・`/events/[date]`・`/ranking` は `list`、`/vtuber`・`/events` は `grid`、`/vtuber/[channelId]` は `detail`。イベント系と VTuber 詳細は実ページに合わせて `maxWidth="4xl"` を指定する。
  - 新しいサーバーページを追加するときも、`loading.tsx` か `<Suspense>` を必ず用意する。`instant = false` は「即時表示がどうしても不可能」な場合に理由をコメントで残したうえでのみ使う。
  - 下部ナビ・ヘッダーのリンクは、押した直後から押下中の表示（`useLinkStatus`）を出す。
  - `next dev` は先読みしないため、体感の確認は `npm run build && npm start` か Vercel のプレビューで行う。
- **SEO**: `loading.tsx` を置いてもページ本文は同じ HTML レスポンス内にストリーミングで出る（JSON-LD・内部リンクも含む）。`generateMetadata` は変更しない。

### 6.2 AdSense 審査対応の方針（2026-11-17 策定）
- 問い合わせ先は `vchannel.com.info@gmail.com`、運営者名は「Vちゃんねる運営事務局」。どちらも `lib/site.ts` の定数だけを参照する（直書き禁止）。個人名・住所は載せない。
- 全ページ共通のフッターから、`/about`・`/contact`・`/terms`・`/privacy`・`/guide` に必ずリンクする（`/admin` 配下は表示しない）。
- フッターには「© 2026 Vちゃんねる」と非公式ファンサイトの注記を表示し、モバイルでは固定 `BottomNav` に隠れない下余白を確保する。
- `/about`（このサイトについて）はサーバーレンダリングで、`generateMetadata`（title/description/canonical）を設定する。本文は「Vちゃんねるとは」「掲載データについて」「運営者」「免責事項・権利について」「広告について」の5見出しを持ち、`AboutPage` と `Organization` の JSON-LD を出力する。
- `/contact`（お問い合わせ）はサーバーレンダリングで、フォームではなく `mailto:` の件名付きリンクを5種類（修正依頼、削除依頼、掲示板通報、広告・提携、その他）表示する。連絡先メールアドレスは本文にテキスト表示し、返信遅延・取次不可の注意書きを併記する。
- `/terms`（利用規約）はサーバーレンダリングで、見出し「適用」「掲示板の利用について」「免責事項」「著作権」「規約の変更」「お問い合わせ」「制定日（2026-11-17）」を掲載する。掲示板の投稿モーダルでは投稿ボタン付近に「投稿前に利用規約をお読みください」リンクを表示する。
- 独自の文章コンテンツは 2 種類で作る。
  - `/guide`: 人が書く Markdown 記事（`content/guide/*.md`）。
  - `/reports/{YYYY-MM}`: 登録者推移・配信・イベントのデータから文章を組み立てる月間レポート。今月は集計途中と明記し、データがある過去月だけ公開する。登録者 TOP10 は月初前と対象月内のスナップショットを比較し、月初前の基準値が 7 日以上離れている場合は除外する。事務所別 TOP5 はその増加数を合算する。
  - 同時視聴者数 TOP10 は週間ランキングに残っている対象月のデータだけを使い、月内の誕生日・デビュー記念日は人数と登録者数上位 10 人を表示する。月単位の配信データが無い過去月は配信セクションを省略する。
  - 任意で `content/reports/{YYYY-MM}.md` に Markdown の編集部コメントを追加できる。`/reports`、記事、sitemap は利用可能な月を推移データから自動生成し、フッターと `/guide` から一覧へリンクする。
- ガイド記事の追加手順:
  1. `content/guide/{slug}.md` を作成する。slug は小文字英数字とハイフンを使い、ファイル名をそのまま `/guide/{slug}` の URL にする。
  2. YAML frontmatter に `title`、`description`、`publishedAt`（`YYYY-MM-DD`）、`category`（`特集` / `事務所紹介` / `データ解説` / `使い方・入門`。`特集` は 5.12.3 の自動作成用で、`/guide` の一番上に出る）を記載する。更新した場合は `updatedAt`、VTuber 詳細カードを出す場合は `relatedVtubers` に channelId の配列を任意で追加する。
  3. frontmatter の後に本文を Markdown で記述する。記事一覧・トップページ新着 3 件・静的詳細ページ・sitemap は `lib/guide.ts` がファイル一覧から自動生成するため、ルートやコードの追加は不要。日付・カテゴリ等の不正な frontmatter はビルド時にエラーになる。
- **ガイド・レポートのカードのタップ（2026-11-20 追加・TAP-1）**:
  - `GuideCard` はカード全体をタップ対象にする。`<article>` に `relative`、タイトルの `<Link>` に `after:absolute after:inset-0 after:content-['']`（カード全体に広がるリンク）を付ける。見出し構造（`<h3>` 内のリンク）とリンクの文言はタイトルのまま変えない。カード内に別のリンクは置かない。
  - カードの右下に `読む` ＋ lucide `ChevronRight`（`text-sm text-blue-700`）を置き、押せることを見た目で示す。
  - 押した瞬間の反応: `active:scale-[0.99] active:bg-zinc-50`（ダーク: `active:bg-zinc-800`）、`transition`、`touch-manipulation`。ホバーは `hover:border-blue-400`。
  - 遷移待ちの表示: リンクの中に置いた `CardLinkStatus`（Client Component、`useLinkStatus`）で、`pending` の間は `読む →` を lucide `Loader2` の `animate-spin` ＋ `読み込み中` に替え、カードを `opacity-70` にする（`LinkPendingIndicator` と同じく 100ms 遅らせ、速い遷移ではちらつかせない）。表示文言は `aria-hidden` にしてリンク名へ混ぜない。
  - キーボードフォーカス時は、カード全体に見える `focus-visible` の枠を `after:` 側で表示する。
  - `/reports` の月カードも同じ「押した瞬間の反応」と「遷移待ちの表示」にそろえる（カード全体がリンクなのは現状どおり）。
  - 遷移先の読み込み中表示: `app/guide/loading.tsx`（`list`、`4xl`）、`app/guide/[slug]/loading.tsx`（`detail`。記事は `max-w-3xl` なので `PageSkeleton` の `maxWidth` に `3xl` を追加して使う）、`app/reports/[month]/loading.tsx`（`detail`、`4xl`）。押したらすぐ画面が切り替わり、骨組みが出てから本文が入る。
- 掲示板は NG ワードで投稿・表示を制限し、通報リンクを付ける。掲示板には広告を置かない。
- AdSense 審査用のサイト確認は実装済み（ADS-9）。`app/layout.tsx` の共通 `metadata.other["google-adsense-account"]` と `public/ads.txt` を維持する。
- AdSense の広告スクリプト（`adsbygoogle.js`）と広告枠は、審査合格後に ADS-10 で導入する。
- 過去の月は `content/reports/YYYY-MM.json` の保存データで表示する。推移データは 30 日分しか残らないため。
  - `getMonthlyReport` は `month < asOfMonth` かつ JSON があれば計算せずその内容を返す（`isCurrentMonth: false`、`dataFrom` が無ければ `null`）。JSON が壊れていれば計算する。
  - `getReportMonths` は今月と `content/reports/*.json` がある月だけを返す。データのない過去の月は一覧・sitemap に出ず、URL は 404 になる。
  - `MonthlyReport.dataFrom`（YYYY-MM-DD）を追加し、ページでは `集計期間：M月D日〜M月D日` と表示する（`dataFrom` と `dataThrough` のどちらかが `null` なら表示しない）。
  - `buildCalendarMonthGrowth` は、月初より前の点がないチャンネルはその月の最初の点を基準にする（月内に 2 点以上必要）。`from` は月初より前の基準を使ったチャンネルがあれば月初、なければ実際に使った基準のうち最も早い日付。`MAX_MONTH_BASELINE_GAP_DAYS` の判定は月初より前の基準を使うときだけ行う。
- POLICY-1 実装済み: `/editorial-policy`（編集方針・データについて）を `app/editorial-policy/page.tsx`（Server Component、データ取得なし）で追加した。h1 `編集方針・データについて`、h2 は `データの出どころ` / `更新のタイミング` / `掲載する VTuber` / `記事・レポートについて` / `誤りを見つけたら` / `広告・アフィリエイトについて`。`metadata` の title は `編集方針・データについて`、canonical は `/editorial-policy`。`/about` の「掲載データについて」と `components/SiteFooter.tsx`（`編集方針`）からリンクし、`app/sitemap.ts` の `PAGES` に `monthly`・0.4 で追加した。
- **GUIDE-2 実装済み（ガイド記事の目次・関連記事・執筆者）**: `lib/guide.ts` に `extractHeadings(body)`（`## ` 見出しを `{ id, text }[]` で返す。コードブロック内は無視。id は NFKC・小文字化・空白→`-`・文字/数字/`-` 以外を除去し、重複は `-2` 以降、空なら `section-N`）と `getRelatedGuides(slug)`（同じカテゴリー優先・新しい順・最大 3 件、足りなければ他カテゴリーで補う）を追加し、本文 HTML の h2 には同じ id を付ける（`Guide.headings` を追加）。`components/GuideToc.tsx` は見出し 3 つ以上のときだけ `<nav aria-label="目次">` を出す。記事ページは本文の前に目次、本文の後に h2 `関連記事`（`GuideCard` 3 件）と `月間レポート`（`/reports`）・`ガイド一覧`（`/guide`）のリンク、最後に `執筆：Vちゃんねる編集部` の欄（`/about`・`/editorial-policy` へのリンク付き）を置く。
- **AI-RF-20261224-1 実装済み（フッターの「データから探す」）**: `components/SiteFooter.tsx` の既存フッターリンク群の上に、h2 `データから探す` と 8 リンクのグリッド（スマホ 2 列・PC 4 列、`text-xs`）を追加した。順序は ランキング(`/ranking`)・VTuber一覧(`/vtuber`)・事務所一覧(`/office`)・デビュー年別(`/debut`)・もうすぐ節目の登録者数(`/milestones`)・誕生日・記念日カレンダー(`/events`)・月間レポート(`/reports`)・ガイド(`/guide`)。すべて `next/link` の `<Link>`（HTML 上は `<a href>`）で JS なしでも出力される。`/admin` 配下と noindex の `/news` は含めない。既存の運営者情報・お問い合わせ・利用規約・プライバシー・編集方針などのリンクは残している。
- **AI-RF-20261226-2 実装済み（ガイド・月報の最終更新日と出どころ）**: `/guide/[slug]` の h1 直下に `最終更新: YYYY年M月D日` を出す（`updatedAt` があればそれ、無ければ `publishedAt`。日付が不正なら出さない）。`/reports/[month]` も h1 直下に同形式で出す（集計最終日 `dataThrough`、無ければ月初）。Article の JSON-LD `dateModified` は表示と同じ日付にそろえる（日付が取れなければ省く）。
  - どちらも本文（article）末尾に、`DataSourceNote` の `variant="source"` で `データの出どころ` の小さな枠を置く。文言は「YouTube Data APIで取得した登録者数・再生数、公開されている配信予定・プロフィール情報をもとに、Vちゃんねるが集計しています。」で、末尾に `編集方針`（`/editorial-policy`）へのリンクを付ける。
  - `DataSourceNote` は `variant`（既定 `default`＝従来の「データについて」）を追加し、日付整形関数 `formatUpdatedAt` を export した。既存の使用箇所の表示は変わらない。
- **PRUNE-3 実装済み（ガイドの noindex）**: ガイド記事の frontmatter に `noindex: true` を任意で書ける。`lib/guide.ts` の `Guide` 型に `noindex?: boolean` を追加し、値が真偽値 `true` のときだけ `true` にする（それ以外の値はエラーにせず無視）。
  - `/guide/[slug]` の `generateMetadata` は `noindex` が `true` の記事に `robots: { index: false, follow: true }` を返す（title・description・canonical・openGraph・twitter は残す）。
  - `app/sitemap.ts` のガイド出力から `noindex` の記事を除く。`/guide` の一覧・関連ガイド・トップの新着には従来どおり表示する。どの記事に付けるかは PM が決め、`content/guide/` はこのタスクでは変更していない。

## 7. SPEC.md との差異（コード基準）
1. 下部ナビは 4 項目（ランキングは画面内タブバー）。SPEC.md は 5 タブ。
2. 過去アーカイブの「30 日以内」制限はコードに無い（今日より前すべて）。
3. 利用規約はプレースホルダー、全画面プレーヤーも最小実装。
4. バナー広告は未確認。実際はネイティブ広告＋タブ切替時のインタースティシャル（ネイティブのみ）。
5. `TabContent.dart` / `ThreadDetailPage.dart` は空ファイル。掲示板は `ThreadListPage.dart` に集約。
6. Analytics の `logEvent` 呼び出しなし。FCM トピック購読なし（通知はローカルスケジュール中心）。

## 8. 主な参照ソース
`lib/googleCloudFunctions.dart`（取得・キャッシュ）, `lib/common.dart`（共通処理・広告・Remote Config）, `lib/main.dart`（シェル・起動）, `lib/videoDistribution/*`, `lib/vtuberList.dart`, `lib/ranking.dart`, `lib/news/news.dart`, `lib/Chat/ThreadListPage.dart`, `lib/eventCalendar.dart`, `lib/sideMenu.dart`, `lib/favorite_screen.dart`, `lib/onboarding/office_selection_page.dart`, `lib/option/*`

## 9. 未確認事項（Next.js 着手前に確認）
- Firestore の本番ルール／Bot 投稿の判別フィールド名／`threads` の他フィールド。
- `rankingTwitterData.json` の UI 利用有無。
- GCS 公開 JSON の CORS 設定と実際の更新頻度。
- 現ライブ判定の厳密条件（`livevideoList.json` 生成側 `scheduledLiveDataUpdate` を参照）。
