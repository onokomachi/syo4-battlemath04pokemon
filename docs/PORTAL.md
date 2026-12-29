# 学級ポータルとのつながり（名乗り・記録・おためし・デモ・体験版・モードの開け閉め）

> CLAUDE.md から移した（2026-11-14）。文はそのまま。ここを直したら、CLAUDE.md の「必ず守ること」に関係するかも見なおす。

## 学級ポータルの一部として動く（2026-10〜）

- **名乗りは学級コード＋出席番号**（learning-app-kit の JoinGate／子ども用ハブからの `#c=&n=`）。氏名・Googleアカウントは使わない。
- **Firebase は使わない**（2026-12-14 にコードも消した：`firebase.ts`・`services/firebaseOff.ts`・`hooks/usePvpConnection.ts`・古い PvP（Firestore の `rooms`）・ランキング・管理画面（GameMaster）・Google ログイン・`firestore.rules` など）。
  端末内保存＋学級ポータル（Supabase）で動く。いまの対戦は `services/duel.ts`（Supabase）だけ。`fb_` で始まる localStorage のキー名は むかしの名前のまま（セーブの互換のため変えない）。
- **町（ぼうけん・スピードデュエルの単元）の解放とスタミナは `learning-app-kit/sanmon` が決める**（子ども用ハブと同じ関数）。
  ここで独自に判定しない。数（練習7割・テスト8割をちがう日に3回・階段の半分・ひとりで3日、バトル1回スタミナ5）を変えるときは kit を直す。
  ぼうけんの マップでは、とじた町に この4つを1行で出す（`MapScreen` の `unitProgress`＝kit の `sanmonUnits`）。
  れんしゅう・ふくしゅう・本番テストは学習そのものなので、町が開いていなくても使える（スタミナも使わない）。

- 記録は `services/portal.ts` が学級ポータルへ送る（1問ごと→learning_event、本番テスト→test_result、セーブデータ→sanmon_save）。
  skill_id はサブトピック名そのもの（kit のカタログ `sanmon` と同じ）。サブトピックを足したら kit のカタログを作り直す。
- 環境変数: `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`（publishable キーだけ）。
- **おためし（学級コードなし）でもバトルできる**（2026-10-24 先生と決めた）。**2026-11-26 から スタミナと町は端末の台帳で数える（下の「体験・おためしの台帳」）**。それまでは スタミナを使わず、町は 学級と同じ（単元アプリの いらない3町だけ）だった。**記録はサーバに送らない**（`syncLearningToPortal` は名乗っていないと何もしない。
  kit は名乗っていない端末の記録も送って、あとで名乗ったとき その子に まとめるため）。
  **セーブは学級と別**（`services/saveProfile.ts`：bm_・battleMath・fb_ の中身を、学級コードを入れた・消したときに入れかえて読みなおす。
  index.tsx で いちばん先に読みこむ）。おためしの進み具合は 学級に引きつがない（上限・スタミナの すりぬけ を防ぐ）。
  kit の右下の入口（JoinGate の chip）は出さない（おためしで バトルの「わからない」に重なって押せなかった）。入口は はじめの画面の JoinSettingsRow。
- **デモモード**（2026-10 先生と決めた。アプリ紹介用）：はじめの画面の JoinSettingsRow で 学級コード「0000」・番号「0」→ 先生のパスワード（サーバの `verify_demo`。どれかの学級のパスワード）。
  すべての町が開く（`useSanmonPortal` の units）・記録は送らない（名乗らない）・セーブは3つ目の 'demo'（`saveProfile.ts`）。画面の左上に DEMO。おわるのは はじめの画面の「デモを おわる」。
- **体験版**（2026-11-07。SOL の体験の入口 `#trial` から開いたタブ）：おためしと同じく名乗らない・記録は送らない。モードは PRISM の管理タブの設定（kit の `trialAllows`。`useSanmonPortal` の `modeOpen`）、クラス対戦はいつも閉じる。
  **学級コードが入っている端末で体験のリンクを開くと、遊ばせない**（`saveProfile.ts` の `trialOnClassDevice`：ふつうのタブと localStorage のセーブを取りあって学級のセーブをこわさないため）。
  PRISM の「ログイン必須」を入れると、おためしは使えない（kit の JoinGate が名乗るまで閉じない。デモモードは `allowWithout={isDemo}` で通す）。
