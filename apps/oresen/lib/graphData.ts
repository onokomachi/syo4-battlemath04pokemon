// このファイルは単元アプリ syo4-oresenngurafutohyou の src/lib/graphData.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 折れ線グラフ・組み合わせグラフ・二次元の表の「データ」を つくる（純粋。画面を 読まない）。
 *
 * 図は ぜんぶ ここで つくった データから 描く。答えは そのデータから 計算しなおす
 * （scripts/verify-problems.ts が 図の データから 答えを 出しなおして 照合する）。
 * 1目もり（tick）は 毎回 ちがう。数は ぜんぶ 1目もりの 整数倍に する（読みとれる 数だけを 出す）。
 */
import { pick, rnd, shuffle, fix } from './rand';

/* ===================== 折れ線グラフ ===================== */

/** 目もりの きまり。tick＝1目もりの 大きさ・labelEvery＝数字を 書く 線は 何目もりごとか・base＝いちばん 下の 数・rows＝目もりの 数 */
export interface Scale { tick: number; labelEvery: number; base: number; rows: number }

export interface GraphSpec {
  title: string;
  xName: string;
  yName: string;
  unit: string;
  /** 横じくの 目もりの 数字（| の ところで 2段に する） */
  xs: string[];
  xUnit: string;
  tick: number;
  labelEvery: number;
  base: number;
  rows: number;
  /** 0から はじまらない（波線で 省いている）か。base > 0 の とき true */
  broken: boolean;
}

export type Shape = 'hill' | 'rise' | 'fall' | 'zig' | 'valley';

export interface Series {
  ctxId: string;
  spec: GraphSpec;
  /** 文章に 出す 横じくの ことば（午前9時 など） */
  xt: string[];
  /** 1目もり いくつ分か（base からの 目もりの 数） */
  ks: number[];
  vals: number[];
}

export interface Ctx {
  id: string;
  titles: string[];
  yName: string;
  unit: string;
  xName: string;
  xUnit: string;
  /** その ものの 呼び方（「気温」「体温」…。〜が 高い・低い の ことばに つかう） */
  hi: string;
  lo: string;
  up: string;
  down: string;
  /** 〜は どうなって いますか の 答え */
  trend: { up: string; down: string; flat: string };
  /** 読みとる 場面の 目もり（rows ≤ 20） */
  scales: Scale[];
  /** かく 場面の 目もり（ticks × bases。rows は 7〜12） */
  plot: { ticks: number[]; bases: number[] };
  shapes: Shape[];
  decimals: number;
  makeX: (n: number) => { xs: string[]; xt: string[] };
}

function hourXs(n: number, step: number, starts: number[]) {
  const s = pick(starts);
  const hs = Array.from({ length: n }, (_, i) => s + i * step);
  const ls = hs.map((h, i) => {
    const prev = i > 0 ? hs[i - 1]! : undefined;
    if (h < 12) return { a: i === 0 ? `午前|${h}` : String(h), t: `午前${h}時` };
    if (h === 12) return { a: '正午', t: '正午' };
    return { a: prev === undefined || prev <= 12 ? `午後|${h - 12}` : String(h - 12), t: `午後${h - 12}時` };
  });
  return { xs: ls.map((l) => l.a), xt: ls.map((l) => l.t) };
}

const seqXs = (n: number, start: number, step: number, suffix: string) => {
  const v = Array.from({ length: n }, (_, i) => start + i * step);
  return { xs: v.map(String), xt: v.map((x) => `${x}${suffix}`) };
};

