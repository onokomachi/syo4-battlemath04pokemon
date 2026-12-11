// このファイルは単元アプリ syo4-kakunoookisa の src/lib/problems.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 「角の大きさ」（小4）の 問題ジェネレーター集（答え方が「選ぶ」「数を入れる」の もの）。
 * 分度器を 合わせる・角を かく 操作の 問題は problemsSpecial.ts。
 *
 * - imi    : 角の 大きさとは（ひらきぐあい・辺の 長さは 関係ない・直角いくつ分・半回転と 1回転・見当づけ）
 * - hakaru : 分度器で はかる（内がわ・外がわ・読む・手順）
 * - ookii  : 180°より 大きい 角（180°＋○・360°−○・式を えらぶ・分度器と 計算）
 * - kaku   : 角を かく（手順を 選ぶ）／操作は problemsSpecial.ts
 * - jougi  : 三角じょうぎ（30°・60°・45°。ならべた角・かさねた角・つくれる角）
 * - keisan : 計算で 求める（一直線・向かい合う角・1回転・時計・文章題）
 *
 * どのジェネレーターも 純粋（画面を 読まない）。図は figBuild.ts で つくり、fromFig で
 * 「図の 座標だけから 答えを 求めなおす」。scripts/verify-problems.ts が 全レベルを 1万回ずつ 確かめる。
 */
import { MISS } from './missTypes';
import { type Fig, type TriItem, layoutRays, layoutClock, clockAngleOf, layoutTri, interiorAngles } from './figs';
import {
  sec, figAngle, figPlus, figMinus, figStraight, figCross, figAround, figProtr, triSpec,
  unknownValueFromGeom, givenValuesFromGeom, protrReading, twoOpens, unknownSector,
} from './figBuild';

export const rnd = (min: number, max: number): number => Math.floor(Math.random() * (max - min + 1)) + min;
/** 5の 倍数だけ（lo・hi は 5の 倍数） */
export const rnd5 = (lo: number, hi: number): number => rnd(lo / 5, hi / 5) * 5;
export const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;
export function shuffle<T>(a: readonly T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j]!, b[i]!];
  }
  return b;
}
/** 図の 向き（5°きざみ） */
export const rotAny = (): number => rnd(0, 71) * 5;

/* ===================== 共通の型 ===================== */

export interface Diag { type: string; msg: string }

export interface QProblem {
  level: string;
  kind: 'choice' | 'num';
  /** 問題文（答えを 含まない） */
  text: string;
  big?: string;
  fig?: Fig;
  /** 正解の あとに 見せる 図 */
  after?: Fig;
  choices?: string[];
  answerIndex?: number;
  /** 選択肢ごとの まちがいの 型（正解の 位置は null） */
  choiceDiag?: (Diag | null)[];
  answer?: number;
  unit?: string;
  diagnose?: (v: number) => Diag | null;
  hints: [string, string, string];
  explain: string;
  /** けいさんらんを 出すか（暗算では 厳しい 計算が ある 画面だけ。角度の 単元では 3つの 角を ひく 計算だけ） */
  scratch?: boolean;
  /** 検査用：図の 座標だけから 答えを 求めなおす（num は 数、choice は 正解の ことば） */
  fromFig?: (fig: Fig) => number | string;
  /** 検査用：そのほかの 整合の 点検（エラーなら 文を 返す） */
  check?: (p: QProblem) => string | null;
}

export const OTHER: Diag = { type: MISS.other, msg: '' };

interface Opt { text: string; diag?: Diag | null }
/** 正解と まちがいの 選択肢を まぜて 返す */
export function mkChoice(correct: string, wrongs: Opt[]): Pick<QProblem, 'choices' | 'answerIndex' | 'choiceDiag'> {
  const items = shuffle([{ text: correct, diag: null as Diag | null }, ...wrongs.map((w) => ({ text: w.text, diag: w.diag ?? OTHER }))]);
  return { choices: items.map((x) => x.text), answerIndex: items.findIndex((x) => x.diag === null), choiceDiag: items.map((x) => x.diag) };
}
const d = (type: string, msg: string): Diag => ({ type, msg });

/* ===================== ① 角の 大きさとは ===================== */

const NAMES = ['あ', 'い'];
export function two(opA: number, opB: number, lA: number, lB: number): Fig {
  return {
    t: 'two',
    a: { from: rotAny(), open: opA, l1: lA, l2: lA, name: NAMES[0]! },
    b: { from: rotAny(), open: opB, l1: lB, l2: lB, name: NAMES[1]! },
  };
}
const MSG_LEN = '辺の 長さに 目を うばわれて いないかな。角の 大きさは 辺の ひらきぐあいで 決まるよ。';

function genHiraki(level: string): QProblem {
  const a = rnd5(20, 150);
  let b = rnd5(20, 150);
  while (Math.abs(a - b) < 15) b = rnd5(20, 150);
  const counter = Math.random() < 0.6; // 大きい 角の ほうが 辺が みじかい（はんれい）
  const bigIsA = a > b;
  const short = rnd(40, 52);
  const long = short + rnd(22, 26);
  const lenBig = counter ? short : rnd(40, 78);
  const lenSmall = counter ? long : rnd(40, 78);
  const lA = bigIsA ? lenBig : lenSmall;
  const lB = bigIsA ? lenSmall : lenBig;
  const fig = two(a, b, lA, lB);
  const longerIsA = lA > lB;
  const ch = mkChoice(bigIsA ? 'あの 角' : 'いの 角', [
    { text: bigIsA ? 'いの 角' : 'あの 角', diag: (bigIsA ? lB > lA : lA > lB) ? d(MISS.lengthBig, MSG_LEN) : OTHER },
    { text: 'どちらも 同じ 大きさ', diag: OTHER },
  ]);
  void longerIsA;
  return {
    level, kind: 'choice', text: 'あと いの 角では、どちらが 大きいですか。', fig, ...ch,
    hints: [
      '辺の 長さでは なく、2本の 辺の ひらきぐあいを 見くらべよう。',
      '紙に 角を うつしとって かさねると くらべられるよ。辺を のばしても 角の 大きさは かわらないね。',
      '2本の 辺の あいだが 大きく ひらいて いる ほうが 大きい 角だよ。',
    ],
    explain: `ひらきぐあいが 大きい ${bigIsA ? 'あ' : 'い'}の 角が 大きいよ。辺の 長さは 角の 大きさに かんけい ないんだ。`,
    fromFig: (f) => { const [x, y] = twoOpens(f as Extract<Fig, { t: 'two' }>); return x > y ? 'あの 角' : 'いの 角'; },
  };
}

function genNagasa(level: string): QProblem {
  if (Math.random() < 0.6) {
    // おなじ 大きさで 辺の 長さだけ ちがう
    const open = rnd5(25, 150);
    const l1 = rnd(40, 52);
    const l2 = l1 + rnd(22, 26);
    const [lA, lB] = Math.random() < 0.5 ? [l1, l2] : [l2, l1];
    const ch = mkChoice('どちらも 同じ 大きさ', [
      { text: 'あの 角が 大きい', diag: lA > lB ? d(MISS.lengthBig, MSG_LEN) : OTHER },
      { text: 'いの 角が 大きい', diag: lB > lA ? d(MISS.lengthBig, MSG_LEN) : OTHER },
    ]);
    return {
      level, kind: 'choice', text: 'あと いの 角を くらべます。どちらが 大きいですか。', fig: two(open, open, lA, lB), ...ch,
      hints: ['辺の 長さは ちがうけれど、ひらきぐあいは どうかな。', '角を 紙に うつして かさねて みよう。辺は のばせるね。', '辺を のばして 長さを そろえて 考えよう。'],
      explain: '辺の 長さが ちがっても、ひらきぐあいが 同じなら 角の 大きさは 同じだよ。',
      fromFig: (f) => { const [x, y] = twoOpens(f as Extract<Fig, { t: 'two' }>); return Math.abs(x - y) < 0.01 ? 'どちらも 同じ 大きさ' : x > y ? 'あの 角が 大きい' : 'いの 角が 大きい'; },
    };
  }
  // あの 辺を 長く のばしたものが い
  const open = rnd5(25, 150);
  const l1 = rnd(36, 46);
  const l2 = l1 + rnd(26, 32);
  const fig = two(open, open, l1, l2);
  const ch = mkChoice('かわらない', [
    { text: '大きくなった', diag: d(MISS.lengthBig, MSG_LEN) },
    { text: '小さくなった', diag: OTHER },
  ]);
  return {
    level, kind: 'choice', text: 'いは、あの 角の 辺を 長く のばした ものです。角の 大きさは どう なりましたか。', fig, ...ch,
    hints: ['辺を のばすと 長く なるのは 何かな。', '辺の 開き方は のばす 前と あとで ちがうかな。', '角の 大きさは 辺の ひらきぐあいで 決まるよ。'],
    explain: '辺を 長く のばしても、ひらきぐあいは 同じ。角の 大きさは かわらないよ。',
    fromFig: (f) => { const [x, y] = twoOpens(f as Extract<Fig, { t: 'two' }>); return Math.abs(x - y) < 0.01 ? 'かわらない' : '大きくなった'; },
  };
}