- **体験・おためしの台帳**（2026-11-26 先生と決めた。デモは今のまま全町開放・スタミナなし）：学級コードで名乗っていない子（おためし＝コードなし／体験版＝SOL の `#trial`。どちらも kit の `getStudent()` が null）も、町が開き、スタミナで遊べる。
  **サーバには一切送らない。端末の中（localStorage）だけで数える。** 学級コードの子の動き・データには影響しない（`getStudent()` があれば台帳は使わない）。
  - 数と判定は kit（`SANMON_TRIAL_RULES`・`sanmonTrialUnits`・`sanmonTrialEarn`・`sanmonTownOfSubtopic`）。ここに数を書かない。数え方は `services/trialLedgerCore.ts`（純粋な関数。`node scripts/check-trial-ledger.mjs` が検査。`npm run check` に入っている）、保存・場面の判定・画面への知らせは `services/trialLedger.ts`。
  - **町の解放**：SANMON の「れんしゅう」「ふくしゅう」（`recordProblemLog` の mode が `practice`・`review`）で答えたサブトピックを、5れんぞくノーミス（まちがえたら0）で熟達として数え、3つ熟達した町が開く（アプリの無い3町ははじめから）。**バトル・デュエル・本番テストの中の答えは数えない。** 数える入口は `App.tsx` の `setProblemLogHook`（`recordTrialAnswer`。学級の子は最初の判定ですぐ返る）。
  - **スタミナ（町ごと。共通スタミナは無い）**：町が開いたとき（アプリの無い町は台帳を作ったとき）に20（1回だけ。開いた答え自身ではたまらない）。ぼうけんの町のバトル1回3（`useSanmonPortal` の `spendForBattle`）。足りなければ始めない（体験用の文）。
    たまる所は SANMON の れんしゅう・ふくしゅう と、その町の スタミナ道場 の正解（1項目1日5まで・熟達後は半分・50まで。日付は端末の日付）。リーグ・アジト・スピードデュエル・モンスター対戦はスタミナを使わない（今までどおり）。クラス対戦は閉じたまま。
  - **スタミナ道場は「端末だけモード」で使える**（`services/dojo.ts` の `dojoAvailable`）：熟達・きょうの数は台帳、ふくしゅうの予定は端末の記録（`bm_trial_dojo_<app>`）。**kit の `createSyncedStorage` を作らない・`my_skill_state`・`sanmon_dojo_today` などサーバの関数を呼ばない**（kit は名乗っていない端末の記録も送るため）。道場の本番テストは解けるがスタミナにならない。
  - **保存**：台帳は `bm_trial_ledger_v1`（`bm_` ではじまるので `saveProfile.ts` の入れかえで 'trial' のセーブにだけ入り、学級・デモとは混ざらない。体験とおためしは同じ1つ。やり直しボタンは無い）。`services/portal.ts` の `collectSave`（学級のセーブの送信）は `bm_trial_` ではじまるキーを入れない。
  - **画面**：`useSanmonPortal` の `ledgerMode`（台帳で数えているとき）。メニューの帯（`PortalStatusBar`）・ぼうけんの左上・マップの閉じた町の1行・道場に台帳の値を出す。帯をひらくと「たいけん・おためしの きろくは この たんまつ だけに のこるよ」。
- 練習・本番テスト・ふくしゅう・ミックス演習の画面は 緑と金（前は赤と黒だった）。まちがいの ×・赤い枠だけは赤のまま。

## モードの開け閉め・平日モード・番号ごとの停止

- **モードの開け閉めは先生が PRISM の SANMON タブで学級ごとに決める**（Supabase `sanmon_mode_settings`、子どもは関数 `sanmon_modes` で読む。一覧と判定は kit の `SANMON_MODES`・`isModeOpen`）。
  閉じたモードはメニューで 🔒。クラス対戦はサーバ（`_duel_check_open`）でも へやを作れない・入れない。きろくは いつも開いている。