export const CTXS: Ctx[] = [
  {
    id: 'temp', titles: ['1日の 気温の 変わり方', 'ある日の 気温の 変わり方', '5月の ある日の 気温'],
    yName: '気温', unit: '度', xName: '時こく', xUnit: '(時)', hi: '高い', lo: '低い', up: '上がった', down: '下がった',
    trend: { up: '上がっている', down: '下がっている', flat: '変わらない' },
    scales: [
      { tick: 1, labelEvery: 5, base: 10, rows: 20 }, { tick: 1, labelEvery: 5, base: 15, rows: 15 },
      { tick: 2, labelEvery: 5, base: 0, rows: 15 }, { tick: 2, labelEvery: 5, base: 10, rows: 10 },
      { tick: 1, labelEvery: 2, base: 14, rows: 12 }, { tick: 0.5, labelEvery: 4, base: 16, rows: 16 },
    ],
    plot: { ticks: [1, 2], bases: [10, 12, 14, 16] }, shapes: ['hill', 'hill', 'rise', 'fall', 'zig'], decimals: 1,
    makeX: (n) => hourXs(n, 1, [7, 8, 9, 10]),
  },
  {
    id: 'body', titles: ['かぜを ひいた 日の 体温', 'あやさんの 体温の 変わり方', 'けんとさんの 体温の 変わり方'],
    yName: '体温', unit: '度', xName: '時こく', xUnit: '(時)', hi: '高い', lo: '低い', up: '上がった', down: '下がった',
    trend: { up: '上がっている', down: '下がっている', flat: '変わらない' },
    scales: [
      { tick: 0.1, labelEvery: 5, base: 36, rows: 20 }, { tick: 0.2, labelEvery: 5, base: 36, rows: 15 },
      { tick: 0.1, labelEvery: 5, base: 36.5, rows: 15 }, { tick: 0.1, labelEvery: 2, base: 36, rows: 12 },
    ],
    plot: { ticks: [0.1, 0.2], bases: [36, 36.2] }, shapes: ['hill', 'hill', 'rise', 'fall', 'zig'], decimals: 1,
    makeX: (n) => hourXs(n, 2, [6, 8]),
  },
  {
    id: 'water', titles: ['お湯の 温度の 変わり方', '水の 温度の 変わり方', 'さめて いく お湯の 温度'],
    yName: '水の 温度', unit: '度', xName: '時間', xUnit: '(分)', hi: '高い', lo: '低い', up: '上がった', down: '下がった',
    trend: { up: '上がっている', down: '下がっている', flat: '変わらない' },
    scales: [
      { tick: 2, labelEvery: 5, base: 40, rows: 20 }, { tick: 5, labelEvery: 2, base: 30, rows: 12 },
      { tick: 2, labelEvery: 5, base: 0, rows: 20 }, { tick: 1, labelEvery: 5, base: 20, rows: 20 },
    ],
    plot: { ticks: [2, 5], bases: [20, 30, 40] }, shapes: ['fall', 'fall', 'zig', 'valley'], decimals: 0,
    makeX: (n) => { const st = pick([5, 10]); return seqXs(n, 0, st, '分後'); },
  },
  {
    id: 'grow', titles: ['ひまわりの 高さの 変わり方', 'あさがおの 高さの 変わり方', 'ほうせんかの 高さの 変わり方'],
    yName: '高さ', unit: 'cm', xName: '週', xUnit: '(週)', hi: '高い', lo: '低い', up: 'のびた', down: 'ちぢんだ',
    trend: { up: 'のびている', down: 'ちぢんでいる', flat: '変わらない' },
    scales: [
      { tick: 1, labelEvery: 5, base: 0, rows: 20 }, { tick: 2, labelEvery: 5, base: 0, rows: 20 },
      { tick: 5, labelEvery: 2, base: 0, rows: 20 }, { tick: 10, labelEvery: 2, base: 0, rows: 20 },
    ],
    plot: { ticks: [1, 2, 5], bases: [0] }, shapes: ['rise'], decimals: 0,
    makeX: (n) => seqXs(n, 1, 1, '週目'),
  },
  {
    id: 'people', titles: ['図書室を つかった 人数の 変わり方', '図書室の 利用者数', 'プールに 来た 人数の 変わり方'],
    yName: '人数', unit: '人', xName: '月', xUnit: '(月)', hi: '多い', lo: '少ない', up: 'ふえた', down: 'へった',
    trend: { up: 'ふえている', down: 'へっている', flat: '変わらない' },
    scales: [
      { tick: 5, labelEvery: 2, base: 0, rows: 20 }, { tick: 10, labelEvery: 5, base: 0, rows: 20 },
      { tick: 5, labelEvery: 5, base: 0, rows: 20 }, { tick: 2, labelEvery: 5, base: 20, rows: 20 },
    ],
    plot: { ticks: [5, 10], bases: [0] }, shapes: ['hill', 'rise', 'fall', 'zig', 'valley'], decimals: 0,
    makeX: (n) => seqXs(n, rnd(4, 12 - n + 1), 1, '月'),
  },
  {
    id: 'height', titles: ['ゆうたさんの 身長の 変わり方', 'みさきさんの 身長の 変わり方', '身長の 変わり方'],
    yName: '身長', unit: 'cm', xName: '学年', xUnit: '(年)', hi: '高い', lo: '低い', up: 'のびた', down: 'へった',
    trend: { up: 'のびている', down: 'へっている', flat: '変わらない' },
    scales: [
      { tick: 2, labelEvery: 5, base: 100, rows: 20 }, { tick: 2, labelEvery: 5, base: 110, rows: 20 },
      { tick: 1, labelEvery: 5, base: 110, rows: 20 }, { tick: 2, labelEvery: 5, base: 120, rows: 15 },
    ],
    plot: { ticks: [1, 2], bases: [100, 110, 120] }, shapes: ['rise'], decimals: 0,
    makeX: (n) => seqXs(n, 1, 1, '年生'),
  },
  {
    id: 'school', titles: ['ある 小学校の 児童数', '東小学校の 児童数の 変わり方', '西小学校の 児童数の 変わり方'],
    yName: '児童数', unit: '人', xName: '年', xUnit: '(年)', hi: '多い', lo: '少ない', up: 'ふえた', down: 'へった',
    trend: { up: 'ふえている', down: 'へっている', flat: '変わらない' },
    scales: [
      { tick: 10, labelEvery: 5, base: 300, rows: 20 }, { tick: 5, labelEvery: 5, base: 400, rows: 15 },
      { tick: 20, labelEvery: 5, base: 200, rows: 15 }, { tick: 10, labelEvery: 5, base: 500, rows: 15 },
    ],
    plot: { ticks: [10, 20], bases: [300, 400, 500] }, shapes: ['rise', 'fall', 'hill', 'zig'], decimals: 0,
    makeX: (n) => seqXs(n, 2015 + rnd(0, 5), 1, '年'),
  },
  {
    id: 'bike', titles: ['自転車を かしだした 数', '自転車教室の 参加者', 'スポーツ教室の 参加者数'],
    yName: '参加者', unit: '人', xName: '回', xUnit: '(回)', hi: '多い', lo: '少ない', up: 'ふえた', down: 'へった',
    trend: { up: 'ふえている', down: 'へっている', flat: '変わらない' },
    scales: [
      { tick: 1, labelEvery: 5, base: 0, rows: 20 }, { tick: 2, labelEvery: 5, base: 0, rows: 15 },
      { tick: 2, labelEvery: 5, base: 10, rows: 20 }, { tick: 5, labelEvery: 2, base: 0, rows: 16 },
    ],
    plot: { ticks: [1, 2, 5], bases: [0] }, shapes: ['hill', 'rise', 'fall', 'zig', 'valley'], decimals: 0,
    makeX: (n) => seqXs(n, 1, 1, '回目'),
  },
];