/** 直角が n こ ならんだ 角 あ */
function figRightN(n: number, s: number): Fig {
  const rays = [0, 90, 180, 270].map((k) => ({ dir: (s + k) % 360, len: 86, dashed: false }));
  const sectors = [];
  const cnt = n === 4 ? 4 : n;
  for (let i = 0; i < cnt; i++) sectors.push(sec(i, (i + 1) % 4, 90, { right: true }));
  if (n === 4) sectors.push(sec(0, 0, 360, { unknown: true, r: 46 }));
  else sectors.push(sec(0, n, 90 * n, { unknown: true, r: 46 }));
  return { t: 'rays', rays: n === 4 ? rays : rays.slice(0, n + 1), sectors };
}

function genChoku(level: string): QProblem {
  const n = pick([2, 3, 4]);
  const s = rotAny();
  const fig = figRightN(n, s);
  const ko = Math.random() < 0.5;
  const hints: [string, string, string] = ko
    ? ['小さな 四角い しるしは 直角（90°）を あらわすよ。', '直角が いくつ ならんで いるか 数えよう。', '「あ」は 直角の 何こ分に あたるかな。']
    : ['小さな 四角い しるしは 直角（90°）だよ。', '直角が いくつ ならんで いるか 数えよう。', '直角の こ数 × 90° で 角度に なるよ。'];
  return {
    level, kind: 'num', fig,
    text: ko ? 'あの 角は、直角 何こ分ですか。' : pick(['あの 角は 何度ですか。（直角は 90°）', '直角が ならんで います。あの 角は 何度ですか。']),
    answer: ko ? n : 90 * n, unit: ko ? 'こ分' : '°',
    diagnose: (v) => (ko
      ? (v === 90 * n ? d(MISS.rightCount, '角度を 答えて いるよ。「直角 何こ分」の こ数を 答えよう。') : Math.abs(v - n) === 1 ? d(MISS.rightCount, '直角の 四角い しるしを 1つずつ 数えなおそう。') : null)
      : (v === n ? d(MISS.rightCount, 'それは 直角の こ数だよ。直角 1こ分は 90° だから、こ数 × 90 だね。') : v % 90 === 0 && v !== 90 * n ? d(MISS.rightCount, '直角の こ数を もう一度 数えて、90 を かけよう。') : null)),
    hints,
    explain: ko ? `直角が ${n}こ ならんで いるので、直角 ${n}こ分だよ。` : `直角 ${n}こ分で 90° × ${n} ＝ ${90 * n}° だよ。`,
    fromFig: (f) => (unknownValueFromGeom(f) / (ko ? 90 : 1)),
  };
}

function genKaiten(level: string): QProblem {
  const V = pick([90, 180, 270, 360]);
  const s = rotAny();
  const fig: Fig = V === 360
    ? { t: 'rays', rays: [{ dir: s, len: 86 }], sectors: [sec(0, 0, 360, { unknown: true, r: 40 })] }
    : { t: 'rays', rays: [{ dir: s, len: 86 }, { dir: (s + V) % 360, len: 86 }], sectors: [sec(0, 1, V, { unknown: true, r: 38 })] };
  const label = (v: number) => (v === 90 ? '90°（直角）' : v === 180 ? '180°（半回転）' : v === 270 ? '270°（直角 3こ分）' : '360°（1回転）');
  const ch = mkChoice(label(V), [90, 180, 270, 360].filter((v) => v !== V).map((v) => ({
    text: label(v),
    diag: (V === 180 && v === 360) || (V === 360 && v === 180) ? d(MISS.turnMix, '半回転は 1回転の 半分、180°だよ。1回転は 360° だね。') : OTHER,
  })));
  return {
    level, kind: 'choice', fig, text: '図の あの 角の 大きさは どれですか。', ...ch,
    hints: ['直角（90°）の 何こ分に あたるか 考えよう。', '一直線に なって いたら 半回転、ぐるっと 1まわりなら 1回転だよ。', '弧の 向きを 目で たどって、直角の 何こ分か 数えよう。'],
    explain: `あの 角は ${label(V)} だよ。半回転は 180°、1回転は 360°。`,
    fromFig: (f) => label(Math.round(unknownValueFromGeom(f))),
  };
}

function genKentou(level: string): QProblem {
  const s = rotAny();
  if (Math.random() < 0.5) {
    const v = Math.random() < 0.15 ? 90 : pick([rnd5(20, 75), rnd5(105, 165)]);
    const fig = figAngle(s, v, { unknown: true, l1: 88, l2: 88 });
    const ans = v < 90 ? '直角より 小さい' : v > 90 ? '直角より 大きい' : 'ちょうど 直角';
    const ch = mkChoice(ans, ['直角より 大きい', '直角より 小さい', 'ちょうど 直角'].filter((t) => t !== ans).map((t) => ({ text: t })));
    return {
      level, kind: 'choice', fig, text: '図の あの 角は、直角（90°）より 大きいですか、小さいですか。', ...ch,
      hints: ['直角は 三角じょうぎの かどの 角。紙の かどを あてる つもりで 見よう。', 'ひらきぐあいが 直角より 広いか せまいか 見くらべよう。', '90°の 角の ひらきを 思いうかべて くらべよう。'],
      explain: `あの 角は ${ans}。はかる 前に 見当を つけておくと、読みまちがいに 気づけるよ。`,
      fromFig: (f) => { const x = unknownValueFromGeom(f); return x < 89.99 ? '直角より 小さい' : x > 90.01 ? '直角より 大きい' : 'ちょうど 直角'; },
    };
  }
  const opts = [30, 60, 90, 120, 150];
  const near = pick(opts);
  const v = near + rnd(-7, 7);
  const fig = figAngle(s, v, { unknown: true, l1: 88, l2: 88 });
  const others = shuffle(opts.filter((o) => o !== near)).slice(0, 3);
  const txt = (o: number) => `${o}°`;
  const ch = mkChoice(txt(near), others.map((o) => ({ text: txt(o) })));
  return {
    level, kind: 'choice', fig, text: '図の あの 角は、およそ 何度ですか。いちばん 近い ものを えらぼう。', ...ch,
    hints: ['直角（90°）や 半回転（180°）と くらべて みよう。', '直角の 半分は 45°、その まわりを 目安に しよう。', '90°より 大きいか 小さいかで、まず はんいを しぼろう。'],
    explain: `あの 角は ${txt(near)} に 近いよ。はかる 前の 見当づけだね。`,
    fromFig: (f) => { const x = unknownValueFromGeom(f); return txt(opts.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a))); },
  };
}