- **平日モード**（2026-10-26 先生と決めた。PRISM で学級ごとにオン）：月〜金（祝日をのぞく）の 開始〜終了（はじめは 8:00〜15:30）は、えらんだゲームのモード（ぼうけん・スピード・モンスター対戦・クラス対戦）が閉じる。
  **判定はサーバの時計**（`_sanmon_effective_modes`。`sanmon_modes` が閉じたモードを false で返す）なので、ここでは `portal.modeOpen` を見るだけ。モードは2分ごとに読みなおす。
  閉じたボタンは押せる形のまま（`aria-disabled`）にして、押すと わけ（「いまは じゅぎょうの じかん。15:30から あそべるよ」＝kit の `modeLockMessage`）を出し、`reportLock` でサーバに残す（PRISM に「押した回数」）。
  通信が切れたときは kit が前に読めた設定で平日モードだけ効かせる（`offlineModes`）。
  **ゲームの中にいるあいだに閉じたら、すぐメニューにもどす**（2026-11-09 先生と決めた。`App.tsx` の `playingModeKey` の effect）：ぼうけん・スピードデュエル・モンスター対戦（CPU）・クラス対戦。
  2分ごと・タブにもどったときのモードの読みなおし（前からある）で気づくので、通信は増えない。れんしゅう・ふくしゅう・本番テストは とちゅうで切らない（メニューで止まる）。
  **番号ごとの停止**（2026-11-09。PRISM の SANMON タブで先生が番号を押す。SQL は class-portal-teacher の `supabase/sql/2026-11-09-sanmon-student-lock.sql`）：サーバの `sanmon_modes` がゲームの4つを false＋`_student_lock: true` で返す。
  ここでは「せんせいと おはなししてね」を出すだけ（`useSanmonPortal` の `studentLocked`。理由は出さない）。メニューにもどすのは上と同じ effect。
  サーバでも、バトルのスタミナ（`sanmon_spend`）がモードを確かめる（reason で見分ける：`speed_duel`→speed、`monster_duel`→monster、ほか→adventure。SQL は `supabase-sql/2026-11-09-sanmon-spend-mode-check.sql`）。ことわられたらモードを読みなおす（`useSanmonPortal` の `spendForBattle`）。

## 通信の間かくのきまり（2026-12-10。通信障害対策）
無料プラン（小さな共有CPU）で 1学級（約35人）が 対戦・ぼうけんをして 全通信が 504 になった（2026-12-09・12-10。原因と DB の直しは class-portal-teacher の `docs/DATA.md`）。回数そのものは 毎分 約450 で、重かったのは サーバの計算だが、アプリも **回数を へらし・いっせいに動かさず・失敗したら 間をのばす**。数のきまりは `services/netPolicy.ts`（検査 `scripts/check-net-policy.mjs`。`npm run check` に入っている）。**ここの数を変えたら この表も直す。**
| 通信 | 間かく・まとめかた | 失敗したとき |
|---|---|---|
| 学習の記録（`sync_events`。`syncLearningToPortal`） | **最初の未送信の1問から 約30秒**（±20%）で まとめて 1回（2026-12-29。あとの答えで 待ちは のびない）。画面を閉じる・かくすときは すぐ（keepalive）。**クラス対戦中は ためる**（`holdLearningSync`）：終わった・出たときに 1回、長くても 5分ごと | 5秒 → 10 → 20 … 最大2分（±25%）で やり直す。記録は 端末が「送れたところまで」を覚えている（kit） |
| セーブ（`sanmon_save_put`。`pushSave`） | **区切りで送る**（2026-12-11）：バトルのおわり・つかまえた・町の移動・バッジ・伝説・進化（`requestSaveCheckpoint`）。前の成功から **2分**（±20%）あける。あいていなければ 捨てずに あいたとき1回。とりこぼしの保険（ログが増えたときの 10秒タイマー・1分の見まわり）は 前の成功から **5分**あける。画面をかくす・名乗ったときは force（あけない）。クラス対戦の前には 送らない（2026-12-29〜。古いサーバのときだけ 送る）。中身が前と同じなら 送らない。本文は gzip（下の「セーブの形」） | 15秒 → 30 → 60 … 最大10分（区切り・保険とも）。force も 失敗中は 5秒に1回まで。**同じ大きな本文を 毎回 送りつづけない** |
| スタミナ・町（`sanmon_status`／`sanmon_status_lite`）・モード（`sanmon_modes`）の読みなおし（`useSanmonPortal`） | 下の「スタミナと町の読み 2種類」。modes は 30秒以内に 読んでいれば 読まない。画面にもどったときは **60秒以上 はなれていたときだけ** | モードの定期読みなおし（2分ごと・±20%）は 失敗したら 4分 → 5分に のばす |
| クラス対戦（`ClassDuel`。`docs/DUEL.md`） | 対戦中 **10秒**（合図が つながらないときだけ 4秒）・へや一覧 **15秒**（同 6秒）。±20%。変わったときは 合図（Realtime の broadcast）で すぐ | 失敗がつづいたら 間をのばす（対戦中は 最大20秒・一覧は 最大30秒） |
| `app_open_for`・`portal_app_config` | kit が出す（SANMON は 直接 呼ばない）。kit の 開け閉めの覚え（`openCache`。60秒は通信しない）を取りこむと へる | kit |
- **道場の記録**（kit の `createSyncedStorage`。kit 0.53.0〜）も 約30秒で まとめて送る。道場をとじた・地図を開いたときは `dojoSendSettled`（`flushPendingSync`。長くても8秒）で 送り終えてから 町を読む。
- **対戦中の読みなおしは「まだいるよ」の知らせも兼ねる**（サーバは 30秒 来ないと いなくなった あつかい）。10秒より 長くしない。2026-12-29〜 は **最後に 状態を受け取ってから** 数える（`services/duelPoll.ts`。答えの返事・合図の読みで 状態が分かれば、そのぶん 読まない）。

