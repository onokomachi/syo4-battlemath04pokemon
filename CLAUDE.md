# SANMON:04 — 作業メモ

小4算数(全14単元・151サブトピック・3,341問)の学習ゲーム。
このファイルは「毎回ゼロから調べ直さなくていいように」の申し送り。

## スタック(まちがえやすい)

**Vite 6 + React 19 + TypeScript + Tailwind 3 + Zustand 5。Next.js ではない。**
3Dは react-three-fiber v9 / drei v10 / three 0.180。バックエンドは 学級ポータル（Supabase）。

- Tailwind の設定は `tailwind.config.js`、**グローバルCSSは `index.html` の `<style>` に直接書いてある**
  (`.btn-tactical` `.hud-panel` `.text-hologram` `.corner-accent` `.adventure-cta` など)。
  CSSファイルを探しても見つからないので注意。
- ぼうけんモードは動的インポートで分割している(初期読み込みを遅くしないため)。
- `vercel.json` で `/assets/` の**直下だけ**を1年キャッシュ（ビルドが作るファイルで、名前に版が入るので安全。2026-11-11）。
  `public/assets/adventure/`（モンスターの絵・曲など、版の入らない名前）は対象外（`/assets/([^/]+)`）。2026-11-11 の数時間だけ `/assets/(.*)` で全部を1年キャッシュにしていたので、
  **その日に開いた端末は、絵や曲を最長1年 古いまま持っている。絵・曲を描きかえるときは同じ名前で上書きせず、新しい名前で足す**（`legacyDex` の番号の絵を差しかえるなら、読みこむ側で `?v=2` などを付ける）。Google Fonts は使っているものだけ読む（Inter・JetBrains Mono・Orbitron。使っていない Cinzel Decorative は外した）。

```bash
npm run dev      # 開発サーバ
npx tsc --noEmit # 型チェック(コミット前に必ず)
npm run build    # 本番ビルド(コミット前に必ず)
```

## 触る前に読むもの（くわしいきまりは docs にある）

このファイルには「必ず守ること」だけを書く。数・経緯・先生と決めた日付は docs にある。
**下の表の場所を触るときは、先にその docs を読む**（読まずに数を変えると、サーバ・kit・子どもの画面とずれる）。

| 触るところ | 先に読む |
|---|---|
| 名乗り・記録の送信・おためし・デモ・体験版・モードの開け閉め・平日モード・番号ごとの停止（`services/portal.ts`・`saveProfile.ts`・`useSanmonPortal`・`App.tsx` のモード） | `docs/PORTAL.md` |
| スタミナ・町の解放・バトル1回の数・スタミナ道場（kit の `sanmonBattleCost`・`PortalStatusBar`・`MapScreen`・`DojoScreen`・`services/dojo.ts`・サーバの `_sanmon_*`） | `docs/STAMINA.md` |
| ぼうけんのバトル・敵のレベル・伝説・アビリティ・制限時間・育ち方・ごほうび・アイテム・ガチャ（`AdventureMode`・`BattleScreen`・`data/adventure/`・`store/adventureStore.ts`） | `docs/BATTLE.md` |
| モンスター対戦・クラス対戦（`data/partyDuel.ts`・`components/duel/`・サーバの `_pduel_*`・`sanmon_pduel_*`） | `docs/DUEL.md` |
| 単元アプリの問題の写し・図鑑番号・けいさんらん（`apps/`・`data/appRounds.ts`・`legacyDex.ts`・`ProblemScratch.tsx`） | `docs/APP_ROUNDS.md` |
| 絵と曲を端末に残す Service Worker（`public/sw.js`）・絵や曲の差しかえ | `docs/OFFLINE_ASSETS.md` |
| ぼうけんの全体設計・ゲーム要素 | `docs/ADVENTURE.md`・`docs/DESIGN.md`・`docs/GAME_ELEMENTS_PROPOSAL.md` |