export const CTX_BY_ID: Record<string, Ctx> = Object.fromEntries(CTXS.map((c) => [c.id, c]));

/** 数字を 書く 線の 数（base から labelEvery 目もりごと） */
export function labelValues(s: { base: number; tick: number; labelEvery: number; rows: number }): number[] {
  const out: number[] = [];
  for (let k = 0; k <= s.rows; k += s.labelEvery) out.push(fix(s.base + k * s.tick));
  return out;
}

export function genKs(n: number, rows: number, shape: Shape, flatP: number): number[] | null {
  const maxStep = Math.max(2, Math.floor(rows / 4));
  const p = n >= 4 ? rnd(1, n - 2) : 1;
  const sign: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    sign.push(shape === 'rise' ? 1 : shape === 'fall' ? -1 : shape === 'hill' ? (i < p ? 1 : -1) : shape === 'valley' ? (i < p ? -1 : 1) : (Math.random() < 0.5 ? 1 : -1));
  }
  const s = [0];
  for (let i = 0; i < n - 1; i++) s.push(s[i]! + sign[i]! * (Math.random() < flatP ? 0 : rnd(1, maxStep)));
  const lo = Math.min(...s);
  const hi = Math.max(...s);
  const range = hi - lo;
  if (range > rows - 2 || range < Math.ceil(rows * 0.4)) return null;
  const start = rnd(1, rows - 1 - range);
  return s.map((x) => x - lo + start);
}

