// このファイルは単元アプリ syo4-kakunoookisa の src/lib/problemsSpecial.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 操作で 答える 問題：分度器を あわせて はかる（hakaru-measure）／分度器で 角を かく（kaku-angle・kaku-reflex・kaku-tri）。
 *
 * どちらも 手順を 1つずつ 決めさせる 形（分度器の 完全な 再現ではない）。
 *  はかる … ① 中心を どこに あわせる？ → ② 分度器を 回して 0°の 線を 辺に あわせる → ③ どちらの 目もり？ → ④ 読んで 数を 入れる
 *  かく   … （180°をこえる 角は ① 考え方を えらぶ →）② どちらの 目もり？ → ③ 目もりに 点を うつ → ④ 辺を ひく
 * かいた 辺は 座標から 角度を 計算しなおして、正しい 角度 ±1° なら 正解。
 */
import { MISS } from './missTypes';
import { Pt, at, dirOf, ccw, norm360, dist, onProtractor, readOuter, readInner, type Scale } from './angleGeom';
import { rnd, rnd5, pick, shuffle, type Diag } from './problems';

const d = (type: string, msg: string): Diag => ({ type, msg });
export const angleDiff = (a: number, b: number): number => Math.min(ccw(a, b), ccw(b, a));

/* ============================ はかる ============================ */

export const MEASURE_VB = { w: 360, h: 360 };
export const MEASURE_V: Pt = { x: 180, y: 180 };

export interface MeasureProblem {
  level: string;
  kind: 'measure';
  from: number;
  open: number;
  lenA: number;
  lenB: number;
  /** はじめの 分度器の 向き（0°の 線に あっていない） */
  theta0: number;
  text: string;
  hints: [string, string, string];
  explain: string;
}

export function generateMeasure(level: string): MeasureProblem {
  const from = rnd(0, 71) * 5;
  const open = rnd5(15, 165);
  const valid = measurePlacements({ from, open }).map((p) => p.theta);
  let theta0 = rnd(0, 23) * 15;
  for (let g = 0; g < 100 && valid.some((t) => angleDiff(t, theta0) < 40 || angleDiff(t + 180, theta0) < 40); g++) theta0 = rnd(0, 23) * 15;
  return {
    level, kind: 'measure', from, open, lenA: rnd(168, 176), lenB: rnd(168, 176), theta0,
    text: '分度器を つかって、あの 角の 大きさを はかりましょう。',
    hints: [
      'はかる 手順を 思い出そう。①中心を 頂点に ②0°の 線を 辺に ③どちらの 目もりか ④読む。',
      '分度器の 中心の しるしを 頂点に ぴったり あわせよう。底の 線（0°の 線）が 1本の 辺に のるように まわそう。',
      '0°の 線が のった 辺の ところに「0」が ある ほうの 目もりを、もう 1本の 辺が かさなる ところまで 読もう。見当（90°より 大きいか 小さいか）も 大切だよ。',
    ],
    explain: `${open}° だよ。中心を 頂点に、0°の 線を 辺に あわせて、0から 数えた 目もりを 読んだね。`,
  };
}

export function measureGeom(p: Pick<MeasureProblem, 'from' | 'open' | 'lenA' | 'lenB'>): { v: Pt; a: Pt; b: Pt } {
  return { v: MEASURE_V, a: at(MEASURE_V, p.from, p.lenA), b: at(MEASURE_V, p.from + p.open, p.lenB) };
}
/** 角を はかれる ぴったりの 置き方（半直線 A を 右はしに／半直線 B を 左はしに） */
export function measurePlacements(p: Pick<MeasureProblem, 'from' | 'open'>): { theta: number; scale: Scale; base: 'A' | 'B' }[] {
  return [
    { theta: norm360(p.from), scale: 'outer', base: 'A' },
    { theta: norm360(p.from + p.open - 180), scale: 'inner', base: 'B' },
  ];
}
/** ② 向きの かくにん（null なら ぴったり） */
export function checkAlign(p: MeasureProblem, theta: number): { ok: true; scale: Scale } | { ok: false; diag: Diag } {
  for (const pl of measurePlacements(p)) if (angleDiff(pl.theta, theta) < 0.5) return { ok: true, scale: pl.scale };
  const g = measureGeom(p);
  const dA = dirOf(g.v, g.a);
  const dB = dirOf(g.v, g.b);
  const lineOn = (dir: number) => angleDiff(theta, dir) < 0.5 || angleDiff(theta + 180, dir) < 0.5;
  if (lineOn(dA) || lineOn(dB)) {
    return { ok: false, diag: d(MISS.alignWrong, '0°の 線は 辺に のって いるけれど、もう 1本の 辺が 分度器の 半円の 外に 出て いるよ。分度器を 半回転（180°）させて むきを かえよう。') };
  }
  const inside = onProtractor(theta, dA) && onProtractor(theta, dB);
  return { ok: false, diag: d(MISS.zeroLine, inside ? '0°の 線が どちらの 辺にも のって いないよ。底の 線を 1本の 辺に ぴったり あわせよう。' : '底の 線（0°の 線）が 辺に のって いないよ。まわして あわせよう。') };
}
/** ④ 読んだ 数の かくにん */
export function checkReading(p: MeasureProblem, v: number): Diag | null {
  if (v === p.open) return null;
  if (v === 180 - p.open) return d(MISS.inOut, '内がわと 外がわを とりちがえて いないかな。0°の 線が のっている 辺から 数えて 読もう。');
  return d(MISS.zeroLine, '目もりの 数を もう一度 読もう。0°の 線に あわせた 辺から 数えはじめて いるかな。');
}
/** 検査用：分度器を 置いたとき、辺が かさなる 目もりを 座標から 読む */
export function readAtPlacement(p: MeasureProblem, theta: number, scale: Scale): number {
  const g = measureGeom(p);
  const target = measurePlacements(p).find((pl) => pl.scale === scale)!.base === 'A' ? g.b : g.a;
  const phi = dirOf(g.v, target);
  return scale === 'outer' ? readOuter(theta, phi) : readInner(theta, phi);
}