const EXPLAIN_TRUE: { t: string; fig: () => Fig }[] = [
  { t: '角の 大きさは、辺の ひらきぐあいで 決まる。', fig: () => two(60, 60, 50, 80) },
  { t: '辺を 長く のばしても、角の 大きさは かわらない。', fig: () => { const o = rnd5(40, 120); return two(o, o, 45, 80); } },
  { t: '直角 2こ分の 角は 180° で、一直線に なる。', fig: () => figRightN(2, rotAny()) },
  { t: '1回転の 角は 360° で、直角 4こ分に あたる。', fig: () => figRightN(4, rotAny()) },
  { t: '分度器で はかる ときは、中心を 頂点に、0°の 線を 辺に あわせる。', fig: () => figProtr(rotAny(), rnd5(30, 150), 'A') },
  { t: '180°より 大きい 角は、180°＋○° や 360°−○° で 求められる。', fig: () => figMinus(rnd5(40, 140), rotAny(), false) },
  { t: '2本の 直線が 交わって できる 向かい合う 角は、同じ 大きさに なる。', fig: () => figCross(rotAny(), rnd5(30, 80), ['given', null, null, 'unknown']) },
];
const EXPLAIN_FALSE: { t: string; diag: Diag }[] = [
  { t: '辺が 長い ほど、角は 大きい。', diag: d(MISS.lengthBig, MSG_LEN) },
  { t: '半回転の 角は 360° である。', diag: d(MISS.turnMix, '半回転は 180°、1回転が 360° だよ。') },
  { t: '分度器は、外がわの 目もりだけを いつでも 読めば よい。', diag: d(MISS.inOut, '0°の 線が のっている 辺から 数える ほうの 目もりを 読むよ。内がわの ことも あるね。') },
  { t: '分度器は、中心を 辺の はしに あわせて はかる。', diag: d(MISS.centerWrong, '分度器の 中心は 角の 頂点に あわせるよ。') },
  { t: '向かい合う 角を たすと 180° に なる。', diag: d(MISS.oppLine, '向かい合う 角は 同じ 大きさ。たして 180° に なるのは となり合う 角だよ。') },
  { t: '180°より 大きい 角は、分度器では はかれないので 大きさを 数で あらわせない。', diag: OTHER },
  { t: '直角 3こ分の 角は 180° である。', diag: d(MISS.rightCount, '直角 1こ分は 90° だから、3こ分は 270° だね。') },
  { t: '1回転の 角は 直角 2こ分に あたる。', diag: d(MISS.turnMix, '1回転は 直角 4こ分、360° だよ。') },
  { t: '180°より 大きい 角は、180°から ○°を ひいて 求める。', diag: d(MISS.plusMinus, '180°より 大きい 角は 180°に たすか、360°から ひいて 求めるよ。') },
];

function genExplain(level: string): QProblem {
  const tr = pick(EXPLAIN_TRUE);
  const fs = shuffle(EXPLAIN_FALSE).slice(0, 2);
  const ch = mkChoice(tr.t, fs.map((f) => ({ text: f.t, diag: f.diag })));
  return {
    level, kind: 'choice', fig: tr.fig(), text: pick(['角に ついて、正しい 説明は どれですか。', '角の 大きさに ついて、正しく 言って いる ものを えらぼう。']), ...ch,
    hints: ['ほんとうかどうか、図に あてはめて たしかめよう。', '角の 大きさは 何で 決まるか 思い出そう。', '直角・半回転・1回転の 大きさ（90°・180°・360°）を 思い出そう。'],
    explain: `正しいのは「${tr.t}」だよ。`,
  };
}

/* ===================== ② 分度器で はかる ===================== */

function placedProtr(): { fig: Extract<Fig, { t: 'protr' }>; from: number; open: number; base: 'A' | 'B' } {
  const from = rotAny();
  const open = rnd5(15, 165);
  const base = Math.random() < 0.5 ? 'A' : 'B';
  return { fig: figProtr(from, open, base) as Extract<Fig, { t: 'protr' }>, from, open, base };
}

function genScale(level: string): QProblem {
  const { fig, base } = placedProtr();
  const ans = base === 'A' ? '外がわの 目もり' : '内がわの 目もり';
  const ch = mkChoice(ans, [{ text: base === 'A' ? '内がわの 目もり' : '外がわの 目もり', diag: d(MISS.scalePick, '0°の 線の ところに「0」が ある ほうの 目もりを 読むんだよ。') }]);
  return {
    level, kind: 'choice', fig, text: '分度器の 0°の 線に ぴったり かさなって いる 辺から 数えます。どちらの 目もりを 読みますか。', ...ch,
    hints: ['分度器の 底の 線（0°の 線）が かさなって いる 辺は どちらかな。', 'その 辺の ところに「0」が 書いて ある 目もりが、数えはじめる 目もりだよ。', '外がわと 内がわの どちらの「0」が その 辺に あるか 見よう。'],
    explain: `0°の 線が のった 辺の ところに「0」が ある ${ans}を 読むよ。`,
    fromFig: (f) => (protrReading(f as Extract<Fig, { t: 'protr' }>)!.scale === 'outer' ? '外がわの 目もり' : '内がわの 目もり'),
  };
}

function genRead(level: string): QProblem {
  const { fig, open } = placedProtr();
  return {
    level, kind: 'num', fig, text: '分度器を あてた 角の 大きさを 読みましょう。', answer: open, unit: '°',
    diagnose: (v) => (v === 180 - open ? d(MISS.inOut, '内がわと 外がわを とりちがえて いないかな。0°の 線が のっている ほうの 目もりを 読もう。') : null),
    hints: ['0°の 線が のっている 辺は どちらかな。そこから 数えはじめる 目もりを 見よう。', 'はかる 前に 見当を つけよう。直角（90°）より 大きい？ 小さい？', '読んだ 数が 見当と あって いるか たしかめよう。'],
    explain: `0°の 線から 数えて ${open}° だよ。見当と あって いるか たしかめる ことも 大切だね。`,
    fromFig: (f) => protrReading(f as Extract<Fig, { t: 'protr' }>)!.reading,
  };
}

const STEP_A = [
  ['分度器の 中心を、角の 頂点に あわせる', '角の 頂点に、分度器の 中心を ぴったり あわせる'],
  ['分度器の 0°の 線を、角の 1つの 辺に あわせる', '分度器の 底の 線（0°の 線）を 辺に のせる'],
  ['0°の 線が のっている 辺から 数えて、もう 1つの 辺が かさなる 目もりを 見る', '内がわか 外がわかを 決めて、もう 1つの 辺が かさなる 目もりを 見つける'],
  ['かさなった 目もりの 数を 読む', '目もりの 数を 読んで、角の 大きさを 答える'],
];
const KANA = ['ア', 'イ', 'ウ', 'エ'];

export function orderPerms(): number[][] {
  const out: number[][] = [];
  const rec = (cur: number[], rest: number[]) => { if (!rest.length) { out.push(cur); return; } rest.forEach((x, i) => rec([...cur, x], rest.filter((_, k) => k !== i))); };
  rec([], [0, 1, 2, 3]);
  return out;
}

/** 手順の 問題の 共通の つくり。steps は 正しい じゅんの 文。wrongOk は まちがいの ならびの 条件 */
function orderProblem(level: string, steps: string[], fig: Fig | undefined, wrongOk: (perm: number[]) => boolean, nthChoices: number[], head: string, explain: string): QProblem {
  const n = steps.length;
  const label = shuffle([...Array(n).keys()]); // step i の ラベル番号
  const mark = (i: number) => KANA[label[i]!]!;
  const list = [...Array(n).keys()].map((k) => label.indexOf(k)).map((i) => `${KANA[label.indexOf(i)] ?? ''}`); void list;
  // 一覧は ラベルの じゅんに ならべる
  const byLabel = [...Array(n).keys()].sort((x, y) => label[x]! - label[y]!);
  const listText = byLabel.map((i) => `${mark(i)}：${steps[i]}`).join('\n');
  const hints: [string, string, string] = ['はじめに 何を きめて おかないと 先に すすめないか 考えよう。', '「はかる・かく 場所を きめる」→「分度器を あてる」→「目もりを つかう」の 流れだよ。', '最後は 読む（または 線を むすぶ）作業だよ。'];
  if (nthChoices.length > 0 && Math.random() < 0.45) {
    const k = pick(nthChoices);
    const others = shuffle([...Array(n).keys()].filter((i) => i !== k)).slice(0, 2);
    const ch = mkChoice(mark(k), others.map((i) => ({ text: mark(i), diag: d(MISS.stepWrong, 'じゅんばんを もう一度 たしかめよう。さいしょに 決める ことから 順に 考えるよ。') })));
    return { level, kind: 'choice', fig, text: `${head}\n${listText}\n${k + 1}番目に する ことは どれですか。`, ...ch, hints, explain };
  }
  const wrongs = shuffle(orderPerms().filter(wrongOk)).slice(0, 2);
  const str = (perm: number[]) => perm.map((i) => mark(i)).join(' → ');
  const ch = mkChoice(str([...Array(n).keys()]), wrongs.map((w) => ({ text: str(w), diag: d(MISS.stepWrong, 'じゅんばんを もう一度 たしかめよう。さいしょに 決める ことから 順に 考えるよ。') })));
  return { level, kind: 'choice', fig, text: `${head}\n${listText}\n正しい じゅんばんは どれですか。`, ...ch, hints, explain };
}