**新しく決めたことは、上の表の docs に書く。** ここに足すのは「守らないと壊れる」1行だけにする（このファイルは毎回のセッションで全部読まれるため）。

## 必ず守ること

- **Firebase は使わない。** 学級ポータル（Supabase）と端末内保存で動く。
- **町の解放とスタミナは kit（`learning-app-kit/sanmon`）とサーバが決める。ここで独自に判定しない。** バトル1回の数もサーバが決める（送った数は使われない）。
- **ぼうけんのバトルは、必ず `AdventureMode` の `startBattle` を通す**（スタミナの関門）。`setBattle({...})` を直接呼ばない。
- **ナンバリオン GOD（祠の ナンバリオンは かならず GOD）の 数・町の表・変身の段は `data/adventure/legendGod.ts` の 1か所（✦の ばいりつだけ `godMark.ts`。本体の読みこみを 重くしないため）。** GOD は HELL の ばいりつと かさねない（✦GOD 1.2倍が おきかえ＝`abilities.ts` の `markMult`）・まけたら その日は 日本時間で おしまい（`godTryDate`。たたかいが はじまった ときに 入れる）・新しい 通信は 足さない・問題は 単元アプリの いちばん むずかしい レベル＋まちがいさがし（`apps/` は 手で直さない）。数を かえたら `node scripts/verify-god.mjs`・`sim-god.mjs`（`npm run check` に 入っている）。`docs/BATTLE.md`。
- **祠の熟達は「SANMON の中」か「単元アプリ・道場（サーバの status）」のどちらか（`shrineState` の `appMastery`）。祠の状態を出す所は `shrinesInTown(save, town.id, appMastery)` で すべて同じ値を渡す**（`shrineState` を直接呼ばない・数え方は kit の `sanmonTownMastery` だけ。`verify-shrine-mastery` が止める。`docs/BATTLE.md`）。
- スタミナのきまりを変えたら、子どもむけの説明（`PortalStatusBar`）も直す。
- **対戦のきまりは `data/partyDuel.ts` とサーバの2か所。** 数を変えるときは両方を変え、`node scripts/sim-party-duel.mjs` で確かめる。
- **モンスターを足した・強さの式を変えたら `node scripts/export-duel-monsters.mjs` の SQL をサーバで流す。kit のカタログ（項目）を変えたら `node scripts/export-town-skills.mjs` で `sanmon_town_skill` を作り直す。**
- **平日モード・番号ごとの停止の判定はサーバ。** ここでは `portal.modeOpen` を見るだけ。
- 名乗っていない（おためし・デモ・体験版）ときは記録をサーバに送らない。セーブは学級と別。
- **体験・おためしの台帳（`services/trialLedger.ts`）は送信経路に乗せない。** kit の `createSyncedStorage`・`flushEvents`・サーバの関数を呼ばない。学級コードの子（`getStudent()` あり）には使わない（`docs/PORTAL.md`）。
- **子どもの操作は 通信の返事を 待たせない。** 町・スタミナの読みは `services/statusRefresh.ts`（いつ 軽い読み／全部の読みか）を通し、`fetchSanmonStatus` を 画面から じかに 呼ばない。読めなかったら 前の値のまま（2026-12-29。`verify-status-refresh`。`docs/PORTAL.md`）。
- **通信の間かく・失敗のやり直しは `services/netPolicy.ts` のきまりを通す（ばらつき・バックオフ）。** 失敗を すぐ送り直したり、同じ約40万バイトのセーブを 毎回 送ったり、対戦の読みなおしを 10秒より ふやしたりしない（2026-12-10。35人がいっせいに やり直して サーバが 504 に。`docs/PORTAL.md`）。
- **セーブ（`services/portal.ts`）は `bm_adventure_v1` も gzip に入れる**（2026-12-29。クラス対戦は `sanmon_pduel_create2/join2` で レベルを直接わたす。古いサーバのときだけ `keepAdventurePlain` で 圧縮しない。**サーバの SQL で セーブの中身を 読む作りを ふやさない**）。**記録の label の はじめ「れんしゅう：」「ふくしゅう：」を消さない**（サーバのスタミナ集計が見る）。**いちど開いた町・祠は 足すだけ**（`bm_open_towns_v1`・`shrineReady`・サーバの `sanmon_town_open`。2026-12-11。`docs/PORTAL.md`）。
- **`apps/<app_id>/` は単元アプリの写し。手で直さない**（`npm run sync-apps`）。
- **スタミナ道場の記録は、単元アプリの記録（その app_id）として送る。** `apps/_shims/progressStore` の `recordResult`（道場の受け取り口）を消さない。
- **サブトピックを足したら**、図鑑の名簿（`legacyDex.ts` の `ADDED_DEX_ORDER`）の**いちばん後ろ**に足し、learning-app-kit のカタログ `sanmon` も作り直す。
- **絵・曲は同じ名前で上書きしない**（端末に1年古いまま残ることがある。上の「スタック」）。PNG を足したら `node scripts/make-webp.mjs`。
- **まだ つかまえていない モンスター（図鑑・シール帳・しんかの先）は 本物の絵のファイルを読みこまない。`MonsterSilhouette`（形だけの SVG）を出す**（CSS の `brightness(0)` で かげにすると 長押しで本物が見られる。2026-12-12）。絵の長押し・ドラッグ・右クリックは `utils/protectImages.ts`（`index.tsx` で1回）と `index.html` の `img, canvas, svg` の CSS で止める。個々の `<img>` に足さない。
- **起動で読む量を増やさない（2026-12-14。本体の index は 約1.47MB→0.85MB）。** 練習・ふくしゅう・本番テスト・きろく・スピード・モンスター対戦の準備・弱点分析・アイテム・新年度は `App.tsx` で `React.lazy`。全問題のデータ（約3,300問）は `data/cardDefinitions.ts`（`CARD_DEFINITIONS`）・`data/index.ts` にあり、`App.tsx`・`constants.ts`・store から静的に import しない（スピードの問題づくりは動的 import）。
- **わすれかけ（サーバの 期限）は `components/DueBridge.tsx` の 1か所で 読み、`services/dueState.ts` を 通して 見る。** 名乗っている子は サーバの 期限、端末の SRS は 名乗っていない子だけ（苦手ボーナスも `isWeakNow`）。名乗っていない子は 通信 0件（`docs/PORTAL.md`）。
- **`public/sw.js` は `/assets/adventure/` の絵と曲だけを扱う。** プログラム本体（HTML・JS・CSS）を入れない（月曜の自動更新が届かなくなる）。