export interface SeriesOpts {
  n?: number;
  scale?: Scale;
  shape?: Shape;
  flatP?: number;
  ctx?: Ctx;
  ok?: (s: Series) => boolean;
}

export function seriesFromKs(ctx: Ctx, scale: Scale, ks: number[]): Series {
  const n = ks.length;
  const x = ctx.makeX(n);
  const spec: GraphSpec = {
    title: pick(ctx.titles), xName: ctx.xName, yName: ctx.yName, unit: ctx.unit, xs: x.xs, xUnit: ctx.xUnit,
    tick: scale.tick, labelEvery: scale.labelEvery, base: scale.base, rows: scale.rows, broken: scale.base > 0,
  };
  return { ctxId: ctx.id, spec, xt: x.xt, ks, vals: ks.map((k) => fix(scale.base + k * scale.tick)) };
}

/** 折れ線グラフの データを つくる。ok を 満たす まで やりなおす */
export function makeSeries(o: SeriesOpts = {}): Series {
  // 条件の きびしい 問題（kufuu-omit は 1回 約0.5%）でも つくれなくならない 回数。ふつうは 数回〜数百回で 決まる
  for (let t = 0; t < 20000; t++) {
    const ctx = o.ctx ?? pick(CTXS);
    const scale = o.scale ?? pick(ctx.scales);
    const n = o.n ?? rnd(5, 7);
    const ks = genKs(n, scale.rows, o.shape ?? pick(ctx.shapes), o.flatP ?? 0.12);
    if (!ks) continue;
    const s = seriesFromKs(ctx, scale, ks);
    if (!o.ok || o.ok(s)) return s;
  }
  throw new Error('折れ線グラフの データを つくれない');
}

/* ----- データから 計算しなおす（図と 答えを そろえる もと） ----- */
export const diffs = (s: Series): number[] => s.vals.slice(1).map((v, i) => fix(v - s.vals[i]!));
export const argMax = (a: readonly number[]): number => a.indexOf(Math.max(...a));
export const argMin = (a: readonly number[]): number => a.indexOf(Math.min(...a));
/** 最大・最小が ひとつに 決まるか */
export const uniqueMax = (a: readonly number[]): boolean => a.filter((x) => x === Math.max(...a)).length === 1;
export const uniqueMin = (a: readonly number[]): boolean => a.filter((x) => x === Math.min(...a)).length === 1;
/** 値が 数字の 線の 上に のっていないか（のっていると 目もりを 数えずに 読める） */
export const onLabeledLine = (s: { spec: GraphSpec }, v: number): boolean => labelValues(s.spec).some((x) => Math.abs(x - v) < 1e-9);

/* ===================== 組み合わせグラフ（折れ線＋棒） ===================== */

export interface Layer {
  kind: 'line' | 'bar';
  name: string;
  unit: string;
  tick: number;
  ks: number[];
  vals: number[];
  side: 'left' | 'right';
}

export interface ComboData {
  xs: string[];
  xt: string[];
  xName: string;
  xUnit: string;
  rows: number;
  labelEvery: number;
  layers: Layer[];
  title: string;
}