function genOrderHakaru(level: string): QProblem {
  const steps = STEP_A.map((s) => pick(s));
  return orderProblem(level, steps, placedProtr().fig, (p) => p.indexOf(2) < Math.max(p.indexOf(0), p.indexOf(1)) || p.indexOf(3) < p.indexOf(2), [0, 1, 2, 3],
    '分度器で 角の 大きさを はかる 手順です。', '中心を 頂点に あわせ、0°の 線を 辺に あわせてから 目もりを 見て 読む じゅんだよ。');
}

/* ===================== ③ 180°より 大きい 角 ===================== */

const xVals = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85];
function genPlus(level: string): QProblem {
  const x = pick(xVals);
  const fig = figPlus(x, rotAny(), Math.random() < 0.5);
  return {
    level, kind: 'num', fig, text: pick(['あの 角は 何度ですか。（一直線は 180°）', '点線は 一直線を つくる ための 線です。あの 角は 何度ですか。']), answer: 180 + x, unit: '°',
    diagnose: (v) => (v === x ? d(MISS.supp, '○°は あの 角の 一部分だよ。一直線の 180° を 合わせた 大きさを 答えよう。') : v === 180 - x ? d(MISS.supp, '180°より 大きい 角を 求めて いるよ。ひくのでは なく たそう。') : v === 360 - x ? d(MISS.plusMinus, '図では 一直線（180°）に ○°を たす 形だよ。360° から ひく のでは ないね。') : null),
    hints: ['点線を のばすと 一直線に なるね。一直線の 角は 何度かな。', 'あの 角は、一直線の 180°と、○°の 角を あわせた 大きさだよ。', '180° に ○° を たし算 しよう。'],
    explain: `あの 角は 180° と ${x}° を あわせた 大きさだから、180° ＋ ${x}° ＝ ${180 + x}° だよ。`,
    fromFig: (f) => unknownValueFromGeom(f),
    check: (p) => (givenValuesFromGeom(p.fig!)[0] === undefined ? '図に given が ない' : null),
  };
}

const yVals = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 100, 105, 110, 115, 120, 125, 130, 135, 140, 145, 150, 155, 160, 165, 170];
function genMinus(level: string): QProblem {
  const y = pick(yVals);
  const fig = figMinus(y, rotAny(), Math.random() < 0.5);
  return {
    level, kind: 'num', fig, text: '大きい ほうの 角 あは 何度ですか。（1回転は 360°）', answer: 360 - y, unit: '°',
    diagnose: (v) => (v === y ? d(MISS.supp, '小さい ほうの 角の 大きさ だよ。大きい ほうの 角 あを 求めよう。') : v === 180 - y ? d(MISS.supp, '180°から ひくと 180°より 小さい 角に なるよ。1回転 360° から ひこう。') : v === 180 + y ? d(MISS.plusMinus, '1回転 360° から ○° を ひく 形だよ。180° に たす のでは ないね。') : null),
    hints: ['1回転の 角は 何度かな。', '1回転から、小さい ほうの 角を ひくと、のこりの 大きい ほうの 角に なるよ。', '360° から ○° を ひき算 しよう。'],
    explain: `1回転 360° から 小さい ほうの ${y}° を ひいて、360° − ${y}° ＝ ${360 - y}° だよ。`,
    fromFig: (f) => unknownValueFromGeom(f),
  };
}

function genWhich(level: string): QProblem {
  const plus = Math.random() < 0.5;
  const s = rotAny();
  if (plus) {
    const x = pick(xVals);
    const val = (e: string) => e;
    const correct = `180° ＋ ${x}°`;
    const pool: Opt[] = [
      { text: `180° − ${x}°`, diag: d(MISS.exprMix, '180° より 大きい 角を 求めるのに、ひく 式は つかえないよ。') },
      { text: `360° − ${x}°`, diag: d(MISS.plusMinus, '図の ○° は 一直線の つづきの 角。360° から ひく 式では ないよ。') },
      { text: `90° ＋ ${x}°`, diag: OTHER },
    ];
    const ch = mkChoice(val(correct), shuffle(pool).slice(0, 2));
    return {
      level, kind: 'choice', fig: figPlus(x, s, Math.random() < 0.5), text: 'あの 角の 大きさを 求める 式は どれですか。', ...ch,
      hints: ['点線を 見て、一直線（180°）が どこに あるか さがそう。', 'あの 角は 180° より 大きいね。たす？ ひく？', 'あの 角は、180° と ○° を あわせた 角だよ。'],
      explain: `あの 角は 一直線の 180° に ${x}° を たした 角だから、180° ＋ ${x}° だよ。`,
      fromFig: (f) => `180° ＋ ${Math.round(givenValuesFromGeom(f)[0]!)}°`,
    };
  }
  const y = pick(yVals.filter((v) => v !== 90));
  const correct = `360° − ${y}°`;
  const pool: Opt[] = [
    { text: `180° − ${y}°`, diag: d(MISS.supp, '180°から ひくと、180°より 小さい 角の 式に なるよ。') },
    { text: `180° ＋ ${y}°`, diag: d(MISS.plusMinus, '1回転 360° から 小さい 角を ひく 形だよ。') },
    { text: `${y}° ＋ 90°`, diag: OTHER },
  ];
  const ch = mkChoice(correct, shuffle(pool).slice(0, 2));
  return {
    level, kind: 'choice', fig: figMinus(y, s, Math.random() < 0.5), text: '大きい ほうの 角 あの 大きさを 求める 式は どれですか。', ...ch,
    hints: ['2本の 辺が まわりを 1周 すると 何度かな。', '小さい ほうの 角を 1回転から ひくと どうなるかな。', '大きい ほうの 角は、1回転から 小さい ほうの 角を ひいた のこりだよ。'],
    explain: `大きい ほうの 角は 1回転の 360° から 小さい ほうの ${y}° を ひくので、360° − ${y}° だよ。`,
    fromFig: (f) => `360° − ${Math.round(givenValuesFromGeom(f)[0]!)}°`,
  };
}

function genOokiiMeasure(level: string): QProblem {
  const from = rotAny();
  const y = rnd5(20, 170);
  const base = Math.random() < 0.5 ? 'A' : 'B';
  const fig = figProtr(from, y, base, [sec(1, 0, 360 - y, { unknown: true, r: 46 })]) as Extract<Fig, { t: 'protr' }>;
  return {
    level, kind: 'num', fig, text: '分度器を あてて、小さい ほうの 角を はかりました。あの 大きい ほうの 角は 何度ですか。', answer: 360 - y, unit: '°',
    scratch: true,
    diagnose: (v) => (v === y ? d(MISS.supp, '分度器で 読んだ のは 小さい ほうの 角だよ。大きい ほうの 角 あを 求めよう。') : v === 180 + y ? d(MISS.inOut, '内がわと 外がわを とりちがえて 読んで いないかな。0°の 線から 数えよう。') : v === 360 - (180 - y) ? d(MISS.inOut, '内がわと 外がわを とりちがえて 読んで いないかな。') : null),
    hints: ['まず 分度器で 小さい ほうの 角を 読もう。0°の 線から 数えるよ。', '分度器で はかれるのは 180° までだね。大きい ほうの 角は 1回転から のこりを ひいて 求めよう。', '読んだ 数を 360° から ひき算 しよう。'],
    explain: `小さい ほうの 角は ${y}°。360° − ${y}° ＝ ${360 - y}° だよ。`,
    fromFig: (f) => 360 - protrReading(f as Extract<Fig, { t: 'protr' }>)!.reading,
  };
}