## いちばん大事な設計

**「図鑑を埋める = 小4算数をひととおり解く」が構造的に成立している。**
151サブトピック = 151体のモンスター。`constants.ts` の `MATH_CATEGORIES` を
学習順に走査して図鑑番号を振っているだけなので、問題を足せば図鑑も自動で増える。
ゲームの目標と学習の目標を絶対にずらさないこと。

**学習まわり(問題データ・採点・ガイド付き解答UI・SRS・学習記録)は
バトルと練習モードで同じコンポーネントを共有している**(`ProblemQuestionView.tsx`)。
「モードによって同じ問題の答え方が違う」が起きないようにするため。
どちらか片方だけ直す、ということをしない。

くわしい設計根拠は `docs/ADVENTURE.md` `docs/DESIGN.md` `docs/GAME_ELEMENTS_PROPOSAL.md`。

## 問題を足す・直すとき

```bash
node scripts/audit-problems.mjs   # 全問題の機械監査。コミット前に流す
```

過去に実際にあったバグの型と、監査で出ても直してはいけないものは
**`docs/PROBLEM_QA.md`** にまとめてある。問題データを触る前に読むこと。

いちばん多いバグは **答えが問題文の中に書いてある**。
とくに「偶然そうなってしまう」タイプ(144 ÷ 12 = 12 など)は目視ではまず見つからない。

