// このファイルは単元アプリ syo4-ookiikazunosikumi の src/lib/problemsSpecial.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 「大きい数のしくみ」の 問題ジェネレーター（操作で 答える もの）。
 *
 * - table  : 漢字の数を 位取り表の ますに 書く
 * - place  : 数直線の 目もりを タップして 数の 場所に 点を おく
 * - cards  : 0〜9の カードを ならべて 整数を つくる（いちばん大きい・小さい／○に近い／条件つき）
 * - hissan : 3けた×3けたの 筆算（部分積を 位ごと ずらして 書く）
 * - kufuu  : 末尾に 0の ある かけ算の くふう（0を とって 計算 → 0を つける）
 */
import { MISS } from './missTypes';
import { Diag, Fig, diagDigits, groupsFor, pick, randGroups, rnd, shuffle, pickTick } from './problems';
import { fmtJP, toKanjiReading, unitName } from './jpnum';

/* ===================== 位取り表に 書く ===================== */

export interface TableProblem {
  level: 'yomi-table';
  reading: string;
  answer: number;
  /** 4けたの まとまりの 数（2〜4） */
  groups: 2 | 3 | 4;
  hints: [string, string, string];
  explain: string;
}

export function generateTable(): TableProblem {
  const groups = pick([2, 3, 3, 4]) as 2 | 3 | 4;
  const n = randGroups(groups);
  const reading = toKanjiReading(n);
  return {
    level: 'yomi-table', reading, answer: n, groups,
    hints: ['「兆」「億」「万」の まとまりごとに 4けたの ますを つかうよ。', '読まなかった 位（0の 位）にも 0を 書こう。ますを あけては いけないよ。', `いちばん 左の まとまりは「${reading.match(/^.*?[兆億万]/)?.[0] ?? reading}」だね。`],
    explain: `「${reading}」は ${n} だよ。読まない 位には 0を 書いて、ますを うめたね。`,
  };
}

/** 位取り表の ますの 入力（左から groups*4 こ。'' は からっぽ）を しらべる */
export function checkTable(p: TableProblem, cells: readonly string[]): Diag | null {
  const first = cells.findIndex((c) => c !== '');
  if (first < 0) return { type: MISS.other, msg: 'まず 数字を ますに 書いてみよう。' };
  const inner = cells.slice(first);
  if (inner.some((c) => c === '')) return { type: MISS.zeroDropped, msg: '0の 位が あいて いるよ。読まない 位には 0を 書こう。' };
  const v = Number(inner.join(''));
  if (v === p.answer) return null;
  return diagDigits(p.answer, v) ?? { type: MISS.other, msg: '「兆」「億」「万」の まとまりを 4けたずつ 見なおそう。' };
}

/* ===================== 数直線に 点を おく ===================== */

export interface PlaceProblem {
  level: 'suuchoku-place';
  left: number;
  tick: number;
  /** 点を おく 目もり（0〜10） */
  answerIndex: number;
  target: number;
  hints: [string, string, string];
  explain: string;
}

export function generatePlace(): PlaceProblem {
  const tick = pickTick();
  const left = rnd(1, 9) * tick * 10;
  const j = pick([1, 2, 3, 4, 6, 7, 8, 9]);
  const target = left + j * tick;
  return {
    level: 'suuchoku-place', left, tick, answerIndex: j, target,
    hints: ['左はしと 真ん中、右はしの 数から、1目もりの 大きさを 見つけよう。', `左の 数と 真ん中の 数の ちがいを 5で わると、1目もりの 大きさが わかるよ。`, `左はしから 目もりを 数えながら 進もう。`],
    explain: `1目もりは ${fmtJP(tick)}。${fmtJP(left)}から ${j}目もり 進んだ ところが ${fmtJP(target)}だね。`,
  };
}