/* ===================== ④ かく（手順） ===================== */

const STEP_K = [
  ['頂点に なる 点を うって、0°の 線に する 半直線を ひく', 'まず 頂点の 点と、もとに なる 半直線を かく'],
  ['分度器の 中心を 頂点に、0°の 線を 半直線に あわせる', '分度器の 中心と 0°の 線を、頂点と 半直線に ぴったり あわせる'],
  ['かきたい 角度の 目もりの ところに 点を うつ（内がわか 外がわか まちがえない）', '0°の 線から 数えた ほうの 目もりで、かきたい 角度の ところに 点を うつ'],
  ['頂点と うった 点を 直線で むすぶ', '頂点から うった 点を とおる 半直線を ひく'],
];
const STEP_T = [
  ['辺BCを かく', 'まず 長さを 決めた 辺BCを かく'],
  ['点Bに 分度器を あてて、角Bの 大きさの ところに 点を うち、Bから 半直線を ひく', 'Bを 頂点に して 角Bを かく（半直線を ひく）'],
  ['点Cに 分度器を あてて、角Cの 大きさの ところに 点を うち、Cから 半直線を ひく', 'Cを 頂点に して 角Cを かく（半直線を ひく）'],
  ['2本の 半直線が 交わった 点を Aと して、AとB・Cを 直線で むすぶ', '半直線が 交わった 点が 頂点A。ABとACを 直線で かいて 完成させる'],
];

export function triPolyFig(bc: number, beta: number, gamma: number): Extract<Fig, { t: 'poly' }> {
  const k = 26; // 1cm
  const L = bc * k;
  const B = { x: 0, y: 0 };
  const C = { x: L, y: 0 };
  const rb = (beta * Math.PI) / 180;
  const rc = (gamma * Math.PI) / 180;
  const ax = (L * Math.tan(rc)) / (Math.tan(rb) + Math.tan(rc));
  const ay = ax * Math.tan(rb);
  const A = (Math.abs(beta - 90) < 0.01) ? { x: 0, y: -(L * Math.tan(rc)) } : (Math.abs(gamma - 90) < 0.01 ? { x: L, y: -(L * Math.tan(rb)) } : { x: ax, y: -ay });
  return { t: 'poly', pts: [A, B, C], names: ['A', 'B', 'C'], angText: [null, `${beta}°`, `${gamma}°`], sideText: [{ a: 1, b: 2, text: `${bc}cm` }] };
}

function genOrderKaku(level: string): QProblem {
  const r = Math.random();
  if (r < 0.34) {
    const target = rnd5(25, 155);
    const fig = figAngle(rotAny(), target, { l1: 88, l2: 88 });
    const steps = STEP_K.map((s) => pick(s));
    const p = orderProblem(level, steps, fig, (perm) => perm.indexOf(2) < Math.max(perm.indexOf(0), perm.indexOf(1)) || perm.indexOf(3) < perm.indexOf(2), [0, 1, 2, 3],
      `分度器で ${target}°の 角を かく 手順です。`, '頂点と 半直線を かき、分度器を あわせて 目もりに 点を うち、最後に 直線で むすぶ じゅんだよ。');
    return p;
  }
  if (r < 0.67) {
    const bc = rnd(4, 7);
    const beta = rnd5(35, 75);
    const gamma = rnd5(35, 75);
    const fig = triPolyFig(bc, beta, gamma);
    const steps = STEP_T.map((s) => pick(s));
    return orderProblem(level, steps, fig, (perm) => perm[0] !== 0 || perm[3] !== 3, [0, 3],
      `辺BCが ${bc}cm、角Bが ${beta}°、角Cが ${gamma}°の 三角形ABCを かく 手順です。`, '1つの 辺を かいてから 両はしに 角を かき、交わった 点を 頂点に する じゅんだよ。');
  }
  const T = rnd5(190, 350);
  const m1 = `180° の 線を のばして、その 線から ${T - 180}° の 角を かく`;
  const m2 = `もとの 辺の 反対がわに ${360 - T}° の 角を かく`;
  const correct = pick([m1, m2]);
  const wrongs: Opt[] = shuffle([
    { text: `分度器の ${T}° の 目もりに 点を うつ`, diag: d(MISS.other, '分度器には 180° までしか 目もりが ないよ。') },
    { text: `${T - 180}° の 角を そのまま かく`, diag: d(MISS.supp, '180°より 大きい 角を かく 話だよ。180° との ちがいを つかおう。') },
    { text: `${T}° ÷ 2 ＝ ${T / 2}° の 角を かく`, diag: OTHER },
  ]).slice(0, 2);
  const ch = mkChoice(correct, wrongs);
  const fig: Fig = { t: 'rays', rays: [{ dir: rotAny(), len: 88 }, { dir: rotAny(), len: 88 }], sectors: [] };
  const s = rotAny();
  const fig2: Fig = { t: 'rays', rays: [{ dir: s, len: 88 }, { dir: s + T, len: 88 }], sectors: [sec(0, 1, T, { r: 40 })] };
  void fig;
  return {
    level, kind: 'choice', fig: fig2, text: `${T}°の 角を かきます。分度器では 180°までしか はかれません。どう かけば よいですか。`, ...ch,
    hints: ['分度器で かける のは 180°までだね。', '180°を こえた ぶんだけ、または 1回転 360° の のこりを つかおう。', 'どちらも 分度器で かける 大きさの 角に なおして 考えよう。'],
    explain: `${T}° ＝ 180° ＋ ${T - 180}°、または 360° − ${360 - T}° と 考えて かくよ。`,
  };
}

/* ===================== ⑤ 三角じょうぎ ===================== */

export function triItem(kind: 'A' | 'B', labels: (string | null)[], noMark = false): TriItem {
  return { kind, rot: rotAny(), mirror: Math.random() < 0.5, u: kind === 'A' ? 58 : 66, labels, noMark };
}
const CORNER_KINDS: Record<number, ('A' | 'B')[]> = { 30: ['A'], 60: ['A'], 45: ['B'], 90: ['A', 'B'] };

function genJougiKnow(level: string): QProblem {
  const kind = pick(['A', 'B'] as const);
  const vals = kind === 'A' ? [90, 60, 30] : [90, 45, 45];
  const idx = kind === 'A' ? pick([0, 1, 1, 2, 2]) : pick([0, 1, 2]);
  const labels: (string | null)[] = [null, null, null];
  labels[idx] = 'あ';
  if (Math.random() < 0.4) {
    const other = [0, 1, 2].filter((i) => i !== idx && i !== 0)[0];
    if (other !== undefined && vals[other] !== vals[idx]) labels[other] = `${vals[other]}°`; // 同じ 数の ラベルは 答えが 見えて しまうので 出さない
  }
  const fig: Fig = { t: 'tri', items: [triItem(kind, labels, idx === 0)] };
  const ans = vals[idx]!;
  return {
    level, kind: 'num', fig, text: pick(['三角じょうぎの あの 角は 何度ですか。', '図は 三角じょうぎです。あの 角の 大きさを 答えましょう。']), answer: ans, unit: '°',
    diagnose: (v) => (kind === 'A' && ((ans === 30 && v === 60) || (ans === 60 && v === 30)) ? d(MISS.jougi3060, '30° と 60° を とりちがえて いないかな。長い 辺の 向かい側に ある 角が 大きい 角だよ。') : null),
    hints: ['三角じょうぎには 直角の かどが 1つ あるね。四角い しるしが ついて いる ことも あるよ。', '三角じょうぎには 2まいの かたちが あるね。角は 30°・60°・90° と 45°・45°・90°。', '辺の 長さを 見くらべよう。長い 辺の 向かい側の 角ほど 大きいよ。'],
    explain: kind === 'A' ? '30°・60°・90°の 三角じょうぎ。長い 辺の 向かいが 大きい 角だよ。' : '45°・45°・90°の 三角じょうぎ。2つの 角が 同じ 45° だよ。',
    fromFig: (f) => { const fg = f as Extract<Fig, { t: 'tri' }>; const i = fg.items[0]!.labels.indexOf('あ'); return Math.round(interiorAngles(layoutTri(fg).items[0]!.pts)[i]!); },
  };
}