/* ============================ かく ============================ */

export interface DrawTask {
  vertex: Pt;
  /** 与えられた 半直線の 向き */
  baseDir: number;
  /** 1＝反時計まわり（上）、−1＝時計まわり */
  side: 1 | -1;
  /** 分度器で かく 角度（0〜180） */
  target: number;
  /** 分度器の 右はしの 向き */
  theta: number;
  scale: Scale;
  /** かく 半直線の 長さ */
  rayLen: number;
  /** その 辺の 正しい 向き */
  expectDir: number;
  name: string;
  /** かいた 目もりの 点を おく 半径 */
  baseLen: number;
}

export interface DrawProblem {
  level: string;
  kind: 'angle' | 'reflex' | 'tri';
  vb: { w: number; h: number };
  text: string;
  tasks: DrawTask[];
  /** もとの 半直線（または 辺BC）の 線分 */
  baseSeg: [Pt, Pt];
  baseLabel?: { text: string; names: [string, string] };
  /** 180°を こえる 角：かく 角（全体） */
  reflex?: { T: number; plus: number; minus: number };
  /** 三角形：頂点 A（正しい 位置） */
  apex?: Pt;
  tri?: { bc: number; beta: number; gamma: number };
  hints: [string, string, string];
  explain: string;
}

const taskOf = (vertex: Pt, baseDir: number, side: 1 | -1, target: number, rayLen: number, name: string, baseLen = 172): DrawTask => ({
  vertex, baseDir: norm360(baseDir), side, target,
  theta: norm360(side === 1 ? baseDir : baseDir + 180),
  scale: side === 1 ? 'outer' : 'inner',
  rayLen, expectDir: norm360(baseDir + side * target), name, baseLen,
});

export const DRAW_VB = { w: 360, h: 360 };
/** 辺の 長さ（分度器の 半径 165 より すこし 長い） */
export const DRAW_RAY = 172;
/** 三角形を かく とき、いまの 頂点を 中心に 拡大して 見せる 窓（分度器が 画面いっぱいに なる 大きさ） */
export const TRI_WINDOW = 360;
export const triWindow = (v: Pt): { x: number; y: number; w: number; h: number } => ({ x: v.x - TRI_WINDOW / 2, y: v.y - TRI_WINDOW / 2, w: TRI_WINDOW, h: TRI_WINDOW });
export const TRI_VB = { w: 420, h: 340 };

export function generateDrawAngle(level: string): DrawProblem {
  const V: Pt = { x: 180, y: 180 };
  const baseDir = rnd(0, 71) * 5;
  const side: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  const target = rnd5(20, 160);
  const task = taskOf(V, baseDir, side, target, DRAW_RAY, 'O');
  return {
    level, kind: 'angle', vb: DRAW_VB, tasks: [task], baseSeg: [V, at(V, baseDir, DRAW_RAY)],
    text: `頂点Oから 半直線が かいて あります。点線の 矢印の 向きに ${target}°の 角を かきましょう。`,
    hints: [
      '分度器の 中心を 頂点に、0°の 線を 半直線に あわせた 図だよ。0°の 線が 辺と かさなって いる ほうの 目もりを つかおう。',
      '半直線が のっている ほうに「0」の ある 目もりを 見て、かきたい 角度の ところに 点を うとう。',
      '矢印の 向きに ひらいて いく 目もりを 数えよう。反対がわの 目もり（180° − ○°）に 点を うたないように。',
    ],
    explain: `${target}° の 目もりに 点を うって、頂点と むすんだね。0°の 線から 数える 目もりを つかうのが ポイント。`,
  };
}

export function reflexTasks(p: DrawProblem, method: 'plus' | 'minus'): DrawTask[] {
  const t0 = p.tasks[0]!;
  const T = p.reflex!.T;
  if (method === 'plus') {
    // のばした 線（baseDir+180）を 0°の 線に して、そこから T−180 だけ 反時計まわり
    return [taskOf(t0.vertex, t0.baseDir + 180, 1, T - 180, DRAW_RAY, 'O')];
  }
  // もとの 辺から 時計まわりに 360−T
  return [taskOf(t0.vertex, t0.baseDir, -1, 360 - T, DRAW_RAY, 'O')];
}

