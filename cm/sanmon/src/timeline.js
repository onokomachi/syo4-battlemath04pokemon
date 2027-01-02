// どの場面を 何秒から 何秒まで 見せるか。秒は 曲の拍（161.9BPM）に そろえる。
import cues from '../cues.json';

export const FPS = cues.fps;
export const F = (t) => Math.round(t * FPS);
export const B = (k) => cues.offset + cues.beatSec * k;

// カメラ：s=寄りの倍率、(x,y)=画面の まん中に 置く 場所（0〜1。はしを こえる分は 自動で 止まる）。
// at は カットの中の 位置（0〜1）。省くと ゆっくり 4% 寄る。
const c = (s, x = 0.5, y = 0.5, at) => ({ s, x, y, at });
const push = (a, b, x = 0.5, y = 0.5) => [c(a, x, y), c(b, x, y)];
const shot = (a, b, o) => ({ from: B(a), to: B(b), ...o });
/** seq の コマ番号：その 録画が 始まった 拍 start から数える */
const seq = (name, start, beat, add = 0) => ({ seq: name, offset: F(B(beat)) - F(B(start)) + add });

const dex = [[51, 53], [53, 55], [55, 58], [58, 61], [61, 64]].map(([a, b], n) => {
  const s = (k) => 1 + (0.1 * (k - 51)) / 13;   // 5段を 通して ゆっくり 寄る（左上の 数字は 切らない）
  return shot(a, b, { still: 'dex' + n, cam: [c(s(a), 0, 0), c(s(b), 0, 0)] });
});

// 伝説・幻の 影（2拍ごとに 2体）
const SIL = [['legend-kazu', 'legend-keisan'], ['legend-shosu', 'legend-bunsu'], ['legend-bai', 'legend-graph'], ['legend-zukei', 'mythical-zero']];

export const SHOTS = [
  // 1
  { from: 0, to: B(12), seq: 's1a', cam: push(1.0, 1.05) },
  shot(12, 20, { seq: 's1b', cam: push(1.0, 1.05, 0.5, 0.55) }),
  // 2：出会い → 問題に 寄る（式 → 答えらん）→ 命中 → HP → 札
  shot(20, 24, { ...seq('s2', 20, 20), cam: push(1.0, 1.015) }),
  shot(24, 27, { ...seq('s2', 20, 24), cam: push(1.0, 1.015) }),
  shot(27, 36, { ...seq('s2', 20, 27), cam: [c(2.1, 0.31, 0.48, 0), c(2.2, 0.31, 0.48, 0.17), c(1.9, 0.76, 0.42, 0.36), c(1.98, 0.76, 0.42, 0.76), c(1.0, 0.5, 0.5, 0.88), c(1.0, 0.5, 0.5, 1)] }),
  shot(36, 38, { ...seq('s2', 20, 36, -1), cam: push(1.6, 1.8, 0.8, 0.28) }),
  shot(38, 39, { seq: 's2', offset: 70, hold: true, cam: push(3.4, 3.5, 0, 0) }),          // 当てる前の HP（同じ たたかいの 本物の コマ）
  shot(39, 40, { seq: 's2', offset: F(B(39)) - F(B(20)), cam: push(3.5, 3.6, 0, 0) }),      // 当てた あと
  shot(40, 42, { ...seq('s2', 20, 40), cam: push(1.08, 1.11, 0.5, 0.6) }),
  // 3：ボール
  shot(42, 44, { ...seq('s3', 42, 42), cam: push(1.08, 1.14) }),
  shot(44, 48, { ...seq('s3', 42, 44), cam: push(1.6, 2.1, 0.5, 0.46) }),
  shot(48, 51, { ...seq('s3', 42, 48), cam: push(1.035, 1.0) }),
  ...dex,
  // 4
  shot(64, 68, { still: 'map', cam: [c(1.7, 0.3, 0.42), c(1.7, 0.7, 0.42)] }),
  shot(68, 70, { seq: 'dojo', cam: push(1.0, 1.05) }),
  shot(70, 72, { seq: 'gym', cam: push(1.0, 1.015) }),
  shot(72, 80, { seq: 'evo', cam: push(1.25, 1.45, 0.5, 0.48) }),
  shot(80, 84, { seq: 'league', cam: push(1.0, 1.1) }),
  // 5
  shot(84, 88, { seq: 'hell', cam: push(2.0, 2.06, 0, 0) }),                                     // 残り時間と 減る帯
  shot(88, 92, { seq: 'hell', offset: F(B(88)) - F(B(84)), cam: push(1.0, 1.015) }), // こうげき −18
  shot(92, 96, { seq: 'god1', cam: push(1.0, 1.05, 0.5, 0.45) }),
  shot(96, 100, { seq: 'god2', cam: push(1.0, 1.02) }),
  shot(100, 102, { seq: 'god3', cam: push(1.0, 1.02) }),
  shot(102, 104, { seq: 'god3', offset: F(B(102)) - F(B(100)), cam: push(1.9, 2.0, 0.74, 0.43) }),   // 3段目の 姿に 寄る
  ...SIL.map((ids, i) => shot(104 + i * 2, 106 + i * 2, { sil: ids })),
  // 6：閉じた町の 札 → 5番・8番・9番が 順に ひらく
  ...[[112, 115, 0], [115, 117, 1], [117, 118, 2], [118, 120, 3]].map(([a, b, n]) => (
    shot(a, b, { still: 'lock' + n, cam: push(1.5 + (a - 112) * 0.004, 1.5 + (b - 112) * 0.004, 0.665, 0.497) })
  )),
  { from: B(120), to: 48, still: 'title', cam: [c(1.52, 0.5, 0.45), c(1.52, 0.5, 0.45)] },
];

export const CAPTIONS = [
  { from: B(4), to: B(17), text: '数から、モンスターが生まれる世界。' },
  { from: B(36), to: B(42), text: 'きみの答えが、技になる。' },
  { from: B(56), to: B(64), text: '図鑑は、202体。' },
  { from: B(64), to: B(84), text: '図鑑がうまるころ、4年の算数もひとめぐり。' },
  { from: B(85), to: B(92), text: '伝説は、ひりつくほど手ごわい。' },
  { from: 41.9, to: 44.6, text: '続きは、勉強でしか開かない。' },
];

// 山場の 白い 一瞬だけ [秒, つよさ]
export const FLASHES = cues.flashes.map(([k, s]) => [B(k), s]);