export function checkPlace(p: PlaceProblem, i: number): Diag | null {
  if (i === p.answerIndex) return null;
  if (i === 10 - p.answerIndex) return { type: MISS.tickSide, msg: '左と 右が ぎゃくに なって いないかな。左が 小さい 数、右が 大きい 数だよ。' };
  if (Math.abs(i - p.answerIndex) === 1) return { type: MISS.tickCount, msg: '目もりを 1つ かぞえまちがえて いるよ。左はしから 数えなおそう。' };
  return { type: MISS.tickSize, msg: '1目もりの 大きさを たしかめよう。ちがいを 目もりの 数で わるよ。' };
}

/* ===================== カードで 整数づくり ===================== */

export type CardMode = 'max' | 'min' | 'near' | 'cond';
export type CondKind = 'even' | 'odd' | 'five';

export interface CardsProblem {
  level: 'kurabe-make' | 'kurabe-near' | 'kurabe-cond';
  mode: CardMode;
  /** つかう カード（ちがう数字。ならびは シャッフル） */
  cards: number[];
  text: string;
  target?: number;
  cond?: CondKind;
  dir?: 'min' | 'max';
  answer: number;
  hints: [string, string, string];
  explain: string;
}

/** いちばん大きい数（カードの数字を 大きい順に） */
export const maxNumber = (ds: readonly number[]): number => Number([...ds].sort((a, b) => b - a).join(''));

/** いちばん小さい数（先頭に 0を おけないので、0以外で いちばん小さい数字を 先頭に） */
export function minNumber(ds: readonly number[]): number {
  const s = [...ds].sort((a, b) => a - b);
  if (s[0] === 0 && s.length > 1) {
    const i = s.findIndex((d) => d !== 0);
    [s[0], s[i]] = [s[i]!, s[0]!];
  }
  return Number(s.join(''));
}

/** 一の位の 数字が ok を 満たす 数のうち、いちばん 小さい／大きい 数（なければ null） */
export function bestWithLast(ds: readonly number[], ok: (d: number) => boolean, dir: 'min' | 'max'): number | null {
  let best: number | null = null;
  for (const L of new Set(ds)) {
    if (!ok(L)) continue;
    const rest = [...ds];
    rest.splice(rest.indexOf(L), 1);
    const r = dir === 'max' ? [...rest].sort((a, b) => b - a) : [...rest].sort((a, b) => a - b);
    if (rest.length > 0 && dir === 'min' && r[0] === 0) {
      const i = r.findIndex((d) => d !== 0);
      if (i < 0) continue;
      [r[0], r[i]] = [r[i]!, r[0]!];
    }
    if (rest.length > 0 && dir === 'max' && r[0] === 0) continue;
    const v = Number(r.join('') + String(L));
    if (best === null || (dir === 'max' ? v > best : v < best)) best = v;
  }
  return best;
}

/** target（= 先頭の数字 t × 10^(n-1)）に いちばん 近い数。同じ きょりが 2つ あるときは null */
export function nearestTo(ds: readonly number[], target: number): number | null {
  const n = ds.length;
  const t = Math.floor(target / 10 ** (n - 1));
  const asc = [...ds].sort((a, b) => a - b);
  const without = (x: number) => { const r = [...asc]; r.splice(r.indexOf(x), 1); return r; };
  // target 以上で いちばん 小さい数
  let high: number | null = null;
  const H = asc.find((d) => d >= t && d !== 0);
  if (H !== undefined) high = Number(String(H) + without(H).join(''));
  // target より 小さくて いちばん 大きい数
  let low: number | null = null;
  const lows = asc.filter((d) => d < t && d !== 0);
  if (lows.length > 0) {
    const L = lows[lows.length - 1]!;
    low = Number(String(L) + without(L).reverse().join(''));
  }
  if (high === null) return low;
  if (low === null) return high;
  const dh = high - target, dl = target - low;
  if (dh === dl) return null;
  return dh < dl ? high : low;
}