const ADD_PAIRS: [number, number][] = [];
for (const a of [30, 45, 60, 90]) for (const b of [30, 45, 60, 90]) { const s = a + b; if (s !== 90 && s !== 180) ADD_PAIRS.push([a, b]); }
const SUB_PAIRS: [number, number][] = [[45, 30], [60, 45], [60, 30], [90, 60], [90, 45], [90, 30]];

function genJougiAdd(level: string): QProblem {
  const [c1, c2] = pick(ADD_PAIRS);
  const k1 = pick(CORNER_KINDS[c1]!);
  const k2 = pick(CORNER_KINDS[c2]!);
  const s = rotAny();
  const u1 = k1 === 'A' ? 56 : 64;
  const u2 = k2 === 'A' ? 56 : 64;
  const t1 = triSpec(k1, c1, s, s + c1, u1, Math.random() < 0.5, 0);
  const t2 = triSpec(k2, c2, s + c1, s + c1 + c2, u2, Math.random() < 0.5, 1);
  const fig: Fig = {
    t: 'rays',
    rays: [{ dir: s, len: t1.la }, { dir: s + c1, len: Math.max(t1.lb, t2.la) }, { dir: s + c1 + c2, len: t2.lb }].map((r) => ({ ...r, dir: ((r.dir % 360) + 360) % 360 })),
    sectors: [sec(0, 1, c1, { silent: true, r: 20 }), sec(1, 2, c2, { silent: true, r: 20 }), sec(0, 2, c1 + c2, { unknown: true, r: 40 })],
    tris: [t1, t2],
  };
  return {
    level, kind: 'num', fig, text: '2まいの 三角じょうぎを、図のように ならべました。あの 角は 何度ですか。', answer: c1 + c2, unit: '°',
    diagnose: (v) => (v === Math.abs(c1 - c2) ? d(MISS.jougiSumDiff, '2つの 角を あわせた 角だよ。ひくのでは なく たそう。') : (c1 !== c2 && v === (c1 === 30 ? 60 : c1 === 60 ? 30 : c1) + c2 && v !== c1 + c2) || (c1 !== c2 && v === c1 + (c2 === 30 ? 60 : c2 === 60 ? 30 : c2) && v !== c1 + c2) ? d(MISS.jougi3060, '30° と 60° を とりちがえて いないかな。三角じょうぎの かたちで たしかめよう。') : null),
    hints: ['2まいの 三角じょうぎの、あわさって いる かどは それぞれ 何度かな。', '図の 小さい 弧が ついた かどが、くっついて 大きな 角 あに なって いるよ。', '2つの 角を たし算 しよう。'],
    explain: `${c1}° と ${c2}° を あわせた 角だから、${c1}° ＋ ${c2}° ＝ ${c1 + c2}° だよ。`,
    fromFig: (f) => unknownValueFromGeom(f),
    check: (p) => {
      const g = layoutRays(p.fig as Extract<Fig, { t: 'rays' }>);
      for (const t of g.tris) { const ia = interiorAngles(t.pts).map((x) => Math.round(x)).sort((a, b) => a - b).join(','); if (ia !== '30,60,90' && ia !== '45,45,90') return `三角じょうぎの 形が ちがう ${ia}`; }
      return null;
    },
  };
}

function genJougiSub(level: string): QProblem {
  const [c1, c2] = pick(SUB_PAIRS); // c1 > c2
  const k1 = pick(CORNER_KINDS[c1]!);
  const k2 = pick(CORNER_KINDS[c2]!);
  const s = rotAny();
  const t1 = triSpec(k1, c1, s, s + c1, k1 === 'A' ? 60 : 70, Math.random() < 0.5, 0);
  const t2 = triSpec(k2, c2, s, s + c2, k2 === 'A' ? 48 : 58, Math.random() < 0.5, 1);
  const fig: Fig = {
    t: 'rays',
    rays: [{ dir: s, len: Math.max(t1.la, t2.la) }, { dir: s + c2, len: t2.lb }, { dir: s + c1, len: t1.lb }].map((r) => ({ ...r, dir: ((r.dir % 360) + 360) % 360 })),
    sectors: [sec(1, 2, c1 - c2, { unknown: true, r: 40 })],
    tris: [t1, t2],
  };
  return {
    level, kind: 'num', fig, text: '2まいの 三角じょうぎを、図のように 重ねました。あの 角は 何度ですか。', answer: c1 - c2, unit: '°',
    diagnose: (v) => (v === c1 + c2 ? d(MISS.jougiSumDiff, '重ねて できた すきまの 角だよ。大きい 角から 小さい 角を ひこう。') : null),
    hints: ['重なって いる 2つの 角は それぞれ 何度かな。', '1本の 辺は 重なって いるね。ずれて できた すきまが あの 角だよ。', '大きい 角から 小さい 角を ひき算 しよう。'],
    explain: `${c1}° の 角から ${c2}° の 角を ひいた のこりだから、${c1}° − ${c2}° ＝ ${c1 - c2}° だよ。`,
    fromFig: (f) => unknownValueFromGeom(f),
    check: (p) => {
      const g = layoutRays(p.fig as Extract<Fig, { t: 'rays' }>);
      for (const t of g.tris) { const ia = interiorAngles(t.pts).map((x) => Math.round(x)).sort((a, b) => a - b).join(','); if (ia !== '30,60,90' && ia !== '45,45,90') return `三角じょうぎの 形が ちがう ${ia}`; }
      return null;
    },
  };
}

export const MADE_BY_RULERS: number[] = (() => {
  const set = new Set<number>();
  const cs = [30, 45, 60, 90];
  for (const a of cs) for (const b of cs) { set.add(a + b); set.add(Math.abs(a - b)); }
  set.delete(0); set.delete(180);
  return [...set].sort((x, y) => x - y);
})();
const NOT_MADE = [20, 25, 40, 50, 55, 65, 70, 80, 85, 95, 100, 110, 115, 125, 130, 140, 145, 155, 160, 165].filter((n) => !MADE_BY_RULERS.includes(n));

function genJougiMake(level: string): QProblem {
  const ok = pick(MADE_BY_RULERS.filter((n) => n !== 90));
  const ng = shuffle(NOT_MADE).slice(0, 3);
  const ch = mkChoice(`${ok}°`, ng.map((n) => ({ text: `${n}°`, diag: OTHER })));
  const fig: Fig = { t: 'tri', items: [triItem('A', [null, null, null]), triItem('B', [null, null, null])] };
  return {
    level, kind: 'choice', fig, text: '図の 2まいの 三角じょうぎを 組み合わせたり 重ねたり して つくれる 角は どれですか。', ...ch,
    hints: ['三角じょうぎの 角は 30°・60°・90° と 45°・45°・90° だね。', '2つの 角を たしたり、ひいたり して つくれる 数を さがそう。', '各 選択肢が 2つの 角の たし算か ひき算で できるか ためして みよう。'],
    explain: `${ok}° は 三角じょうぎの 角を たしたり ひいたり して つくれるよ。`,
    check: (p) => {
      const g = layoutTri(p.fig as Extract<Fig, { t: 'tri' }>);
      const cs = new Set<number>(g.items.flatMap((it) => interiorAngles(it.pts).map((x) => Math.round(x))));
      const made = new Set<number>();
      for (const a of cs) for (const b of cs) { made.add(a + b); made.add(Math.abs(a - b)); }
      const okIdx = p.choices!.map((c) => Number.parseInt(c, 10)).map((n) => made.has(n));
      return okIdx.filter(Boolean).length === 1 && okIdx[p.answerIndex!] ? null : 'つくれる 角が 1つに きまらない';
    },
  };
}