/** 気温（折れ線）と 降水量（棒）。たてじくは 左右に ある。どちらが 左かは まいかい かわる */
export function makeCombo(o: { n?: number } = {}): ComboData {
  const n = o.n ?? rnd(5, 7);
  const rows = pick([10, 15]);
  const tTick = 2;
  const rTick = pick([10, 20]);
  const x = seqXs(n, rnd(1, 12 - n + 1), 1, '月');
  const shapeT = pick<Shape>(['hill', 'rise', 'fall', 'hill']);
  let tk: number[] | null = null;
  for (let t = 0; t < 500 && !tk; t++) tk = genKs(n, rows, shapeT, 0.08);
  let rk: number[] | null = null;
  for (let t = 0; t < 500 && !rk; t++) rk = genKs(n, rows, 'zig', 0.05);
  const tSide = pick<'left' | 'right'>(['left', 'right']);
  return {
    xs: x.xs, xt: x.xt, xName: '月', xUnit: '(月)', rows, labelEvery: 5, title: pick(['ある 市の 気温と 降水量', '東市の 気温と 降水量', '北の 町の 気温と 降水量']),
    layers: [
      { kind: 'line', name: '気温', unit: '度', tick: tTick, ks: tk!, vals: tk!.map((k) => fix(k * tTick)), side: tSide },
      { kind: 'bar', name: '降水量', unit: 'mm', tick: rTick, ks: rk!, vals: rk!.map((k) => fix(k * rTick)), side: tSide === 'left' ? 'right' : 'left' },
    ],
  };
}

/** 棒グラフ・折れ線グラフの どちらが ふさわしいかを えらぶ 場面 */
export interface ChooseScene {
  kind: 'bar' | 'line';
  text: string;
  /** 1つの 量だけの データ（ComboData の 1層） */
  data: ComboData;
}

const BAR_SCENES: { text: string; name: string; unit: string; xs: string[]; tick: number; xName: string }[] = [
  { text: '学年ごとの 図書室の 本を かりた 人数を くらべたい', name: '人数', unit: '人', xs: ['1年', '2年', '3年', '4年', '5年', '6年'], tick: 2, xName: '学年' },
  { text: '好きな くだものの 人数を くらべたい', name: '人数', unit: '人', xs: ['りんご', 'みかん', 'いちご', 'ぶどう', 'もも'], tick: 2, xName: 'くだもの' },
  { text: '4つの 町の 人口を くらべたい', name: '人口', unit: '千人', xs: ['東町', '西町', '南町', '北町'], tick: 5, xName: '町' },
  { text: 'クラスごとの 学級文庫の 本の さつ数を くらべたい', name: 'さつ数', unit: 'さつ', xs: ['1組', '2組', '3組', '4組'], tick: 5, xName: 'クラス' },
  { text: '好きな スポーツの 人数を くらべたい', name: '人数', unit: '人', xs: ['サッカー', '野球', '水泳', 'バスケ', 'なわとび'], tick: 2, xName: 'スポーツ' },
];
const LINE_SCENES: { text: string; name: string; unit: string; xs: string[]; tick: number; xName: string; up: boolean }[] = [
  { text: '1日の 気温が どう 変わるかを しらべたい', name: '気温', unit: '度', xs: ['9', '10', '11', '12', '1', '2', '3'], tick: 2, xName: '時こく', up: true },
  { text: '1年ごとの 身長の のびを しらべたい', name: '身長', unit: 'cm', xs: ['1', '2', '3', '4', '5', '6'], tick: 5, xName: '学年', up: true },
  { text: 'ひまわりが 毎週 どれだけ のびたかを しらべたい', name: '高さ', unit: 'cm', xs: ['1', '2', '3', '4', '5', '6'], tick: 5, xName: '週', up: true },
  { text: '1か月ごとの 体重の 変わり方を しらべたい', name: '体重', unit: 'kg', xs: ['4', '5', '6', '7', '8', '9'], tick: 2, xName: '月', up: true },
  { text: '町の 人口が 年ごとに どう 変わったかを しらべたい', name: '人口', unit: '千人', xs: ['2016', '2017', '2018', '2019', '2020', '2021'], tick: 5, xName: '年', up: true },
];

export function makeChooseScene(): ChooseScene {
  const bar = Math.random() < 0.5;
  const sc = bar ? pick(BAR_SCENES) : pick(LINE_SCENES);
  const n = sc.xs.length;
  const rows = 10;
  let ks: number[] | null = null;
  for (let t = 0; t < 500 && !ks; t++) ks = genKs(n, rows, bar ? 'zig' : pick<Shape>(['rise', 'hill']), 0.05);
  const layer: Layer = { kind: bar ? 'bar' : 'line', name: sc.name, unit: sc.unit, tick: sc.tick, ks: ks!, vals: ks!.map((k) => fix(k * sc.tick)), side: 'left' };
  return {
    kind: bar ? 'bar' : 'line', text: sc.text,
    data: { xs: sc.xs, xt: sc.xs.map((x) => x), xName: sc.xName, xUnit: '', rows, labelEvery: 5, layers: [layer], title: '' },
  };
}