export function generateDrawReflex(level: string): DrawProblem {
  const V: Pt = { x: 180, y: 180 };
  const baseDir = rnd(0, 71) * 5;
  const T = rnd5(190, 350);
  // 見かけの 問題：もとの 半直線から 反時計まわりに T
  const task = taskOf(V, baseDir, 1, 180, DRAW_RAY, 'O');
  task.expectDir = norm360(baseDir + T);
  task.target = T;
  return {
    level, kind: 'reflex', vb: DRAW_VB, tasks: [task], baseSeg: [V, at(V, baseDir, DRAW_RAY)],
    reflex: { T, plus: T - 180, minus: 360 - T },
    text: `頂点Oから 半直線が かいて あります。点線の 矢印の 向きに ${T}°の 角を かきましょう。（分度器は 180°までしか はかれません）`,
    hints: [
      '分度器で はかれる 大きさに わけて 考えよう。',
      '180°の 一直線を のばして その 先の 角を かくか、1回転 360° から ひいた 角を 反対がわに かくか、2通りの 考え方が あるよ。',
      'どちらでも、分度器で かく 角は 180°より 小さい 角に なるね。',
    ],
    explain: `${T}° ＝ 180° ＋ ${T - 180}° 、または 360° − ${360 - T}° と 考えて かいたね。`,
  };
}

const TRI_ROTS = [-30, -15, 0, 0, 15, 30];

export function generateDrawTri(level: string): DrawProblem {
  const bc = rnd(4, 6);
  const beta = rnd5(30, 75);
  const g = rnd5(30, Math.min(75, 110 - beta));
  const rho = pick(TRI_ROTS) + (Math.random() < 0.5 ? 0 : 180);
  const flip: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  const L = bc * 28;
  const M: Pt = { x: 210, y: 170 };
  const B = at(M, rho + 180, L / 2);
  const C = at(M, rho, L / 2);
  const BA = (L * Math.sin((g * Math.PI) / 180)) / Math.sin(((beta + g) * Math.PI) / 180);
  const A = at(B, rho + flip * beta, BA);
  const CA = (L * Math.sin((beta * Math.PI) / 180)) / Math.sin(((beta + g) * Math.PI) / 180);
  const t1 = taskOf(B, rho, flip, beta, BA * 1.15, 'B', L);
  const t2 = taskOf(C, rho + 180, (flip === 1 ? -1 : 1) as 1 | -1, g, CA * 1.15, 'C', L);
  return {
    level, kind: 'tri', vb: TRI_VB, tasks: [t1, t2], baseSeg: [B, C], baseLabel: { text: `${bc}cm`, names: ['B', 'C'] }, apex: A,
    tri: { bc, beta, gamma: g },
    text: `辺BCが ${bc}cm、角Bが ${beta}°、角Cが ${g}°の 三角形ABCを かきましょう。`,
    hints: [
      '辺BCは もう かいて あるね。BとCに それぞれ 分度器を あてて、角を かこう。',
      'Bで 角Bを、Cで 角Cを かいて、2本の 半直線が 交わった 点が Aだよ。',
      '点Cでは、辺CBが 0°の 線に なるね。分度器の どちらの 目もりを つかうか 気を つけよう。',
    ],
    explain: `辺BCの 両はしに ${beta}° と ${g}° の 角を かいて、交わった 点を Aと したね。`,
  };
}

/** 目もりの 数 m（選んだ 目もり scale）から、かく 辺の 向き */
export const markDirOf = (task: DrawTask, scale: Scale, m: number): number => norm360(scale === 'outer' ? task.theta + m : task.theta + 180 - m);

/** かいた 辺の かくにん（mark の 向き D が 正しい 向きから ±1° 以内か） */
export function checkDraw(task: DrawTask, markDir: number): Diag | null {
  if (angleDiff(markDir, task.expectDir) <= 1 + 1e-9) return null;
  const phi = ccw(task.theta, task.expectDir);
  if (phi <= 180 && angleDiff(markDir, norm360(task.theta + 180 - phi)) <= 1.5) {
    return d(MISS.drawSide, '反対がわの 目もりに 点を うって いるよ。0°の 線が のっている ほうの 目もりで 数えよう。');
  }
  return d(MISS.drawOff, 'かいた 角度が ずれて いるよ。目もりの 数を もう一度 たしかめて、点を うちなおそう。');
}

/** 検査用：かいた 辺（vertex から 向き D に 長さ len）の 先の 点から 角度を 計算する */
export function drawnAngleFromGeom(task: DrawTask, markDir: number): number {
  const end = at(task.vertex, markDir, task.rayLen);
  const dir = dirOf(task.vertex, end);
  return task.side === 1 ? ccw(task.baseDir, dir) : ccw(dir, task.baseDir);
}

export const DRAW_LEVELS = ['kaku-angle', 'kaku-reflex', 'kaku-tri'] as const;
void dist; void shuffle;