## スプライト(モンスターの絵)を作り直すとき

**`docs/SPRITE_PIPELINE.md` を読んでから触ること。** 25回以上の試行錯誤の結果が書いてある。
何も読まずにプロンプトを書くと、輪郭が食われた絵を量産して無料枠を溶かす。

```bash
node scripts/check-sprites.mjs --bad          # 機械で検査
node scripts/import-sprite.mjs <画像> <出力名> # 手描き・外部生成の絵を取りこむ
```

`scripts/manual-sprites.json` に載っている絵は手で用意したものなので、
生成スクリプトで上書きしない(スクリプト側が自動で避ける)。

**画面が読むのは同じ名前の `.webp`**（2026-11-11 先生と決めた。品質90で見た目はほぼ同じ・通信は約4分の1。monsters/terrain/npc/player の 23MB → 6.7MB）。
元の PNG はそのまま残し、絵を作る・直すスクリプトも PNG のまま。**PNG を足した・描きかえたら `node scripts/make-webp.mjs` を流してコミットする**
（`npm run check` の `make-webp.mjs --check` が、作り直しの要る絵を止める。覚えは `scripts/webp-manifest.json`）。
本番には PNG を出さない（`npm run build` のあとの `scripts/strip-png-from-dist.mjs`）。
曲（`audio/*.mp3`）は 128kbps（2026-11-11。前は192kbps。66MB → 45MB）。曲を足すときも 128kbps にそろえる（`ffmpeg -i 元.mp3 -b:a 128k 新.mp3`）。

## 秘密情報

Cloudflare の APIトークンは **環境変数か `.env.local` からしか読まない**。
`.env.local` は `.gitignore` の `*.local` で除外ずみ。
**どのファイルにも直接書かないこと。**

## UIで踏んだ地雷

- **`window.confirm()` / `alert()` を使わない。** 一部のスマホ・WebViewでは
  ダイアログを出さずに false を返す。「ボタンを押しても何も起きない」の原因になる
  (本番テストモードの中止ボタンで実際に起きた)。アプリ内モーダルで作ること。
- **配列インデックスで表示対象を切りかえる画面では、切りかわったときに
  その対象に紐づく state を全部リセットする。** トレーナー戦で2体目に移ったとき
  `showAnswer` が前の勝負の true のまま残り、入力欄が永久に無効になった。

## 動作確認(Playwright)

この環境でブラウザを動かすときの決まりごと:

```js
chromium.launch({
  executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  args: ['--no-sandbox', '--no-proxy-server', '--proxy-bypass-list=<-loopback>'],
});
await page.goto('http://127.0.0.1:5173/');  // localhost ではなく 127.0.0.1
```

`localhost` だとプロキシに吸われてタイムアウトする。`playwright install` は不要。
ログイン画面の「おためしプレイ」を押すとメニューに入れる。

## Node スクリプトから TypeScript のデータを読む

`esbuild.buildSync({ format: 'cjs' })` で束ねて `createRequire` + `require()` で読む。
**`import()` では読めない**(cjs出力とESM動的インポートの食いちがいでエラーになる)。
`scripts/audit-problems.mjs` が実例。

<!-- platform:begin（learning-app-kit が配る。手で書きかえない。直すときは kit の platform/CLAUDE.common.md） -->
## 学級ポータル共通のルール（learning-app-kit が配る。ここは手で書きかえない）

このリポジトリは、複数のアプリがつながった1つの仕組み（学級ポータル）の一部です。
1つのアプリだけを見て直すと、ほかのアプリ・先生用画面（PRISM）・データベースとずれます。

- **構成**: `learning-app-kit`（共通部品・記録の送信・カタログ・実力の階段）／単元アプリ（算数・国語）／
  `class-portal-teacher`（PRISM・先生用）／`class-portal-kids`（子ども用ハブ）／Supabase `gakkyu-portal`／
  `onokomachi-master-DB`（知識集）。