const CARD_COUNTS = [8, 9, 10, 10];
function pickCards(): number[] {
  const n = pick(CARD_COUNTS);
  const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const withZero = Math.random() < 0.85;
  let pool = shuffle(all);
  if (withZero) { pool = [0, ...pool.filter((d) => d !== 0)].slice(0, n); } else { pool = pool.filter((d) => d !== 0).slice(0, Math.min(n, 9)); }
  return shuffle(pool);
}

const cardsHead = (n: number) => `カードを ${n}まい つかって、${n}けたの 整数を つくります。どの カードも 1回ずつ つかいます。`;

export function generateCards(level: 'kurabe-make' | 'kurabe-near' | 'kurabe-cond'): CardsProblem {
  if (level === 'kurabe-make') {
    const cards = pickCards();
    const n = cards.length;
    const dir = pick(['max', 'min'] as const);
    const answer = dir === 'max' ? maxNumber(cards) : minNumber(cards);
    return {
      level, mode: dir, cards, dir,
      text: `${cardsHead(n)} いちばん ${dir === 'max' ? '大きい' : '小さい'} 数を つくりましょう。`,
      answer,
      hints: dir === 'max'
        ? ['大きい 数字を 左の 位に おくと 大きい 数に なるよ。', '上の位から 順に、のこりの カードで いちばん 大きい 数字を えらぼう。', 'カードを 大きい 順に ならべて みよう。']
        : ['小さい 数字を 左の 位に おくと 小さい 数に なるよ。ただし、いちばん 左に 0は おけないよ。', '0は 左から 2つ目の 位に おこう。いちばん 左は 0以外で いちばん 小さい 数字だよ。', 'のこりの カードを 小さい 順に ならべよう。'],
      explain: `${dir === 'max' ? '大きい' : '小さい'} 数は ${answer} だよ。${dir === 'min' && cards.includes(0) ? '0は いちばん 左に おけないので、0以外の いちばん 小さい 数字を 先頭に したね。' : ''}`,
    };
  }
  if (level === 'kurabe-near') {
    for (let g = 0; g < 200; g++) {
      const cards = pickCards();
      const n = cards.length;
      const t = rnd(2, 9);
      const target = t * 10 ** (n - 1);
      const answer = nearestTo(cards, target);
      if (answer === null) continue;
      return {
        level, mode: 'near', cards, target,
        text: `${cardsHead(n)} ${fmtJP(target)}に いちばん 近い 数を つくりましょう。`,
        answer,
        hints: [`${fmtJP(target)}より 大きい 数と 小さい 数、どちらも 考えて みよう。`, `いちばん 左の 数字は ${t}か、${t}に 近い 数字に なるよ。のこりを 小さい 順（または 大きい 順）に ならべると ${fmtJP(target)}に 近づくよ。`, `2つの 数が ${fmtJP(target)}から どれだけ はなれて いるか くらべよう。`],
        explain: `${fmtJP(target)}に いちばん 近い 数は ${answer} だよ。${fmtJP(target)}より ${answer > target ? '大きい' : '小さい'} 数で、ちがいは ${Math.abs(answer - target)} だね。`,
      };
    }
    throw new Error('kurabe-near');
  }
  // kurabe-cond
  const cards = pickCards();
  const n = cards.length;
  for (let g = 0; g < 100; g++) {
    const cond = pick(['even', 'odd', 'five'] as const);
    const dir = pick(['min', 'max'] as const);
    const ok = cond === 'even' ? (d: number) => d % 2 === 0 : cond === 'odd' ? (d: number) => d % 2 === 1 : (d: number) => d === 0 || d === 5;
    const answer = bestWithLast(cards, ok, dir);
    if (answer === null) continue;
    const condText = cond === 'even' ? '偶数' : cond === 'odd' ? '奇数' : '5の 倍数';
    const lastHint = cond === 'five' ? '5の 倍数は、一の位が 0か 5の 数だよ。' : cond === 'even' ? '偶数は、一の位が 0・2・4・6・8の 数だよ。' : '奇数は、一の位が 1・3・5・7・9の 数だよ。';
    return {
      level, mode: 'cond', cards, cond, dir,
      text: `${cardsHead(n)} ${condText}の うち、いちばん ${dir === 'max' ? '大きい' : '小さい'} 数を つくりましょう。`,
      answer,
      hints: [lastHint, `先に 一の位の カードを きめよう。そのあと、のこりの カードを ${dir === 'max' ? '大きい' : '小さい'} 順に ならべるよ。`, `一の位に する カードは、${[...new Set(cards.filter(ok))].sort((a, b) => a - b).join('・')} の 中から えらべるよ。くらべて いちばん ${dir === 'max' ? '大きい' : '小さい'} 数に しよう。`],
      explain: `${condText}の うち いちばん ${dir === 'max' ? '大きい' : '小さい'} 数は ${answer} だよ。一の位は ${answer % 10}。`,
    };
  }
  throw new Error('kurabe-cond');
}