/* ===================== 二次元の 表 ===================== */

export interface Table2 {
  title: string;
  rowTitle: string;
  colTitle: string;
  rowNames: string[];
  colNames: string[];
  /** ほんとうの 数 */
  cells: number[][];
  unit: string;
  /** かくす（？に する）ます。cells[r][c] */
  hideCell?: boolean[][];
  /** かくす 合計（？に する）。行ごと・列ごと・ぜんぶ */
  hideRow?: boolean[];
  hideCol?: boolean[];
  hideGrand?: boolean;
  /** 合計を ぜんぶ 出さない（表だけ） */
  noTotals?: boolean;
}

export const rowSum = (t: Table2, r: number): number => t.cells[r]!.reduce((a, b) => a + b, 0);
export const colSum = (t: Table2, c: number): number => t.cells.reduce((a, row) => a + row[c]!, 0);
export const grandSum = (t: Table2): number => t.cells.reduce((a, row) => a + row.reduce((x, y) => x + y, 0), 0);

interface T2Ctx { title: (c: string) => string; rowTitle: string; colTitle: string; rows: string[]; cols: string[]; unit: string; noun: string }
const T2CTXS: T2Ctx[] = [
  { title: () => '4年生の けがの 記録', rowTitle: 'けがの 種類', colTitle: '場所', rows: ['すりきず', 'ねんざ', 'うちみ', 'つき指'], cols: ['校庭', 'ろうか', '体育館', '教室'], unit: '人', noun: 'けがを した 人' },
  { title: () => '図書室を つかった 人数', rowTitle: '曜日', colTitle: '学年', rows: ['月曜日', '火曜日', '水曜日', '木曜日', '金曜日'], cols: ['3年', '4年', '5年', '6年'], unit: '人', noun: '図書室を つかった 人' },
  { title: () => '4年生の 好きな 教科', rowTitle: '好きな 教科', colTitle: '組', rows: ['算数', '国語', '体育', '図工', '理科'], cols: ['1組', '2組', '3組', '4組'], unit: '人', noun: 'えらんだ 人' },
  { title: () => '本の かし出しの 記録', rowTitle: '本の 種類', colTitle: '学年', rows: ['物語', '図かん', 'まんが', '伝記'], cols: ['3年', '4年', '5年', '6年'], unit: 'さつ', noun: 'かりた 本' },
  { title: () => '休み時間の あそび', rowTitle: 'あそび', colTitle: '組', rows: ['ドッジボール', 'サッカー', 'おにごっこ', 'なわとび'], cols: ['1組', '2組', '3組', '4組'], unit: '人', noun: 'あそんだ 人' },
  { title: () => '通学の ようす', rowTitle: '通い方', colTitle: '地区', rows: ['歩き', '自転車', 'バス', '電車'], cols: ['東', '西', '南', '北'], unit: '人', noun: '通う 人' },
];

export function makeTable2(o: { nr?: number; nc?: number; min?: number; max?: number; ctx?: T2Ctx } = {}): Table2 {
  const c = o.ctx ?? pick(T2CTXS);
  const nr = o.nr ?? rnd(2, 4);
  const nc = o.nc ?? rnd(2, 4);
  const rows = shuffle(c.rows).slice(0, nr);
  const cols = shuffle(c.cols).slice(0, nc);
  const lo = o.min ?? 1;
  const hi = o.max ?? 9;
  return {
    title: c.title(''), rowTitle: c.rowTitle, colTitle: c.colTitle, rowNames: rows, colNames: cols, unit: c.unit,
    cells: rows.map(() => cols.map(() => rnd(lo, hi))),
  };
}
export const t2noun = (t: Table2): string => T2CTXS.find((c) => c.rowTitle === t.rowTitle && c.colTitle === t.colTitle)?.noun ?? '人';