### スタミナと町の読み 2種類（2026-12-29。`services/statusRefresh.ts`）
重い「町を開く条件」の計算を へらすため、サーバは 段に分けた（PRISM の `supabase/sql/2026-12-29-sanmon-status-tiers.sql`・`docs/DATA.md`）。
- **軽い読み**（`sanmon_status_lite`。スタミナと町だけ）：ぼうけんのバトルを始めた・対戦を出た・メニューにもどったとき。8秒以内は 読まない（スタミナを使ったときは 読む）。
- **全部の読み**（`sanmon_status`）：起動・名乗り・60秒以上はなれて もどった・道場をとじた・れんしゅう／ふくしゅう／テストのあと（記録を 送り終わってから）・地図を開いた。
  地図：**単元の記録を 送ったあとは 読む**（祠の熟達も 全部の読みで 入れかわる）。それ以外は、ぜんぶ ひらいていれば 読まない・前の全部の読みから 2分以内は 読まない（まだ 確かめていないあいだは 30秒で もう一度 読める）。
- **子どもの操作は 待たせない**：地図・メニュー・バトルは 今の値で すぐ開き、返事が来たら 静かに 入れかえる。読めない・遅い（20秒で あきらめる）ときは 前の値のまま（ひらいた町は 閉じない）。
- サーバは 2分より 新しい保存を そのまま返す。そこで 記録が ふえたかもしれない時（道場・もどってきた・起動）から **125秒**すぎて まだ 確かめていなければ、次の読みは バトルでも 全部にする。
  条件を満たしてから 町がひらくまで（バトルや地図の操作が あるとき）：**最長 約2分**（前は 集計の2分ごと＋実行 で 約2分半）。
- サーバが いそがしくて 古い保存を返したとき（`stale: true`）は、20〜40秒後に 1回だけ 読みなおす。それでも 古ければ 次のきっかけまで 待つ。
- 点検は `scripts/verify-status-refresh.mjs`（`npm run check`）。kit 0.51.0 より前では 軽い読みが ないので ぜんぶ 全部の読みに なる（動きは 同じ）。
- 失敗を「また すぐ」で 送り直さない（35人が いっせいに やり直して つまりを ひどくする）。やり直しには かならず ばらつき（`jitter`・`backoffDelay`）を入れる。
- 見積もり（`node scripts/load-test.mjs --dry`。通信なし）：35人 1分あたり 修正前 約630回／修正後 約500回（−20%）、140人 約2500回／約1900回（−24%）。対戦中の `sanmon_duel_state` は 半分ちかくに。

