# CM2「CAT-WARS」46.08秒（1920×1080・30fps・1382コマ）

本物の ゲーム画面を 1コマずつ 録って（ページの時計を 止めて 1/30秒ずつ 進める）、Remotion で つなぐ。
素材・曲・node_modules・出力は ここに 入れていない。

## 用意
- ゲーム：battlemath04catwars（`npm ci` ずみ。読むだけ・変えない）
- オープニング動画：learning-media の `public/videos/catwars/opening2.mp4`
- 曲：「Sleek and Tight」を 区間で つないで 終わりを フェードした `bgm_cm2.wav`（0:07.68〜0:38.40 ＋ 1:01.44〜1:16.80）
- Playwright は 全体に 入っているもの（`NODE_PATH`）を 使う。ffmpeg。

## 手順
```bash
# 1. ゲームを 立てる（別の 端末）
cd battlemath04catwars && npx vite --host 127.0.0.1 --port 5189
# 2. この フォルダで
npm install
npm run prep                     # 絵・オープニングの コマ・伝説の 黒い影（画素も 確かめる）→ ../frames/
node record.mjs base             # 基地づくり
node record.mjs charge           # ネコを 出す → 進む
node record.mjs solve            # ⚡0・問題カード・問題
node record.mjs after            # 入力 → 正解 → ⚡ → 大軍
node record.mjs stop             # ⚡0 の 知らせ（solve のあとに 流す）と 問題カード
node record.mjs assault          # 敵の 基地へ（charge のあとに 流す）
node record.mjs climax           # 大軍 → 章の ボス（after のあとに 流す）
node record.mjs flags            # 月の ちずの 制圧の旗
node record.mjs nums             # ⚡0 → ⚡165 の 寄り（solve・after のあとに 流す）
CM_BGM=/path/to/bgm_cm2.wav node render.mjs   # → ../out/cm2_catwars.mp4（30MB以下に そろえる）
node sheet.mjs                   # 1秒ごとの 静止画と 一覧
```
同じ名前の コマは あとに 流した ものが 上書きする（上の 順に 流す）。同時に 流すのは 3本まで（4コアの 場合）。
場面・文・区切りの 時刻は `cues.json`。

## 録画の きまり
- おためし＋作りものの セーブ（`saves.mjs`）。子どもの記録・学級コードは 使わない。127.0.0.1 以外への 通信は 止める。
- ⚡は すべて 本当に 解いて ためる（開発用の `__cwGrantEnergy` などは 使わない）。
- 問題カードは 録るために 分数の 単元だけに しぼる（端末内の 設定を 試験的に 入れる）。
