# SANMON:04 の CM（48秒・1920×1080・30fps）

本物のゲーム画面を Playwright で 1コマずつ録り、Remotion で 組み立てる。声なし・文字だけ。
録画素材・曲・node_modules は リポジトリに 入れない。

## 再現の手順

このフォルダで `npm install` しない（`tsc` と Tailwind が node_modules まで読む）。外に写してから動かす。

```bash
REPO=/path/to/syo4-battlemath04pokemon
mkdir -p /tmp/cm1 && cp -r $REPO/cm/sanmon /tmp/cm1/project
# 曲（1:04〜1:52 の 48秒）
ffmpeg -ss 64 -t 48 -i $REPO/public/assets/adventure/audio/battle.mp3 /tmp/cm1/bgm_cm1.wav
# 別の端末で、開発サーバ（ルートで npm ci ずみ）
cd $REPO && npx vite --host 127.0.0.1 --port 5179 --strictPort
# 録画 → 書き出し → 静止画の一覧
cd /tmp/cm1/project && npm install
export CM_REPO=$REPO CM_BGM=/tmp/cm1/bgm_cm1.wav
node record.mjs          # 場面を指定するなら node record.mjs s1 hell（shadow は影の絵づくり。最初は省かない）
node render.mjs          # /tmp/cm1/out/cm1_sanmon.mp4
node sheet.mjs           # /tmp/cm1/out/sheet_1〜4.jpg と stills/
```

ほかに要るもの: Playwright（どこからでも require できる版）、ffmpeg、chrome-headless-shell（場所がちがえば `CM_CHROME`）。
開発サーバの場所は `CM_URL`、コマの置き場は `CM_FRAMES`（既定は `../frames`）。

## ファイル

- `record.mjs` 録画（場面ごと）／`lib.mjs` ブラウザと時計／`saves.mjs` 作りもののセーブ／`lowcam.mjs` 出だしの低いカメラと夕焼け
- `src/timeline.js` どの場面を いつ見せるか・字幕／`src/Cm.jsx` 見た目
- `cues.json` 曲の拍にそろえた 出来事の秒

## 撮るために手を入れている所（ゲームのファイルは 変えない）

- 記録は ぜんぶ 作りもの（名前「ソラ」）。127.0.0.1 以外への通信は すべて止める。
- デモの札・コインやおしらせの帯・一部の操作ボタンを 撮るときだけ CSS で隠す。
- 出だし 7.7秒は、ページの中で three の カメラ・空・霧・光の色を 上書きし、夕日を 足している（`lowcam.mjs`）。
- 開発サーバの `__adv*` で場面へとび、待ち時間は早送り。HP を変えるのは 次の場面へ進めるためだけで、
  「1問でこれだけ減った」ようには 見せない。「当てる前 → 当てた後」の HP は 同じ たたかいの 本物のコマ。
- せいかいの札は 少しあとで出す。文字が出る前の 空の吹き出しは 写さない。地図は 下へ スクロールして撮る。
- 伝説・幻の影は、本物の絵を 真っ黒に つぶしてから 使う（色が 1画素でも 残ると 録画が止まる）。
- 出会う相手と ボールの成功は、撮るときだけ 乱数を固定している。
- 端末に日本語の字がないので、ゲームの字は Zen Kaku Gothic New に 置きかえて録る。