## セーブの形・記録の問題文・いちど開いた町（2026-12-11）
- **セーブの形 v2**（`services/portal.ts` の `packSave`・`unpackSave`）：`{ savedAt, v: 2, keys: {}, gz: base64(gzip(JSON(全部のキー))) }`。
  2026-12-29〜 は `bm_adventure_v1` も `gz` に入れる（クラス対戦は `sanmon_pduel_create2/join2` で レベルを 直接わたすので、サーバは セーブを読まない。SQL は `supabase-sql/2026-12-29-pduel-light.sql`）。
  前の形（`keys` に `bm_adventure_v1` が ふつうの文字列）も 読める。**create2／join2 が 無いサーバ**（SQL を流す前・戻した）のときだけ、前の形にして 送ってから へやを作る・入る（`keepAdventurePlain`）。
  古い版の端末の `sanmon_pduel_create/join` は `keys.bm_adventure_v1` を読むので、その端末は 自分で 送ってから 作る・入る（前と同じ）。
  `CompressionStream` が無い端末は 古い形（v1：`{ savedAt, keys: { 全部 } }`）で送る。読むほうは v1・v2 どちらも読む。v2 を ほどけない端末は **何も取りこまない**（一部だけ入れると 古いキーが まざる）。
  `p_data` は jsonb のまま（上限 `pg_column_size < 1,000,000`）。大きさ（ぼうけんの分が gz に入る前の測定）：重い子（約520KB）→ 約70KB、ふつうの子（約270KB）→ 約36KB（`node scripts/measure-save-size.mjs --heavy|--typical`。合成データなので 実際の圧縮率は これより 悪いことがある）。
  道場の1問ごとの記録（`bm_dojo_<アプリ>` の `logs`）は セーブには **きょうの分と最新50件だけ**（`slimDojo`。熟達・ふくしゅうの予定は そのまま。本体は kit の `createSyncedStorage` がサーバに送っている）。
  ほかに 大きいが まだ へらしていないもの（先生の決めが要る）：`bm_adventure_slots_v1`（手動スロット5つ＝最大5倍）・`fb_test_records_v1`（本番テスト30件の 設問ごと）・`battleMathLearningRecords`（練習のたびに1件・上限なし）・日ごとに ふえる `bm_dq_*`/`bm_wq_*`。
  検査：`node scripts/verify-save-sync.mjs`（`npm run check` に入っている）。
- **記録の問題文（`learning_event.label`）は まちがい・とちゅうでやめたときだけ**：正解は「れんしゅう：」「ふくしゅう：」「バトル：」「デュエル：」の はじめだけ（`toLogs`）。
  **この はじめの部分は サーバの スタミナ集計が 見ている**（`_sanmon_ev`：アプリの無い町は label が `れんしゅう：%`・`ふくしゅう：%` の正解を町のスタミナに数える／本番テストは `本番テスト（セット名 モード）…` の `（…` から 町を決める）。消さない・変えない（`docs/STAMINA.md`）。
- **いちど開いた町は 閉じない**（先生と決めた）：町を開く判定は kit の `sanmonUnits`（メーター4つ）。熟達は まちがえると 0 に戻るので、前は 開いていた町が また 閉じた。いまは ①サーバの表 `sanmon_town_open`（kit の `fetchSanmonStatus` が `opened_towns` を `status.opened` に入れ、メーターで開いたのに まだ覚えていない町を `sanmon_town_open_mark` で あずける）②端末の覚え `bm_open_towns_v1`（`services/stickyOpen.ts`。子ども別・セーブに入る。サーバの SQL がまだでも この端末では 開いたまま）の **どちらか** にあれば 開いている（`useSanmonPortal` の `units`）。足すだけで 減らさない。おためし・体験（台帳）・デモは これまでどおり。SQL は `supabase-sql/2026-12-11-sanmon-town-open.sql`。検査 `node scripts/verify-sticky-open.mjs`。
  祠も同じ（`AdventureSave.shrineReady`。`docs/BATTLE.md`）。