- **始めと終わり**: 作業の前に kb スキルで関係する知見を引く。直したこと・分かったことは最後に kb save で残す。
- **作業の分けかた**: 計画・点検・判断・PR とマージは Opus、実装は Sonnet（effort high）のサブエージェント、読むだけの調査・要約・機械的な作業は Haiku に分ける（kb の `decisions/three-model-orchestration-opus-sonnet-haiku.md`）。
- **共通ファイルは、このリポジトリで直さない。** どれが共通ファイルかは `npm run platform` が教える。
  直すときは learning-app-kit の `platform/families/<種類>/files/` を直して kit の版を上げ、
  各アプリで kit を上げてから `npx learning-app-kit-platform fix` で配る（1つのアプリだけ直すと、直しが届かない）。
- **記録の名前（skillId）はカタログの skill_id と同じ文字列にする。** レベルIDがすでに `compare-basic` なら、
  前に何かを足さない。問題・レベルを足したり名前を変えたりしたら、カタログを作り直して kit に入れる（portal-connect スキル）。
- **送る記録の形・データベースの表・PRISM の画面に関わる変更**は、関係するリポジトリを全部つないだセッションで行う。
  単体のセッションで気づいたら、直さずに PR とユーザーへの報告に「全体セッションで直すこと」として書く。
- **1人ぶんの記録（`learning_event`）を毎回ぜんぶ読む作りにしない。** 集計ずみの表（`learning_daily`・`skill_state` など）か、保存した結果を読む。
  サーバの関数・view・アプリを足したら、1人ぶんを読む量を測る（portal-connect スキルの Step 5）。読みすぎるとメモリ不足で全アプリが止まる（kb の `bugs/supabase-free-tier-memory-thrash-scattered-rows.md`）。
- **読む・送る・計算する量を、使う人と場面で段に分ける。** 子どもの画面は軽い値（スタミナ・回数）だけ、くわしい中身は先生の画面だけが読む。
  対戦・部屋づくりなど授業中に集中する操作で、セーブを丸ごと送らない・サーバで読まない（要る数項目だけ渡す）。
  重い計算は変わった子だけ・間をあけ、見る人が来たときにその場で直す。子どもの操作は通信の返事を待たせない（kb の `patterns/tiered-reads-light-for-kids-deep-for-teacher.md`）。
- **学習の記録は kit が約30秒ごとにまとめて送る。** 3秒に戻さない。答えた直後にサーバの値を読む・使う所（スタミナ・きょうの分・出撃）を足すときは、
  先に `flushPendingSync()` を待つ。解く画面を閉じたときも呼ぶ（kb の `patterns/portal-traffic-saving-map-kit-rules.md`）。
- **kit はコミットのSHAで固定している。** 上げるときは `npx learning-app-kit-platform update` → `npm run check`。
- **新しいアプリは、作りはじめに `npx learning-app-kit-platform init <種類>`**（math / kokugo / portal / standalone）。
  CLAUDE.md・共通ファイル・CI・build 前の点検がそろう。そのあと CLAUDE.md の上の段にアプリだけのことを書く。
- 子どもの氏名は扱わない（出席番号だけ）。APIキー・トークン・パスワードはファイルにも知識集にも書かない。
- **終わる前に `npm run check` を通す**（このルールの点検 `npm run platform` も入っている）。
- PR の本文に「ほかのアプリ・PRISM・データベースへの影響」を1行書く（無ければ「なし」）。
- 毎週月曜の朝、各アプリの CI が kit を最新に上げ、`npm run check` が通れば main に自動で反映する（Vercel が本番に出す。持ち主の操作は要らない）。
  失敗のメールが来たら（kit の変更でアプリが通らない／CI の設定が変わる更新）、全体セッションで直す。
  kit の変更は、全アプリに月曜の朝いっせいに届く。kit の PR では「ほかのアプリへの影響」を必ず書く。
- Vercel の build の前にもこの点検が走る（`prebuild`）。ずれたままでは本番に出ない。
<!-- platform:end -->