/** 子どもが ならべた 数字（左から）を しらべる。null なら 正解 */
export function checkCards(p: CardsProblem, digits: readonly number[]): Diag | null {
  const v = Number(digits.join(''));
  if (digits.length > 1 && digits[0] === 0) return { type: MISS.leadingZero, msg: 'いちばん 左に 0は おけないよ。0以外の 数字を 先頭に しよう。' };
  if (v === p.answer) return null;
  if (p.mode === 'max' || p.mode === 'min') {
    const other = p.mode === 'max' ? minNumber(p.cards) : maxNumber(p.cards);
    if (v === other) return { type: MISS.orderReverse, msg: p.mode === 'max' ? '小さい 順に ならべて いるよ。大きい 数字を 左に おこう。' : '大きい 順に ならべて いるよ。小さい 数字を 左に おこう。' };
    return { type: MISS.other, msg: p.mode === 'max' ? '大きい 数字から 順に ならべて いるか たしかめよう。' : '先頭は 0以外の いちばん 小さい 数字、そのあとは 小さい 順だよ。' };
  }
  if (p.mode === 'near') return { type: MISS.nearMiss, msg: `${fmtJP(p.target!)}に もっと 近い 数が あるよ。${fmtJP(p.target!)}より 大きい ほうと 小さい ほう、どちらも 考えよう。` };
  const ok = p.cond === 'even' ? v % 2 === 0 : p.cond === 'odd' ? v % 2 === 1 : v % 5 === 0;
  if (!ok) return { type: MISS.condForgot, msg: '条件に あって いないよ。一の位の 数字を たしかめよう。' };
  return { type: MISS.other, msg: '一の位に する カードを 変えると、もっと よい 数が できるよ。' };
}

/* ===================== 3けた×3けたの 筆算 ===================== */

export interface HissanProblem {
  level: 'keisan-hissan';
  a: number;
  b: number;
  /** 一の位・十の位・百の位 の かける数字 */
  digits: [number, number, number];
  /** 部分積（一の位・十の位・百の位）。位を ずらして 書く */
  partials: [number, number, number];
  total: number;
  hints: [string, string, string];
  explain: string;
}

export function generateHissan(): HissanProblem {
  const a = rnd(102, 999);
  const d: [number, number, number] = [rnd(1, 9), rnd(1, 9), rnd(1, 9)];
  const b = d[2] * 100 + d[1] * 10 + d[0];
  const partials: [number, number, number] = [a * d[0], a * d[1], a * d[2]];
  return {
    level: 'keisan-hissan', a, b, digits: d, partials, total: a * b,
    hints: ['かける数の 一の位から じゅんに かけよう。', '十の位の かけ算は 1つ 左に、百の位の かけ算は 2つ 左に ずらして 書くよ。', '部分積を 位を そろえて たすと 答えに なるよ。'],
    explain: `${a} × ${d[0]} ＝ ${partials[0]}、${a} × ${d[1]}（十の位）＝ ${partials[1]}を 1つ 左に、${a} × ${d[2]}（百の位）＝ ${partials[2]}を 2つ 左に 書いて、たして ${a * b} だね。`,
  };
}