## 負荷テスト（`scripts/load-test.mjs`。2026-12-10）
N人の子どもが SANMON の ぼうけん・クラス対戦・記録の送信を するのと 同じ順番・間かくで、**本物の関数**を呼ぶ。毎分の 成功・失敗・かかった時間（p50/p95/max）を出す。**本番のサーバに負荷をかけるので、先生の了解のあと 授業のない時間に 流す。**
```bash
node scripts/load-test.mjs --dry --n 35 --profile new      # 空まわし：通信なし・仮想の時計。回数の見こみだけ（--profile old で修正前の間かく）
node scripts/load-test.mjs --n 1 --minutes 0.5 --confirm-prod --duel-share 0     # 1人・30秒（動作確認）
node scripts/load-test.mjs --n 2 --minutes 2 --confirm-prod --duel-share 1       # 2人（クラス対戦の通しの確認）
node scripts/load-test.mjs --n 35 --minutes 8 --confirm-prod --out scripts/load-test-out   # 本番 35人・8分
node scripts/load-test.mjs --n 70 --minutes 8 --confirm-prod ...                          # 70人 → 140人 と 少しずつ
```
- 接続先・キー：`.env.local`（`VITE_SUPABASE_URL`・`VITE_SUPABASE_PUBLISHABLE_KEY`）か 環境変数 `LT_SUPABASE_URL`・`LT_SUPABASE_KEY`。`--confirm-prod` が無いと（`--dry` 以外は）動かない。
- **使うのは デモの学級（`classes.is_demo`）の子だけ。** 子の id は `scripts/load-test.students.json`（git に入れない）。作りかた：`select jsonb_build_object('class','demo','ids', jsonb_agg(s.id order by s.number)) from students s join classes c on c.id = s.class_id where c.is_demo;`。デモの子は 31人なので、**N が 31 をこえたら 同じ子を 共有**（クラス対戦は 同じ子が 同時に 2試合に ならないよう 順番にする。対戦の人数は 31人ぶんが上限）。
- 子ひとり＝仮想の端末1台（`device_key` は `loadtest-<実行ID>-<番号>`）。記録は `lt-…`・module_id `div1`・label「バトル：負荷テスト…」（スタミナの計算には入らない形）。デモの子の セーブには 合成のセーブ（`--save-kb` 大きさ）を 入れる（モンスターが 要るため。デモの子は ふだん セーブを 持たない）。
- 毎分の表は「通信・成功・失敗（504・5xx・時間切れ・他）・p50/p95/max」。サーバが 4xx で ことわったもの（スタミナ不足・へやが しまった）は 失敗に数えない。時間切れは 15秒。`--out DIR` に JSON。
- **流したあとは `scripts/load-test-cleanup.sql`**（`device_key` が `loadtest-` ではじまる記録・`lt-battle-` のスタミナ・デモの学級の対戦の部屋とセーブだけ消す。本物の学級には さわらない）。
- 子どもの動きの数（バトル 12〜25秒に1問・対戦 5〜8ターン・画面にもどる 約100秒に1回・クラス対戦の割合 `--duel-share`）は 2026-12-10 の通信（1人 毎分 約11回。関数の内訳は docs 下の表）に ちかづけた 見積もり。実際の授業と ずれたら `--duel-share`・`--visit-sec` で 合わせる。

## わすれかけ・きょうの 3つ・学級の 協力目標（2026-12-14）
- 読むのは kit 0.47.0 の `useDueSkills`（サーバの `my_skill_state`。30分は 通信しない）と `useClassWeekGoal`（`my_class_week_goal`。10分）だけ。**読む所は `components/DueBridge.tsx` の 1か所**（`services/dueState.ts` に置き、画面は `useForgetting` で 見る）。送る ものは ふえない・固定の `setInterval` を 足さない。
- **名乗っている子は サーバの 期限（app_id `sanmon` の 項目）を 使い、端末の SRS（`spacedRepetitionService`）は 名乗っていない子と 読めない（覚えも 無い）ときだけ**（`weakKindNow`・苦手ボーナス `WEAK_BONUS`）。名乗っていない・体験・デモは 通信 0件・何も 出さない。
- きょう 答えた 項目は「おもいだした」として その日は 消す（`sanmon_due_cleared_v1_<studentId>`。日本時間の 日付ごと）。
- 見せる 所：メインメニューの「きょうの 3つ」（`TodayThree.tsx`。①わすれかけ ②つぎの ジム ③今週の 50問）と 学級の 目標（合計と 人数だけ・個人の 数・順位は 出さない）、復習の バッジ、図鑑の 🍂、町の 札、祠の ことば。