/* ===================== ⑥ 計算で 求める ===================== */

function genLine(level: string): QProblem {
  const cuts = Math.random() < 0.55 ? 1 : 2;
  let c: number[];
  if (cuts === 1) { let x = rnd5(25, 155); while (x === 90) x = rnd5(25, 155); c = [x]; }
  else {
    let a = rnd5(25, 120); let b = rnd5(a + 25, 155);
    // 3つの 角が ぜんぶ ちがう 大きさに する（同じ 数が 見えると 答えが わかって しまう）
    for (let g = 0; g < 200 && new Set([a, b - a, 180 - b]).size < 3; g++) { a = rnd5(25, 120); b = rnd5(a + 25, 155); }
    c = [a, b];
  }
  const sectorsV = cuts === 1 ? [c[0]!, 180 - c[0]!] : [c[0]!, c[1]! - c[0]!, 180 - c[1]!];
  const ui = rnd(0, sectorsV.length - 1);
  const fig = figStraight(rotAny(), c, ui);
  const ans = sectorsV[ui]!;
  const givenSum = sectorsV.reduce((a, b) => a + b, 0) - ans;
  return {
    level, kind: 'num', fig, text: '図のように、一直線の 上に 角が あります。あの 角は 何度ですか。', answer: ans, unit: '°',
    scratch: sectorsV.length === 3,
    diagnose: (v) => (v === givenSum ? d(MISS.addOnly, '図の 角を たした だけだよ。一直線は 180° だから、のこりを 求めよう。') : v === 360 - givenSum ? d(MISS.lineMix, '一直線は 180° だよ。360° ではないね。') : null),
    hints: ['一直線の 角は 何度かな。', '一直線の 180° から、わかって いる 角を ひくと のこりが 求められるよ。', '180° から わかって いる 角を ぜんぶ ひこう。'],
    explain: `一直線は 180° だから、180° − ${givenSum}° ＝ ${ans}° だよ。`,
    fromFig: (f) => unknownValueFromGeom(f),
  };
}

function genCross(level: string): QProblem {
  let a = rnd5(30, 150);
  while (a === 90) a = rnd5(30, 150);
  const vals = [a, 180 - a, a, 180 - a];
  const gi = rnd(0, 3);
  const opposite = Math.random() < 0.5;
  const ui = opposite ? (gi + 2) % 4 : pick([(gi + 1) % 4, (gi + 3) % 4]);
  const labels: ('given' | 'unknown' | null)[] = [null, null, null, null];
  labels[gi] = 'given';
  labels[ui] = 'unknown';
  const fig = figCross(rotAny(), a, labels);
  const given = vals[gi]!;
  const ans = vals[ui]!;
  return {
    level, kind: 'num', fig, text: '2本の 直線が 交わって います。あの 角は 何度ですか。', answer: ans, unit: '°',
    diagnose: (v) => (opposite && v === 180 - given ? d(MISS.oppLine, '向かい合う 角は 同じ 大きさ だよ。180° から ひく のは となり合う 角の ときだね。') : !opposite && v === given ? d(MISS.adjEqual, 'となり合う 角は 同じ 大きさ では ないよ。一直線を つくる から 合わせて 180° だね。') : null),
    hints: [opposite ? '「あ」と わかって いる 角は どんな 位置に あるかな。' : '「あ」と わかって いる 角は どんな 位置に あるかな。', opposite ? '向かい合う 角は 同じ 大きさに なるよ。' : 'となり合う 角を あわせると 一直線（180°）に なるよ。', opposite ? '向かい側の 角の 大きさを そのまま 答えよう。' : '180° から わかって いる 角を ひこう。'],
    explain: opposite ? `向かい合う 角は 同じ 大きさ。あは ${ans}° だよ。` : `となり合う 角を あわせて 180° だから、180° − ${given}° ＝ ${ans}° だよ。`,
    fromFig: (f) => unknownValueFromGeom(f),
  };
}

function genAround(level: string): QProblem {
  let vals: number[] = [];
  const k = pick([3, 3, 4]);
  for (let g = 0; g < 500; g++) {
    vals = Array.from({ length: k - 1 }, () => rnd5(35, 170));
    const last = 360 - vals.reduce((a, b) => a + b, 0);
    if (last >= 30 && last <= 175 && last % 5 === 0 && new Set([...vals, last]).size === k) { vals.push(last); break; }
  }
  if (vals.length !== k) vals = [100, 120, 140];
  vals = shuffle(vals);
  const ui = rnd(0, k - 1);
  const fig = figAround(rotAny(), vals, ui);
  const ans = vals[ui]!;
  const sumGiven = 360 - ans;
  return {
    level, kind: 'num', fig, text: '1点の まわりに 角が あります。あの 角は 何度ですか。', answer: ans, unit: '°', scratch: true,
    diagnose: (v) => (v === sumGiven ? d(MISS.addOnly, '図の 角を たした だけだよ。1回転 360° から 引いて 求めよう。') : v === 180 - sumGiven && v > 0 ? d(MISS.aroundMix, '1回転は 360° だよ。180° ではないね。') : null),
    hints: ['1点の まわりを ぐるっと 1回転 すると 何度かな。', '1回転 360° から、わかって いる 角を ぜんぶ ひこう。', '360° から わかって いる 角を ぜんぶ ひき算 しよう。'],
    explain: `1回転は 360° だから、360° − ${sumGiven}° ＝ ${ans}° だよ。`,
    fromFig: (f) => unknownValueFromGeom(f),
  };
}

/** 時計の 針（hour: 0〜11、min: 0 か 30） */
export function clockFig(h: number, m: number, small: boolean): Extract<Fig, { t: 'clock' }> {
  const ha = (h % 12) * 30 + m * 0.5;
  const ma = m * 6;
  const diffCw = (((ma - ha) % 360) + 360) % 360; // 短針から 長針まで 時計まわり
  const smallWedge = diffCw <= 180 ? { from: ha, to: ma, value: diffCw } : { from: ma, to: ha, value: 360 - diffCw };
  const wedge = small ? smallWedge : { from: smallWedge.to, to: smallWedge.from + 360, value: 360 - smallWedge.value };
  return { t: 'clock', hAngle: ha, mAngle: ma, wedge: { from: wedge.from, to: wedge.to, text: 'あ', value: wedge.value } };
}
const CLOCK_TIMES: [number, number][] = [
  ...[1, 2, 3, 4, 5, 7, 8, 9, 10, 11].map((h): [number, number] => [h, 0]),
  ...[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h): [number, number] => [h, 30]),
];
function genClock(level: string): QProblem {
  const [h, m] = pick(CLOCK_TIMES);
  const small = Math.random() < 0.7;
  const ha = (h % 12) * 30 + m * 0.5;
  const ma = m * 6;
  const dif = Math.abs(ha - ma);
  const smallAns = dif > 180 ? 360 - dif : dif;
  const ans = small ? smallAns : 360 - smallAns;
  const naive = (() => { const hh = (h % 12) * 30; const dd = Math.abs(hh - ma); const sm = dd > 180 ? 360 - dd : dd; return small ? sm : 360 - sm; })();
  const time = m === 0 ? `${h}時` : `${h}時30分`;
  return {
    level, kind: 'num', fig: clockFig(h, m, small),
    text: `時計の はりが ${time}を さして います。長針と 短針が つくる 角の うち、${small ? '小さい' : '大きい'} ほうの あの 角は 何度ですか。`,
    answer: ans, unit: '°',
    diagnose: (v) => (m === 30 && v === naive && v !== ans ? d(MISS.clockHour, '30分の とき、短針は 数字の 少し 先まで すすんで いるよ。短針の 位置を よく 見よう。') : v === 360 - ans ? d(MISS.clockBig, small ? '大きい ほうの 角を 答えて いるよ。小さい ほうの 角を 求めよう。' : '小さい ほうの 角を 答えて いるよ。大きい ほうの 角を 求めよう。') : null),
    hints: ['時計の 1つの 目もり（1時間）は 何度かな。（1周は 360°）', '短針が どこを さして いるか よく 見よう。30分の ときは 数字と 数字の まん中だよ。', '長針と 短針の あいだに 目もりが いくつ あるか 数えて、1目もり 30° を かけよう。'],
    explain: `長針と 短針の あいだの 角は ${ans}° だよ。1目もりは 30° で 考えるんだね。`,
    fromFig: (f) => {
      const fg = f as Extract<Fig, { t: 'clock' }>;
      const g = layoutClock(fg);
      const a = clockAngleOf(g.c, g.hour!);
      const b = clockAngleOf(g.c, g.minute);
      const dd = Math.abs(a - b);
      const sm = dd > 180 ? 360 - dd : dd;
      return Math.round((small ? sm : 360 - sm) * 100) / 100;
    },
    check: () => null,
  };
}