export const HISSAN_COLS = 6;

/** 筆算の ますの 期待値。rows[0..2]＝部分積、rows[3]＝答え。右から 6ます（'' は からっぽ） */
export function hissanExpected(p: HissanProblem): string[][] {
  const row = (v: number, shift: number): string[] => {
    const s = String(v);
    const out: string[] = Array(HISSAN_COLS).fill('');
    for (let i = 0; i < s.length; i++) out[HISSAN_COLS - 1 - shift - i] = s[s.length - 1 - i]!;
    return out;
  };
  return [row(p.partials[0], 0), row(p.partials[1], 1), row(p.partials[2], 2), row(p.total, 0)];
}

export interface HissanCheck { diag: Diag | null; wrong: boolean[][] }

export function checkHissan(p: HissanProblem, cells: readonly (readonly string[])[]): HissanCheck {
  const exp = hissanExpected(p);
  const wrong = exp.map((r, i) => r.map((e, c) => (cells[i]?.[c] ?? '') !== e));
  if (!wrong.some((r) => r.some(Boolean))) return { diag: null, wrong };
  // 位が ずれて いる だけ（数字の ならびは 合って いるが、ますの 場所が ちがう）か
  for (let i = 0; i < 3; i++) {
    const row = cells[i] ?? [];
    const got = row.join('');
    if (got !== '' && got === String(p.partials[i]) && row.join(',') !== exp[i]!.join(',')) {
      return { diag: { type: MISS.shiftForgot, msg: `${['一の位', '十の位', '百の位'][i]}の かけ算の 答えは、${i}つ 左へ ずらして 書くよ。` }, wrong };
    }
  }
  const empty = cells.some((r) => r.every((c) => c === ''));
  return { diag: { type: MISS.cellWrong, msg: empty ? 'まだ 書いて いない 段が あるよ。ぜんぶ うめよう。' : '赤い ますを 見なおそう。かけ算の くり上がりと、たし算の くり上がりを たしかめよう。' }, wrong };
}

/* ===================== 0の ある かけ算の くふう ===================== */

export interface KufuuProblem {
  level: 'keisan-kufuu';
  a: number;
  b: number;
  x: number;
  y: number;
  /** a・b から とった 0の 数（あわせて） */
  zeros: number;
  core: number;
  answer: number;
  hints: [string, string, string];
  explain: string;
}

export function generateKufuu(): KufuuProblem {
  let x: number, y: number, p: number, q: number;
  do {
    x = rnd(12, 98); y = rnd(12, 98);
  } while (x % 10 === 0 || y % 10 === 0);
  p = rnd(1, 3); q = rnd(1, 3);
  if (p + q < 2) p = 2;
  const a = x * 10 ** p, b = y * 10 ** q;
  const core = x * y;
  const zeros = p + q;
  return {
    level: 'keisan-kufuu', a, b, x, y, zeros, core, answer: core * 10 ** zeros,
    hints: ['0を のぞいた 数どうしで 先に 計算しよう。', `${a}は ${x}の 後ろに 0が ${p}こ、${b}は ${y}の 後ろに 0が ${q}こ あるよ。`, '計算した 答えの 後ろに、とった 0を ぜんぶ つけよう。'],
    explain: `${x} × ${y} ＝ ${core}。とった 0が ${zeros}こ なので、${core}の 後ろに 0を ${zeros}こ つけて ${core * 10 ** zeros} だね。`,
  };
}

/* ===================== 入口 ===================== */

export { groupsFor, unitName };