function genWord(level: string): QProblem {
  const ctx = pick(['road', 'road', 'door', 'divide', 'divide', 'clock']);
  const s = rotAny();
  if (ctx === 'road') {
    const delta = rnd5(20, 75);
    const mirror = Math.random() < 0.5;
    const ray = (dir: number, dashed = false) => ({ dir: ((dir % 360) + 360) % 360, len: 88, dashed });
    const fig: Fig = mirror
      ? { t: 'rays', rays: [ray(s + 180), ray(s, true), ray(s - delta)], sectors: [sec(2, 1, delta, { r: 24 }), sec(0, 2, 180 - delta, { unknown: true, r: 46 })] }
      : { t: 'rays', rays: [ray(s + 180), ray(s, true), ray(s + delta)], sectors: [sec(1, 2, delta, { r: 24 }), sec(2, 0, 180 - delta, { unknown: true, r: 46 })] };
    return {
      level, kind: 'num', fig, text: 'まっすぐ すすんで きた 道が、図のように まがって います（点線は まっすぐ すすんだ 場合の 道）。あの 角は 何度ですか。', answer: 180 - delta, unit: '°',
      diagnose: (v) => (v === delta ? d(MISS.supp, '○°は まがった 角度だよ。あは 来た 道と 新しい 道の あいだの 角だよ。') : null),
      hints: ['来た 道と 点線は 一直線に なって いるね。', '一直線は 180° だよ。まがった 角度は その 一部分だよ。', '180° から まがった 角度を ひこう。'],
      explain: `来た 道と 点線で 一直線（180°）。180° − ${delta}° ＝ ${180 - delta}° だよ。`,
      fromFig: (f) => unknownValueFromGeom(f),
    };
  }
  if (ctx === 'door') {
    let x = rnd5(35, 145);
    while (x === 90) x = rnd5(35, 145);
    const fig = figStraight(s, [x], 1);
    return {
      level, kind: 'num', fig, text: 'ドアを ひらいて います。かべは 一直線です。あの 角は 何度ですか。', answer: 180 - x, unit: '°',
      diagnose: (v) => (v === x ? d(MISS.addOnly, '図に 出て いる 角と おなじ 数では ないよ。のこりの 角を 求めよう。') : null),
      hints: ['かべは 一直線。一直線の 角は 何度かな。', '一直線から、ひらいた 角を ひくと のこりが わかるよ。', '180° から ひらいた 角を ひこう。'],
      explain: `一直線は 180° だから、180° − ${x}° ＝ ${180 - x}° だよ。`,
      fromFig: (f) => unknownValueFromGeom(f),
    };
  }
  if (ctx === 'divide') {
    const half = Math.random() < 0.5;
    const total = half ? 180 : 360;
    const n = half ? pick([2, 3, 4, 5, 6, 9, 10]) : pick([3, 4, 5, 6, 8, 9, 10, 12]);
    const each = total / n;
    const dirs = Array.from({ length: half ? n + 1 : n }, (_, i) => ((s + i * each) % 360 + 360) % 360);
    const ui = rnd(0, n - 1);
    const fig: Fig = {
      t: 'rays', rays: dirs.map((dd) => ({ dir: dd, len: 86 })),
      sectors: Array.from({ length: n }, (_, i) => sec(i, (i + 1) % dirs.length, each, { unknown: i === ui, silent: i !== ui, r: i === ui ? 38 : 22 })),
    };
    return {
      level, kind: 'num', fig, text: `${half ? '半回転（一直線）' : '1回転'}の 角を ${n}つに 同じ 大きさに わけました。あの 角は 何度ですか。`, answer: each, unit: '°',
      diagnose: (v) => (v === n ? d(MISS.other, '○つに わける 数では なく、1つぶんの 角度を 答えよう。') : v === total ? d(MISS.other, 'ぜんぶの 大きさだよ。1つぶんは わり算で 求めよう。') : null),
      hints: [`${half ? '半回転' : '1回転'}は 何度かな。`, `${n}つに 同じ 大きさに わけるので、わり算を つかうよ。`, `${total}° ÷ ${n} を 計算しよう。`],
      explain: `${total}° ÷ ${n} ＝ ${each}° だよ。`,
      fromFig: (f) => unknownValueFromGeom(f),
    };
  }
  const m = pick([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
  const fig: Fig = { t: 'clock', mAngle: m * 6, ghost: 0, wedge: { from: 0, to: m * 6, text: 'あ', value: m * 6 } };
  return {
    level, kind: 'num', fig, text: `長針が 12の ところから ${m}分 すすみました。長針が まわった あの 角は 何度ですか。（1周は 60分で 360°）`, answer: m * 6, unit: '°',
    diagnose: (v) => (v === m ? d(MISS.other, '分の 数では なく、まわった 角度を 答えよう。1分で 何度 まわるかな。') : null),
    hints: ['長針が 1周 すると 60分で 360° だね。', '1分で 何度 まわるか 考えよう。', `1分で 6° まわるから、${m}分では 6 × ${m} を 計算しよう。`],
    explain: `1分で 6° まわるので、6° × ${m} ＝ ${m * 6}° だよ。`,
    fromFig: (f) => { const fg = f as Extract<Fig, { t: 'clock' }>; const g = layoutClock(fg); return Math.round(clockAngleOf(g.c, g.minute) * 100) / 100; },
  };
}

/* ===================== 入口 ===================== */

const GENS: Record<string, (level: string) => QProblem> = {
  'imi-hiraki': genHiraki,
  'imi-nagasa': genNagasa,
  'imi-choku': genChoku,
  'imi-kaiten': genKaiten,
  'imi-kentou': genKentou,
  'imi-explain': genExplain,
  'hakaru-scale': genScale,
  'hakaru-read': genRead,
  'hakaru-order': genOrderHakaru,
  'ookii-plus': genPlus,
  'ookii-minus': genMinus,
  'ookii-which': genWhich,
  'ookii-measure': genOokiiMeasure,
  'kaku-order': genOrderKaku,
  'jougi-know': genJougiKnow,
  'jougi-add': genJougiAdd,
  'jougi-sub': genJougiSub,
  'jougi-make': genJougiMake,
  'keisan-line': genLine,
  'keisan-cross': genCross,
  'keisan-around': genAround,
  'keisan-clock': genClock,
  'keisan-word': genWord,
};

export const Q_LEVELS = Object.keys(GENS);
export function generateQ(level: string): QProblem {
  const g = GENS[level];
  if (!g) throw new Error(`QProblem の ジェネレーターが ない: ${level}`);
  const p = g(level);
  // 正答は どんな 診断にも ならない（たまたま 同じ 数に なる 場合の 保険）
  const dg = p.diagnose;
  if (dg && p.answer !== undefined) p.diagnose = (v) => (v === p.answer ? null : dg(v));
  return p;
}
void unknownSector;
