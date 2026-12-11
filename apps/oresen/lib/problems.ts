// このファイルは単元アプリ syo4-oresenngurafutohyou の src/lib/problems.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 「折れ線グラフと表」（小4）の 問題ジェネレーター集（答え方が「選ぶ」「数を入れる」の もの）。
 * 方眼に 点を うつ・区間を タップ・正の字で 数える 問題は problemsSpecial.ts。
 *
 * - yomi  : グラフを 読む（題・じく・1目もり・ある時の 数・いちばん 高い低い・差・文章題）
 * - henka : 変わり方（ふえる・へる・かたむき・変わった 量）
 * - kaku  : グラフを かく ための 目もり えらび（かく 操作は problemsSpecial.ts）
 * - kufuu : 波線・省く ところ・目もりの ちがう 2つの グラフ
 * - erabu : 棒と 折れ線の 使い分け・組み合わせグラフ・説明を えらぶ
 * - hyou  : 二次元の 表を 読む・合計を 求める
 *
 * どのジェネレーターも 純粋（画面を 読まない）。図は データ（graphData.ts）から つくり、
 * 答えは その データから 計算する。scripts/verify-problems.ts が 全レベルを 1万回ずつ 作って
 * 図の データから 答えを 計算しなおし、正答と 照合する。
 */
import { MISS } from './missTypes';
import { fix, fmt, numEq, pick, rnd, shuffle } from './rand';
import {
  CTXS, CTX_BY_ID, argMax, argMin, colSum, diffs, grandSum, labelValues, makeChooseScene, makeCombo, makeSeries, makeTable2,
  onLabeledLine, rowSum, t2noun, uniqueMax, uniqueMin,
  type ComboData, type Series, type Table2,
} from './graphData';

export { rnd, pick, shuffle };

/* ===================== 共通の型 ===================== */

export interface Diag { type: string; msg: string }

export interface HideOpts { title?: boolean; yUnit?: boolean; baseLabel?: boolean }

export interface GraphFig {
  t: 'graph';
  s: Series;
  hide?: HideOpts;
  /** その 横の 位置に 点線の ガイドを 引く */
  markX?: number;
  /** 色を つけて 目じるしを つける 区間（i 番目の 点と i+1 番目の 点の 間） */
  seg?: { i: number; tag: string }[];
  /** 左上に 出す 目じるし（A・B） */
  tag?: string;
}

/** 問題に 添える 図 */
export type Fig =
  | GraphFig
  | { t: 'pair'; a: GraphFig; b: GraphFig }
  | { t: 'combo'; c: ComboData; mark?: number }
  | { t: 'choose'; c: ComboData; order: ('bar' | 'line')[] }
  | { t: 'table2'; d: Table2 }
  | { t: 'axis'; labels: string[]; name: string; unit: string }
  | { t: 'stack'; figs: Fig[] }
  | { t: 'data'; xs: string[]; xName: string; yName: string; ys: string[]; unit: string };

export interface QProblem {
  level: string;
  kind: 'choice' | 'num';
  /** 問題文（答えを 含まない） */
  text: string;
  /** 大きく 出す 式・ことば */
  big?: string;
  fig?: Fig;
  /** 正解の あとに 見せる 図 */
  after?: Fig;
  choices?: string[];
  answerIndex?: number;
  /** 選択肢ごとの まちがいの 型（正解の 位置は null） */
  choiceDiag?: (Diag | null)[];
  answer?: number;
  /** 答えの うしろに 出す ことば（度・cm・人 など） */
  unit?: string;
  /** 小数点キーを 出すか（体温など 0.1 の 数） */
  decimal?: boolean;
  /** まちがえた 数の 答えを 診断する（正解を 入れると null） */
  diagnose?: (v: number) => Diag | null;
  hints: [string, string, string];
  explain: string;
  /** けいさんらんを 出すか（暗算では 厳しい 計算が ある 画面だけ） */
  scratch?: boolean;
  /** 図の データから 答えを 計算しなおす ための 目じるし（verify が 使う） */
  meta?: Record<string, number | string>;
}

const D = (type: string, msg: string): Diag => ({ type, msg });

const POLITE: Record<string, string> = {
  '上がった': '上がりました', '下がった': '下がりました', 'ふえた': 'ふえました', 'へった': 'へりました', 'のびた': 'のびました', 'ちぢんだ': 'ちぢみました',
};
const polite = (w: string): string => POLITE[w] ?? w;
const past = (adj: string): string => adj.replace(/い$/, 'かった');

function choiceQ(a: {
  level: string; text: string; big?: string; fig?: Fig; after?: Fig; correct: string; wrongs: { v: string; d: Diag }[];
  hints: [string, string, string]; explain: string; meta?: QProblem['meta'];
}): QProblem {
  const seen = new Set<string>([a.correct]);
  const wr = a.wrongs.filter((w) => !seen.has(w.v) && (seen.add(w.v), true));
  const all = shuffle([{ v: a.correct, d: null as Diag | null }, ...wr.map((w) => ({ v: w.v, d: w.d as Diag | null }))]);
  return {
    level: a.level, kind: 'choice', text: a.text, big: a.big, fig: a.fig, after: a.after,
    choices: all.map((x) => x.v), answerIndex: all.findIndex((x) => x.d === null), choiceDiag: all.map((x) => x.d),
    hints: a.hints, explain: a.explain, meta: a.meta,
  };
}

function numQ(a: {
  level: string; text: string; big?: string; fig?: Fig; after?: Fig; answer: number; unit?: string; decimal?: boolean;
  wrong?: { v: number; d: Diag }[]; hints: [string, string, string]; explain: string; scratch?: boolean; meta?: QProblem['meta'];
}): QProblem {
  const ans = fix(a.answer);
  const wr = (a.wrong ?? []).filter((w) => !numEq(w.v, ans));
  return {
    level: a.level, kind: 'num', text: a.text, big: a.big, fig: a.fig, after: a.after, answer: ans, unit: a.unit,
    decimal: a.decimal ?? !Number.isInteger(ans),
    diagnose: (v) => (numEq(v, ans) ? null : wr.find((w) => numEq(w.v, v))?.d ?? D(MISS.other, '')),
    hints: a.hints, explain: a.explain, scratch: a.scratch, meta: a.meta,
  };
}

const gfig = (s: Series, o: Partial<Omit<GraphFig, 't' | 's'>> = {}): GraphFig => ({ t: 'graph', s, ...o });
const ctxOf = (s: Series) => CTX_BY_ID[s.ctxId]!;
const isDec = (s: Series): boolean => !Number.isInteger(s.spec.tick);

/** 答えの 数が 軸の 数字や 横じくの 数字と 同じに ならない（数字を ひろうだけで 答えられない） */
export function leaksNumber(s: Series, v: number): boolean {
  if (onLabeledLine(s, v)) return true;
  return s.spec.xs.some((x) => x.replace('|', '').replace(/^午[前後]/, '') === fmt(v));
}

/** 区間の ことば（「午前9時から 10時」） */
export const span = (s: Series, i: number): string => `${s.xt[i]}から ${s.xt[i + 1]}`;

/* ===================== グラフを 読む ===================== */

const UNIT_POOL = ['度', 'cm', '人', 'kg', 'L', '円'];
const UNIT_EXCLUDE: Record<string, string[]> = { cm: ['mm', 'm'], 度: [], 人: [] };

function genYomiAxis(level: string): QProblem {
  const kind = pick(['title', 'unit', 'axes']);
  const s = makeSeries({ n: rnd(5, 6) });
  const ctx = ctxOf(s);
  const others = CTXS.filter((c) => c.yName !== ctx.yName);
  if (kind === 'title') {
    const wrongTitles = shuffle(others).filter((c, i, a) => a.findIndex((x) => x.yName === c.yName) === i).slice(0, 3).map((c) => pick(c.titles));
    return choiceQ({
      level, text: 'このグラフに 題を つけます。いちばん ふさわしい 題は どれですか。', fig: gfig(s, { hide: { title: true } }),
      correct: s.spec.title,
      wrongs: wrongTitles.map((t) => ({ v: t, d: D(MISS.axisMix, 'たてのじくに 書いてある ことばと、題の ことばが 合って いるかな。') })),
      hints: ['グラフの たてのじくの ことばに 注目しよう。', '横のじくは 何を あらわして いるかも 見てみよう。', 'たて・横の じくの ことばが 両方 入っている 題を えらぼう。'],
      explain: `たては「${s.spec.yName}」、横は「${s.spec.xName}」。だから 題は「${s.spec.title}」。`, meta: { k: 'title' },
    });
  }
  if (kind === 'unit') {
    const pool = UNIT_POOL.filter((u) => u !== ctx.unit && !(UNIT_EXCLUDE[ctx.unit] ?? []).includes(u));
    const wrongs = shuffle(pool).slice(0, 3);
    return choiceQ({
      level, text: 'たてのじくの（　）に あてはまる 単位は どれですか。', fig: gfig(s, { hide: { yUnit: true } }),
      correct: ctx.unit,
      wrongs: wrongs.map((u) => ({ v: u, d: D(MISS.unitWrong, `「${s.spec.yName}」を はかる とき、${u} は つかうかな。もう一度 かんがえよう。`) })),
      hints: ['グラフの 題を 読もう。何を はかった グラフかな。', 'たてのじくの ことばは 何かな。', 'それを はかる ときに つかう 単位を えらぼう。'],
      explain: `「${s.spec.yName}」は ${ctx.unit}で あらわすよ。`, meta: { k: 'unit' },
    });
  }
  const oc = pick(others.filter((c) => c.xName !== ctx.xName && c.yName !== ctx.yName));
  const ok = `たて：${s.spec.yName}　横：${s.spec.xName}`;
  return choiceQ({
    level, text: 'このグラフの たてのじくと 横のじくは、それぞれ 何を あらわしていますか。', fig: gfig(s),
    correct: ok,
    wrongs: [
      { v: `たて：${s.spec.xName}　横：${s.spec.yName}`, d: D(MISS.axisMix, 'たてと 横を とりちがえて いないかな。「(　)」の 単位の ついた じくを たしかめよう。') },
      { v: `たて：${s.spec.yName}　横：${oc.xName}`, d: D(MISS.axisMix, '横のじくの ことばを、もう一度 見てみよう。') },
      { v: `たて：${oc.yName}　横：${s.spec.xName}`, d: D(MISS.axisMix, 'たてのじくの ことばを、もう一度 見てみよう。') },
    ],
    hints: ['たてのじくの 上に 書いてある ことばを 見よう。', '横のじくの ことばも 見よう。', '「たて」と「横」を まちがえないように えらぼう。'],
    explain: `たては「${s.spec.yName}${s.spec.unit}」、横は「${s.spec.xName}」を あらわしているよ。`, meta: { k: 'axes' },
  });
}

function genYomiTick(level: string): QProblem {
  const s = makeSeries({ n: rnd(5, 6), ok: (x) => !labelValues(x.spec).includes(x.spec.tick) && !x.spec.xs.includes(fmt(x.spec.tick)) });
  const { tick, labelEvery } = s.spec;
  const step = fix(tick * labelEvery);
  return numQ({
    level, text: 'たてのじくの 1目もりは、いくつを あらわしていますか。', fig: gfig(s), answer: tick, unit: s.spec.unit, decimal: isDec(s),
    wrong: [
      { v: step, d: D(MISS.tickSize, '数字が 書いてある 線から となりの 線までは 1目もりでは ないよ。その 間を 何目もりに 分けているか 数えよう。') },
      ...(tick !== 1 ? [{ v: 1, d: D(MISS.tickSize, '1目もりが いつも 1とは かぎらないよ。となりの 数字の ちがいを 目もりの 数で わろう。') }] : []),
      { v: fix(step / (labelEvery + 1)), d: D(MISS.tickCount, '目もりの 線の 数ではなく、線と 線の すきまの 数を 数えよう。') },
      { v: fix(step / (labelEvery - 1)), d: D(MISS.tickCount, '目もりの 線の 数ではなく、線と 線の すきまの 数を 数えよう。') },
      { v: fix(tick * 2), d: D(MISS.tickCount, 'すきまの 数を もう一度 数えよう。') },
      { v: fix(tick / 2), d: D(MISS.tickCount, 'すきまの 数を もう一度 数えよう。') },
    ],
    hints: ['たてのじくの 数字が 書いてある 線に 注目しよう。', 'となりあう 数字が 書いてある 線の ちがいを 見つけよう。', 'その 2本の 線の 間が 何目もりに 分かれているか 数えて、ちがいを 目もりの 数で わろう。'],
    explain: `数字の ある 線の ちがいは ${fmt(step)}、その間は ${labelEvery}目もり。${fmt(step)} ÷ ${labelEvery} ＝ ${fmt(tick)}。1目もりは ${fmt(tick)}${s.spec.unit}。`,
    meta: { k: 'tick' },
  });
}

function genYomiValue(level: string, forceBroken = false): QProblem {
  let i = 0;
  const s = makeSeries({
    n: rnd(5, 7),
    ok: (x) => {
      if (forceBroken && !x.spec.broken) return false;
      i = rnd(0, x.vals.length - 1);
      return !leaksNumber(x, x.vals[i]!) && x.vals.filter((v) => v === x.vals[i]).length === 1;
    },
  });
  const v = s.vals[i]!;
  const { tick, base, labelEvery } = s.spec;
  const labs = labelValues(s.spec);
  const below = Math.max(...labs.filter((l) => l <= v));
  const above = Math.min(...labs.filter((l) => l >= v));
  return numQ({
    level, text: `${s.xt[i]}の ${s.spec.yName}は いくつですか。`, fig: gfig(s, { markX: i }), answer: v, unit: s.spec.unit, decimal: isDec(s),
    wrong: [
      { v: below, d: D(MISS.valueNear, 'いちばん 近い 数字だけを 読んで いないかな。数字の ない 線も 1目もりずつ 数えよう。') },
      { v: above, d: D(MISS.valueNear, 'いちばん 近い 数字だけを 読んで いないかな。数字の ない 線も 1目もりずつ 数えよう。') },
      { v: fix(v + tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。点が のっている 線を、数字の ある 線から 数えなおそう。') },
      { v: fix(v - tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。点が のっている 線を、数字の ある 線から 数えなおそう。') },
      ...(i > 0 ? [{ v: s.vals[i - 1]!, d: D(MISS.valueSlide, 'となりの 点を 読んで いないかな。点線の 下の 時を たしかめよう。') }] : []),
      ...(i < s.vals.length - 1 ? [{ v: s.vals[i + 1]!, d: D(MISS.valueSlide, 'となりの 点を 読んで いないかな。点線の 下の 時を たしかめよう。') }] : []),
      ...(base > 0 ? [{ v: fix(s.ks[i]! * tick), d: D(MISS.waveMissed, '波線で 省いた ところが あるよ。いちばん 下の 線は 0では ないよ。') }] : []),
    ],
    hints: ['点線を 下の 横じくまで たどって、何の 時か たしかめよう。', '点の 高さが、数字の ある どの 線の 近くか 見よう。', `数字の ある 線から、1目もり（${fmt(tick)}）ずつ ${labelEvery > 1 ? '数えて' : ''} 点の 高さまで 読もう。`],
    explain: `${s.xt[i]}の 点は ${fmt(v)}${s.spec.unit}の ところ。1目もりは ${fmt(tick)}${s.spec.unit}だよ。`, meta: { k: 'value', i },
  });
}

function genYomiMaxMin(level: string): QProblem {
  const s = makeSeries({ n: rnd(5, 7), ok: (x) => uniqueMax(x.vals) && uniqueMin(x.vals) });
  const ctx = ctxOf(s);
  const hi = Math.random() < 0.5;
  const target = hi ? argMax(s.vals) : argMin(s.vals);
  const opp = hi ? argMin(s.vals) : argMax(s.vals);
  const others = shuffle(s.vals.map((_, i) => i).filter((i) => i !== target && i !== opp)).slice(0, 2);
  const cand = shuffle([opp, ...others]);
  const word = hi ? ctx.hi : ctx.lo;
  return choiceQ({
    level, text: `${s.spec.yName}が いちばん ${word} のは、いつですか。`, fig: gfig(s), correct: s.xt[target]!,
    wrongs: cand.map((i) => ({
      v: s.xt[i]!,
      d: i === opp ? D(MISS.hiLo, `${hi ? '高い' : '低い'}と ${hi ? '低い' : '高い'}を とりちがえて いないかな。もう一度 問題文を 読もう。`) : D(MISS.other, 'ほかの 点と くらべて みよう。いちばん 上（下）に ある 点は どれかな。'),
    })),
    hints: ['グラフの 点を 見くらべよう。', `いちばん ${hi ? '上' : '下'}に ある 点を さがそう。`, 'その 点の 真下の 横じくの ことばを 読もう。'],
    explain: `いちばん ${word} のは ${s.xt[target]}。${s.spec.yName}は ${fmt(s.vals[target]!)}${s.spec.unit}だよ。`, meta: { k: hi ? 'max' : 'min' },
  });
}

function genYomiDiff(level: string): QProblem {
  let i = 0, j = 0;
  const s = makeSeries({
    n: rnd(5, 7),
    ok: (x) => {
      i = rnd(0, x.vals.length - 2);
      j = rnd(i + 1, x.vals.length - 1);
      const d = Math.abs(fix(x.vals[j]! - x.vals[i]!));
      return d > 0 && !leaksNumber(x, d);
    },
  });
  const ctx = ctxOf(s);
  const vi = s.vals[i]!, vj = s.vals[j]!;
  const d = Math.abs(fix(vj - vi));
  const word = vj > vi ? polite(ctx.up) : polite(ctx.down);
  return numQ({
    level, text: `${s.xt[i]}から ${s.xt[j]}までに、${s.spec.yName}は 何${s.spec.unit} ${word}か。`, fig: gfig(s, { markX: j }), answer: d, unit: s.spec.unit, decimal: isDec(s),
    wrong: [
      { v: vi, d: D(MISS.diffMix, `${s.xt[i]}の 数を そのまま 答えて いるよ。ちがいを もとめるには ひき算を しよう。`) },
      { v: vj, d: D(MISS.diffMix, `${s.xt[j]}の 数を そのまま 答えて いるよ。ちがいを もとめるには ひき算を しよう。`) },
      { v: fix(vi + vj), d: D(MISS.diffAdd, 'ふえた（へった）数は、2つの 数の ちがいだよ。たし算ではなく ひき算を しよう。') },
      { v: fix(d + s.spec.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。どちらかの 点を 読みなおそう。') },
      { v: fix(d - s.spec.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。どちらかの 点を 読みなおそう。') },
      { v: fix(Math.abs(s.ks[j]! - s.ks[i]!)), d: D(MISS.tickSize, '目もりの 数を 答えて いるよ。1目もりの 大きさを かけよう。') },
    ],
    hints: [`${s.xt[i]}と ${s.xt[j]}の 点を、それぞれ 読もう。`, '2つの 数の どちらが 大きいか 見て、大きい 方から 小さい 方を ひこう。', 'ひき算の 答えに、単位を つけて 答えよう。'],
    explain: `${s.xt[i]}は ${fmt(vi)}、${s.xt[j]}は ${fmt(vj)}。${fmt(Math.max(vi, vj))} − ${fmt(Math.min(vi, vj))} ＝ ${fmt(d)}${s.spec.unit}。`, meta: { k: 'diff', i, j },
  });
}

function genYomiWord(level: string): QProblem {
  const kind = pick(['rev', 'count', 'range']);
  if (kind === 'rev') {
    let tgt = 0;
    const s = makeSeries({
      n: rnd(5, 7),
      ok: (x) => { tgt = rnd(0, x.vals.length - 1); const v = x.vals[tgt]!; return x.vals.filter((y) => y === v).length === 1 && !x.spec.xs.includes(fmt(v)); },
    });
    const v = s.vals[tgt]!;
    const cand = [tgt - 1, tgt + 1, tgt + 2, tgt - 2].filter((i) => i >= 0 && i < s.vals.length);
    return choiceQ({
      level, text: `${s.spec.yName}が ${fmt(v)}${s.spec.unit}に なったのは、いつですか。`, fig: gfig(s), correct: s.xt[tgt]!,
      wrongs: shuffle(cand).slice(0, 3).map((i) => ({ v: s.xt[i]!, d: D(MISS.valueSlide, 'となりの 点を 読んで いないかな。点の 高さを 目もりで たしかめよう。') })),
      hints: ['たてのじくで その 数の 線を さがそう。', 'その 線の 高さの 点を さがそう。', 'その 点の 真下の 横じくの ことばを 読もう。'],
      explain: `${fmt(v)}${s.spec.unit}の 点は ${s.xt[tgt]}の ところ。`, meta: { k: 'rev', i: tgt },
    });
  }
  if (kind === 'count') {
    let thr = 0, cnt = 0;
    const s = makeSeries({
      n: rnd(6, 7),
      ok: (x) => {
        const sorted = [...new Set(x.vals)].sort((a, b) => a - b);
        if (sorted.length < 4) return false;
        const m = rnd(1, sorted.length - 2);
        thr = fix((sorted[m]! + sorted[m - 1]!) / 2);
        if (x.vals.includes(thr) || onLabeledLine(x, thr)) {
          thr = sorted[m]! - x.spec.tick; // 点とかさならない 値
          if (x.vals.includes(thr)) return false;
        }
        cnt = x.vals.filter((v) => v > thr).length;
        return cnt >= 1 && cnt <= x.vals.length - 1 && !x.spec.xs.includes(fmt(thr));
      },
    });
    const ctx = ctxOf(s);
    return numQ({
      level, text: `${s.spec.yName}が ${fmt(thr)}${s.spec.unit}より ${past(ctx.hi)}のは、何回 ありますか。（点の 数を 数えよう）`, fig: gfig(s), answer: cnt, unit: '回',
      wrong: [
        { v: s.vals.length - cnt, d: D(MISS.hiLo, `${ctx.hi}と ${ctx.lo}を とりちがえて いないかな。もう一度 問題文を 読もう。`) },
        { v: cnt + 1, d: D(MISS.other, '数えすぎて いないかな。点の ひとつ ひとつを 目もりで たしかめよう。') },
        { v: cnt - 1, d: D(MISS.other, '数えもらして いないかな。点の ひとつ ひとつを 目もりで たしかめよう。') },
      ],
      hints: [`${fmt(thr)}${s.spec.unit}の ところに 線を ひいて みよう。`, 'その 線より 上に ある 点を 数えよう。', '線の 上に あるのは 何この 点かな。'],
      explain: `${fmt(thr)}${s.spec.unit}より ${ctx.hi} 点は ${cnt}こ。だから ${cnt}回。`, meta: { k: 'count', thr },
    });
  }
  const s = makeSeries({ n: rnd(5, 7), ok: (x) => !leaksNumber(x, Math.max(...x.vals) - Math.min(...x.vals)) });
  const ctx = ctxOf(s);
  const mx = Math.max(...s.vals), mn = Math.min(...s.vals);
  const r = fix(mx - mn);
  return numQ({
    level, text: `いちばん ${ctx.hi} ときと、いちばん ${ctx.lo} ときの ${s.spec.yName}の ちがいは、何${s.spec.unit}ですか。`, fig: gfig(s), answer: r, unit: s.spec.unit, decimal: isDec(s),
    wrong: [
      { v: mx, d: D(MISS.diffMix, 'いちばん ' + ctx.hi + ' ときの 数を そのまま 答えて いるよ。ちがいは ひき算で 求めよう。') },
      { v: mn, d: D(MISS.diffMix, 'いちばん ' + ctx.lo + ' ときの 数を そのまま 答えて いるよ。ちがいは ひき算で 求めよう。') },
      { v: fix(mx + mn), d: D(MISS.diffAdd, 'ちがいは たし算ではなく ひき算で 求めよう。') },
      { v: fix(r + s.spec.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。どちらかの 点を 読みなおそう。') },
      { v: fix(r - s.spec.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。どちらかの 点を 読みなおそう。') },
    ],
    hints: ['いちばん 上の 点と いちばん 下の 点を さがそう。', 'それぞれの 数を 目もりから 読もう。', '大きい 方から 小さい 方を ひこう。'],
    explain: `いちばん 大きいのは ${fmt(mx)}、いちばん 小さいのは ${fmt(mn)}。${fmt(mx)} − ${fmt(mn)} ＝ ${fmt(r)}${s.spec.unit}。`, meta: { k: 'range' },
  });
}

/* ===================== 変わり方 ===================== */

type Trend = 'up' | 'down' | 'flat';
const trendOf = (d: number): Trend => (d > 0 ? 'up' : d < 0 ? 'down' : 'flat');

function genHenkaTrend(level: string): QProblem {
  const target = pick<Trend>(['up', 'down', 'flat']);
  const variant = pick(['which', 'where']);
  const s = makeSeries({
    n: rnd(6, 7), flatP: 0.3,
    ok: (x) => { const t = diffs(x).map(trendOf); return t.filter((q) => q === target).length >= 1 && (variant === 'which' || t.filter((q) => q !== target).length >= 3); },
  });
  const ctx = ctxOf(s);
  const ds = diffs(s);
  const idx = ds.map((_, i) => i).filter((i) => trendOf(ds[i]!) === target);
  if (variant === 'which') {
    const i = pick(idx);
    const w = ctx.trend;
    return choiceQ({
      level, text: `${span(s, i)}の 間、${s.spec.yName}は どうなっていますか。`, fig: gfig(s, { seg: [{ i, tag: '' }] }), correct: w[target],
      wrongs: (['up', 'down', 'flat'] as Trend[]).filter((t) => t !== target).map((t) => ({
        v: w[t],
        d: target === 'flat' ? D(MISS.trendFlat, 'となりあう 点の 高さが 同じ とき、線は 横に まっすぐ だよ。そのとき 変わって いないね。')
          : t === 'flat' ? D(MISS.trendFlat, '点の 高さが ちがうよ。線が かたむいて いるね。')
            : D(MISS.trendReverse, `右へ 進むと 線が ${target === 'up' ? '上がって' : '下がって'} いるかな。上がり下がりを とりちがえて いないかな。`),
      })),
      hints: ['その 区間の 左の 点と 右の 点を 見つけよう。', '左の 点より 右の 点が 上か 下か 同じか 見よう。', '右へ 進むと 線が 上がるか 下がるか 変わらないかな。'],
      explain: `${s.xt[i]}は ${fmt(s.vals[i]!)}、${s.xt[i + 1]}は ${fmt(s.vals[i + 1]!)}。だから ${w[target]}よ。`, meta: { k: 'trend', i, trend: target },
    });
  }
  const i = pick(idx);
  const others = shuffle(ds.map((_, k) => k).filter((k) => trendOf(ds[k]!) !== target)).slice(0, 3);
  return choiceQ({
    level, text: `${s.spec.yName}が ${ctx.trend[target]}のは、どの 間ですか。`, fig: gfig(s), correct: span(s, i),
    wrongs: others.map((k) => ({
      v: span(s, k),
      d: trendOf(ds[k]!) === 'flat' ? D(MISS.trendFlat, 'その 間は 変わって いないよ。線が 横に まっすぐ かどうか 見よう。')
        : target === 'flat' ? D(MISS.trendFlat, 'その 間は 線が かたむいて いるよ。変わって いるね。')
          : D(MISS.trendReverse, 'その 間は 反対に 変わって いるよ。上がり下がりを たしかめよう。'),
    })),
    hints: ['それぞれの 区間の 線を 見よう。', `${target === 'up' ? '右上がり' : target === 'down' ? '右下がり' : '横に まっすぐ'}の 線は どこかな。`, 'その 区間の 左と 右の ことばを 読もう。'],
    explain: `${span(s, i)}の 間は ${ctx.trend[target]}よ。`, meta: { k: 'trendWhere', i, trend: target },
  });
}

export function intervalsPair(s: Series): { a: number; b: number } | null {
  const ds = diffs(s);
  const idx = ds.map((_, i) => i);
  for (let t = 0; t < 60; t++) {
    const a = pick(idx), b = pick(idx);
    if (a === b) continue;
    if (Math.abs(ds[a]!) === Math.abs(ds[b]!)) continue;
    const ma = (s.vals[a]! + s.vals[a + 1]!) / 2, mb = (s.vals[b]! + s.vals[b + 1]!) / 2;
    if (ma === mb) continue;
    const bigger = Math.abs(ds[a]!) > Math.abs(ds[b]!) ? a : b;
    const higher = ma > mb ? a : b;
    if (bigger === higher) continue; // 高い 方が 大きく 変わる 場合は わなに ならない
    return { a, b };
  }
  return null;
}

function genHenkaSlope(level: string): QProblem {
  const kind = pick(['cmp', 'cmp', 'say', 'dir']);
  if (kind === 'cmp') {
    let pr: { a: number; b: number } | null = null;
    const s = makeSeries({ n: rnd(5, 7), flatP: 0.05, ok: (x) => { pr = intervalsPair(x); return pr !== null; } });
    const { a, b } = pr!;
    const ds = diffs(s);
    const bigger = Math.abs(ds[a]!) > Math.abs(ds[b]!) ? a : b;
    const sw = Math.random() < 0.5;
    const ia = sw ? b : a, ib = sw ? a : b; // ア・イ の 割りあて
    const ans = bigger === ia ? 'ア' : 'イ';
    const higher = ((s.vals[ia]! + s.vals[ia + 1]!) > (s.vals[ib]! + s.vals[ib + 1]!)) ? 'ア' : 'イ';
    return choiceQ({
      level, text: `ア と イの 線の うち、${s.spec.yName}の 変わり方が 大きいのは どちらですか。`, fig: gfig(s, { seg: [{ i: ia, tag: 'ア' }, { i: ib, tag: 'イ' }] }),
      correct: ans,
      wrongs: [
        { v: ans === 'ア' ? 'イ' : 'ア', d: ans === higher ? D(MISS.slopeRead, '線の かたむきを くらべよう。急な ほうが 変わり方が 大きいよ。') : D(MISS.valueBased, `高い ところに ある 線ではなく、かたむきが 急な ほうを えらぼう。変わり方は ${ctxOf(s).hi}かどうかでは 決まらないよ。`) },
        { v: '同じ', d: D(MISS.slopeRead, '2つの 線の かたむきを くらべよう。同じでは ないよ。') },
      ],
      hints: ['ア と イの 線を それぞれ 見よう。', '線の かたむきが 急なのは どちらかな。', '高い ところに あるかどうかではなく、左右の 点の 高さの ちがいを くらべよう。'],
      explain: `かたむきが 急な ほうが 変わり方が 大きいよ。アの 変わり方は ${fmt(Math.abs(ds[ia]!))}、イの 変わり方は ${fmt(Math.abs(ds[ib]!))}。`, meta: { k: 'cmp', ia, ib },
    });
  }
  if (kind === 'say') {
    const s = makeSeries({ n: rnd(5, 7) });
    return choiceQ({
      level, text: '折れ線グラフで、線の かたむきが 急な ところは、変わり方が どうなっていますか。', fig: gfig(s), correct: '変わり方が 大きい',
      wrongs: [
        { v: '変わり方が 小さい', d: D(MISS.slopeRead, '急に 上がる（下がる）ところは、短い 間に たくさん 変わって いるね。') },
        { v: '変わり方は かたむきでは 決まらない', d: D(MISS.slopeRead, '線の かたむきで 変わり方が わかるよ。') },
        { v: '数が 大きい', d: D(MISS.valueBased, '数の 大きさ（高さ）と、変わり方（かたむき）は べつの ことだよ。') },
      ],
      hints: ['となりあう 点を むすぶ 線を 見よう。', '線が 急な ところは、短い 間に どれだけ 上がったり 下がったり しているかな。', '同じ 時間で たくさん 変わるほど、線は 急に なるよ。'],
      explain: '線の かたむきが 急な ところほど、変わり方が 大きいよ。', meta: { k: 'say' },
    });
  }
  const target = pick<Trend>(['up', 'down']);
  let idx = 0;
  const s = makeSeries({ n: rnd(5, 7), ok: (x) => { const d = diffs(x); const c = d.map((_, i) => i).filter((i) => trendOf(d[i]!) === target); if (c.length === 0) return false; idx = pick(c); return true; } });
  const ctx = ctxOf(s);
  return choiceQ({
    level, text: `ア の ところは、線が ${target === 'up' ? '右上がり' : '右下がり'}です。${s.spec.yName}は どうなっていますか。`, fig: gfig(s, { seg: [{ i: idx, tag: 'ア' }] }),
    correct: ctx.trend[target],
    wrongs: [
      { v: ctx.trend[target === 'up' ? 'down' : 'up'], d: D(MISS.trendReverse, '右へ 進むと 線が 上がるのが「右上がり」、下がるのが「右下がり」だよ。') },
      { v: ctx.trend.flat, d: D(MISS.trendFlat, '線が かたむいて いるのは 変わって いる しるしだよ。変わらない ときは 横に まっすぐ。') },
    ],
    hints: ['「右上がり」は 右へ 進むと 線が どうなるかな。', '左の 点と 右の 点の 高さを くらべよう。', '右の 点が 高ければ ふえて いるよ。'],
    explain: `右${target === 'up' ? '上' : '下'}がりの 線は、${s.spec.yName}が ${ctx.trend[target]}しるしだよ。`, meta: { k: 'dir', i: idx, trend: target },
  });
}

function genHenkaAmount(level: string): QProblem {
  const kind = pick<'up' | 'down' | 'abs'>(['up', 'down', 'abs', 'abs']);
  let r = 0;
  const s = makeSeries({
    n: rnd(5, 7),
    ok: (x) => {
      const d = diffs(x);
      const m = kind === 'up' ? d.map((v) => Math.max(0, v)) : kind === 'down' ? d.map((v) => Math.max(0, -v)) : d.map(Math.abs);
      if (!uniqueMax(m) || Math.max(...m) <= 0) return false;
      r = Math.max(...m);
      const range = fix(Math.max(...x.vals) - Math.min(...x.vals));
      return range !== r && !leaksNumber(x, r) && !x.vals.includes(r);
    },
  });
  const ctx = ctxOf(s);
  const d = diffs(s);
  const m = kind === 'up' ? d.map((v) => Math.max(0, v)) : kind === 'down' ? d.map((v) => Math.max(0, -v)) : d.map(Math.abs);
  const at = argMax(m);
  const range = fix(Math.max(...s.vals) - Math.min(...s.vals));
  const word = kind === 'up' ? `いちばん 大きく ${polite(ctx.up)}` : kind === 'down' ? `いちばん 大きく ${polite(ctx.down)}` : 'いちばん 大きく 変わりました';
  return numQ({
    level, text: `${s.spec.yName}が ${word}のは、どの 間ですか。その 間に 何${s.spec.unit} 変わりましたか。（となりあう 点の ちがい）`, fig: gfig(s), answer: r, unit: s.spec.unit, decimal: isDec(s),
    wrong: [
      { v: range, d: D(MISS.amountMix, 'いちばん 高い 時と 低い 時の ちがいを 答えて いるよ。となりあう 点の ちがいの うち、いちばん 大きい ものを さがそう。') },
      { v: s.vals[at]!, d: D(MISS.diffMix, '点の 高さを そのまま 答えて いるよ。2つの 点の ちがいを 求めよう。') },
      { v: s.vals[at + 1]!, d: D(MISS.diffMix, '点の 高さを そのまま 答えて いるよ。2つの 点の ちがいを 求めよう。') },
      { v: fix(r + s.spec.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。2つの 点を 読みなおそう。') },
      { v: fix(r - s.spec.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。2つの 点を 読みなおそう。') },
    ],
    hints: ['となりあう 点の ちがいを、ぜんぶの 区間で くらべよう。', 'かたむきが いちばん 急な 区間が 見つかるかな。', 'その 区間の 2つの 点を 読んで、大きい 方から 小さい 方を ひこう。'],
    explain: `いちばん 変わったのは ${span(s, at)}の 間。${fmt(Math.max(s.vals[at]!, s.vals[at + 1]!))} − ${fmt(Math.min(s.vals[at]!, s.vals[at + 1]!))} ＝ ${fmt(r)}${s.spec.unit}。`, meta: { k: 'amount', mode: kind },
  });
}

function genHenkaWord(level: string): QProblem {
  const kind = pick(['where', 'count', 'cmp']);
  if (kind === 'where') {
    let at = 0;
    const s = makeSeries({
      n: rnd(5, 7),
      ok: (x) => {
        const m = diffs(x).map(Math.abs);
        if (!uniqueMax(m)) return false;
        at = argMax(m);
        // 高い ところの 区間が わなに なる
        const hiSeg = x.vals.slice(1).map((v, i) => v + x.vals[i]!);
        return argMax(hiSeg) !== at;
      },
    });
    const ctx = ctxOf(s);
    const ds = diffs(s);
    const hiSeg = s.vals.slice(1).map((v, i) => v + s.vals[i]!);
    const trap = argMax(hiSeg);
    const cand = [trap, ...shuffle(ds.map((_, i) => i).filter((i) => i !== at && i !== trap)).slice(0, 2)];
    return choiceQ({
      level, text: `${s.spec.yName}の 変わり方が いちばん 大きいのは、どの 間ですか。`, fig: gfig(s), correct: span(s, at),
      wrongs: cand.map((i) => ({
        v: span(s, i),
        d: i === trap ? D(MISS.valueBased, `${ctx.hi} ところが 変わり方が 大きいとは かぎらないよ。かたむきを くらべよう。`) : D(MISS.slopeRead, 'その 区間より かたむきが 急な ところが あるよ。くらべよう。'),
      })),
      hints: ['それぞれの 区間の かたむきを 見よう。', '線が いちばん 急な ところは どこかな。', '高さではなく、2つの 点の ちがいが いちばん 大きい 区間を えらぼう。'],
      explain: `かたむきが いちばん 急なのは ${span(s, at)}の 間。ちがいは ${fmt(Math.abs(ds[at]!))}${s.spec.unit}。`, meta: { k: 'where', i: at },
    });
  }
  if (kind === 'count') {
    const target = pick<'up' | 'down'>(['up', 'down']);
    let c = 0;
    const s = makeSeries({ n: rnd(6, 7), flatP: 0.2, ok: (x) => { const d = diffs(x); c = d.filter((v) => trendOf(v) === target).length; return c >= 1 && c <= d.length - 2; } });
    const ctx = ctxOf(s);
    const ds = diffs(s);
    return numQ({
      level, text: `${s.spec.yName}が ${ctx.trend[target]}のは、いくつの 間ですか。（となりあう 点を むすぶ 線の 数で 数えよう）`, fig: gfig(s), answer: c, unit: 'こ',
      wrong: [
        { v: ds.length - c, d: D(MISS.trendReverse, `${target === 'up' ? '上がる' : '下がる'}と ${target === 'up' ? '下がる' : '上がる'}を とりちがえて いないかな。`) },
        { v: ds.filter((v) => trendOf(v) === 'flat').length + c, d: D(MISS.trendFlat, '横に まっすぐな 線は、変わっていない 区間だよ。数に 入れないよ。') },
        { v: c + 1, d: D(MISS.other, '数えすぎて いないかな。1本ずつ たしかめよう。') },
        { v: c - 1, d: D(MISS.other, '数えもらして いないかな。1本ずつ たしかめよう。') },
      ],
      hints: ['となりあう 点を むすぶ 線を 1本ずつ 見よう。', `右上がりに なっている 線に しるしを つけよう。`, 'しるしを つけた 線の 数を 数えよう。'],
      explain: `${ctx.trend[target]}のは ${c}こ の 間だよ。`, meta: { k: 'countTrend', trend: target },
    });
  }
  let a = 0, b = 0;
  const s = makeSeries({
    n: rnd(5, 7),
    ok: (x) => {
      const d = diffs(x).map(Math.abs);
      a = rnd(0, d.length - 1); b = rnd(0, d.length - 1);
      if (a === b || d[a] === d[b]) return false;
      return !leaksNumber(x, fix(Math.abs(d[a]! - d[b]!)));
    },
  });
  const ds = diffs(s).map(Math.abs);
  const r = fix(Math.abs(ds[a]! - ds[b]!));
  return numQ({
    level, text: `${span(s, a)}の 変わった 量と、${span(s, b)}の 変わった 量の ちがいは、何${s.spec.unit}ですか。`, fig: gfig(s, { seg: [{ i: a, tag: 'ア' }, { i: b, tag: 'イ' }] }), answer: r, unit: s.spec.unit, decimal: isDec(s),
    wrong: [
      { v: fix(ds[a]! + ds[b]!), d: D(MISS.diffAdd, '「ちがい」は ひき算で 求めよう。たし算ではないよ。') },
      { v: ds[a]!, d: D(MISS.amountMix, 'ア の 変わった 量だけを 答えて いるよ。イ の 量との ちがいを 求めよう。') },
      { v: ds[b]!, d: D(MISS.amountMix, 'イ の 変わった 量だけを 答えて いるよ。ア の 量との ちがいを 求めよう。') },
    ],
    hints: ['まず ア の 区間で 変わった 量を 求めよう。', '次に イ の 区間で 変わった 量を 求めよう。', '2つの 量を くらべて、大きい 方から 小さい 方を ひこう。'],
    explain: `ア は ${fmt(ds[a]!)}、イ は ${fmt(ds[b]!)}。ちがいは ${fmt(r)}${s.spec.unit}。`, meta: { k: 'cmpAmount', a, b },
  });
}

/* ===================== グラフを かく（目もりえらび） ===================== */

function genKakuScale(level: string): QProblem {
  if (Math.random() < 0.65) {
    for (let t = 0; t < 2000; t++) {
      const ctx = pick(CTXS.filter((c) => c.plot.ticks.length > 0));
      const tick = pick(ctx.plot.ticks);
      const base = pick(ctx.plot.bases);
      const rows = rnd(8, 12);
      const n = rnd(4, 6);
      const ks = Array.from({ length: n }, () => rnd(1, rows - 1));
      if (!ks.includes(rows - 1) && !ks.includes(rows - 2)) continue;
      if (!ks.some((k) => k % 2 === 1) || !ks.some((k) => k % 5 !== 0)) continue;
      const vals = ks.map((k) => fix(base + k * tick));
      const cands = [fix(tick / 2), tick, fix(tick * 2), fix(tick * 5)];
      const valid = (c: number): boolean => {
        const need = Math.ceil(fix((Math.max(...vals) - base) / c) - 1e-9);
        return vals.every((v) => Number.isInteger(Math.round(fix((v - base) / c) * 1e6) / 1e6)) && need >= 7 && need <= 12;
      };
      if (cands.filter(valid).length !== 1 || !valid(tick)) continue;
      const x = ctx.makeX(n);
      const s: Series = { ctxId: ctx.id, spec: { title: pick(ctx.titles), xName: ctx.xName, yName: ctx.yName, unit: ctx.unit, xs: x.xs, xUnit: ctx.xUnit, tick, labelEvery: 5, base, rows, broken: base > 0 }, xt: x.xt, ks, vals };
      const dec = !Number.isInteger(tick);
      return choiceQ({
        level,
        text: `${s.spec.title}を 折れ線グラフに かきます。たてのじくは ${fmt(base)}${base > 0 ? '（0から ' + fmt(base) + 'までは 波線で 省きます）' : ''}から はじめて、目もりは 12目もりまで つかえます。1目もりを いくつに すると かけますか。`,
        fig: { t: 'data', xs: x.xt, xName: ctx.xName, yName: ctx.yName, ys: vals.map(fmt), unit: ctx.unit },
        correct: `${fmt(tick)}${ctx.unit}`,
        wrongs: cands.filter((c) => c !== tick).map((c) => ({
          v: `${fmt(c)}${ctx.unit}`,
          d: c < tick ? D(MISS.scaleSmall, '目もりが 細かすぎて、いちばん 大きい 数が 12目もりの 中に のらないよ。') : D(MISS.scaleBig, '目もりが 大きすぎて、線の 上に のらない 数が あるよ。すべての 数が のる 目もりに しよう。'),
        })),
        hints: ['表の いちばん 大きい 数と、はじめの 数の ちがいを 見よう。', 'ちがいが 12目もりの 中に おさまる 目もりを さがそう。', 'さらに、表の すべての 数が 目もりの 線の 上に のる ことを たしかめよう。'],
        explain: `${fmt(tick)}${ctx.unit}ずつ なら、すべての 数が 線の 上に のって、12目もりの 中に おさまるよ。`, meta: { k: 'scaleTick', dec: dec ? 1 : 0, base, rows: 12 },
      });
    }
    throw new Error('kaku-scale を つくれない');
  }
  // まちがった 目もりを 見つける
  for (let t = 0; t < 500; t++) {
    const ctx = pick(CTXS);
    const sc = pick(ctx.scales);
    const n = rnd(6, 7);
    const labs: number[] = Array.from({ length: n }, (_, j) => fix(sc.base + j * sc.tick * sc.labelEvery));
    const j = rnd(1, n - 2);
    const step = fix(sc.tick * sc.labelEvery);
    const wrongV = fix(labs[j]! + pick([-1, 1]) * step * pick([0.5, 1.5, 2]));
    if (wrongV === labs[j] || labs.includes(wrongV)) continue;
    const shown = labs.map((v, k) => (k === j ? wrongV : v));
    if (shown.some((v) => v < 0)) continue;
    const others = shuffle(shown.map((_, k) => k).filter((k) => k !== j)).slice(0, 3);
    return choiceQ({
      level, text: '折れ線グラフの たての 目もりを 下から かきました。まちがって かかれて いる 数は どれですか。', fig: { t: 'axis', labels: shown.map(fmt), name: ctx.yName, unit: ctx.unit },
      correct: `${fmt(wrongV)}${ctx.unit}`,
      wrongs: others.map((k) => ({ v: `${fmt(shown[k]!)}${ctx.unit}`, d: D(MISS.scaleUneven, `その 目もりは ほかの 目もりと 同じ 間かくで ならんで いるよ。ちがう ところを さがそう。`) })),
      hints: ['目もりの 数字を 下から じゅんに 見よう。', 'となりあう 数字の ちがいを 見くらべよう。', 'ちがいが ほかと ちがう ところに ある 数字が まちがい。'],
      explain: `目もりは 同じ 間かく（${fmt(step)}ずつ）に ならべるよ。${fmt(wrongV)}は ${fmt(labs[j]!)}の はずだね。`, meta: { k: 'scaleBad' },
    });
  }
  throw new Error('kaku-scale を つくれない');
}

/* ===================== グラフの くふう ===================== */

const WAVE_STATEMENTS = [
  {
    q: '折れ線グラフの たてのじくに ある 波線（〰）は、何を あらわして いますか。',
    ok: '0から その 上の 目もりまでを 省いて いる しるし',
    ng: ['データが とちゅうで なくなった しるし', '数が 0に もどった しるし', 'グラフが まちがって いる しるし'],
  },
  {
    q: 'グラフに 波線を つかうのは、どんな ときですか。',
    ok: '変わり方を 大きく 見やすく したい とき',
    ng: ['0より 小さい 数を あらわしたい とき', 'データの 数を へらしたい とき', 'グラフを 小さく かきたい とき'],
  },
  {
    q: '波線が ある グラフの いちばん 下の 目もりの 数について、正しいのは どれですか。',
    ok: '0とは かぎらない（数字を 見て たしかめる）',
    ng: ['いつも 0', 'いつも 1', 'いつも いちばん 小さい データと 同じ'],
  },
  {
    q: '波線で 0から 20までを 省いた グラフで、点が いちばん 下の 線の すぐ 上に あります。この 点の 数は？',
    ok: '20より 少し 大きい 数',
    ng: ['0に 近い 数', 'ちょうど 0', 'ちょうど 1'],
  },
];

function genKufuuWave(level: string): QProblem {
  const kind = pick(['read', 'base', 'say', 'read']);
  if (kind === 'read') {
    let i = 0;
    const s = makeSeries({
      n: rnd(5, 7),
      ok: (x) => { if (!x.spec.broken) return false; i = rnd(0, x.vals.length - 1); return !leaksNumber(x, x.vals[i]!) && x.vals.filter((v) => v === x.vals[i]).length === 1; },
    });
    const v = s.vals[i]!;
    return numQ({
      level, text: `${s.xt[i]}の ${s.spec.yName}は いくつですか。（波線に 気をつけよう）`, fig: gfig(s, { markX: i }), answer: v, unit: s.spec.unit, decimal: isDec(s),
      wrong: [
        { v: fix(s.ks[i]! * s.spec.tick), d: D(MISS.waveMissed, '波線で 0から ' + fmt(s.spec.base) + 'までを 省いて いるよ。いちばん 下の 線は 0では ないね。') },
        { v: fix(v + s.spec.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。数字の ある 線から 数えなおそう。') },
        { v: fix(v - s.spec.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。数字の ある 線から 数えなおそう。') },
        { v: s.spec.base, d: D(MISS.waveMissed, 'いちばん 下の 線の 数を 答えて いるよ。点の 高さまで 数えよう。') },
      ],
      hints: ['たてのじくの いちばん 下に ある 波線に 気づこう。', 'いちばん 下の 線は 0では なく、数字が 書いて あるよ。', 'その 数字から 1目もりずつ 数えて、点の 高さを 読もう。'],
      explain: `いちばん 下の 線は ${fmt(s.spec.base)}。そこから ${s.ks[i]}目もり 上だから ${fmt(v)}${s.spec.unit}。`, meta: { k: 'value', i },
    });
  }
  if (kind === 'base') {
    const s = makeSeries({ n: rnd(5, 6), ok: (x) => x.spec.broken && !x.spec.xs.includes(fmt(x.spec.base)) && x.spec.rows / x.spec.labelEvery >= 2 });
    const { base, tick, labelEvery } = s.spec;
    const next = fix(base + tick * labelEvery);
    return numQ({
      level, text: '波線で 省いた 0から □までの □に あてはまる 数は いくつですか。（いちばん 下の 目もりの 数字は かくして あります）', fig: gfig(s, { hide: { baseLabel: true } }), answer: base, unit: s.spec.unit, decimal: isDec(s),
      wrong: [
        { v: next, d: D(MISS.waveMeaning, 'それは 1つ 上の 数字だよ。いちばん 下の 線は それより 少ない 数だよ。') },
        { v: 0, d: D(MISS.waveMissed, '波線で 省いて いるので、いちばん 下の 線は 0では ないよ。') },
        { v: fix(tick * labelEvery), d: D(MISS.tickSize, 'それは 数字の ある 線の 間の ちがいだよ。いちばん 下の 数を 求めよう。') },
      ],
      hints: ['数字が 見える 線を さがそう。', 'となりあう 数字の ちがいを 見よう。', 'その ちがいだけ、いちばん 下の 線は 見える 数字より 小さいよ。'],
      explain: `見えている いちばん 下の 数字は ${fmt(next)}で、ちがいは ${fmt(tick * labelEvery)}。だから いちばん 下の 線は ${fmt(base)}。`, meta: { k: 'base' },
    });
  }
  const st = pick(WAVE_STATEMENTS);
  const s = makeSeries({ n: rnd(5, 6), ok: (x) => x.spec.broken });
  return choiceQ({
    level, text: st.q, fig: gfig(s), correct: st.ok,
    wrongs: st.ng.map((v) => ({ v, d: D(MISS.waveMeaning, '波線は、0から ある 数までを 省いた しるしだよ。目もりの 数字を よく 見よう。') })),
    hints: ['グラフの たてのじくの 波線を 見よう。', '波線の 上の いちばん 下の 数字は いくつかな。', '0から その 数までを 省いて いることを 思い出そう。'],
    explain: '波線は「0から ある 数までを 省いて いる」しるし。いちばん 下の 目もりは 0とは かぎらないよ。', meta: { k: 'waveSay' },
  });
}

function genKufuuOmit(level: string): QProblem {
  const s = makeSeries({
    n: rnd(5, 7),
    ok: (x) => {
      if (x.spec.base !== 0) return false;
      const lo = Math.min(...x.ks), hi = Math.max(...x.ks);
      return lo >= x.spec.rows * 0.45 && hi - lo <= x.spec.rows * 0.4;
    },
  });
  const { tick, labelEvery, base, rows } = s.spec;
  const step = fix(tick * labelEvery);
  const mn = Math.min(...s.vals);
  const labs = labelValues(s.spec);
  const b = Math.max(...labs.filter((l) => l < mn));
  const txt = (v: number) => `0から ${fmt(v)}${s.spec.unit}までを 省く`;
  const wr = [fix(b + step), fix(b + 2 * step)].filter((v) => v <= base + rows * tick);
  return choiceQ({
    level, text: '変わり方が 見やすく なるように、波線を つかって、たてのじくの 下の ぶぶんを 省きます。データが ぜんぶ のる ように、いちばん 大きい 数まで 省く ことに します。どこを 省きますか。', fig: gfig(s),
    correct: txt(b),
    wrongs: [
      ...wr.map((v) => ({ v: txt(v), d: D(MISS.omitWrong, 'それだけ 省くと、いちばん 小さい データの 点が 目もりの 外に 出て しまうよ。') })),
      { v: '省かないで 0から はじめる', d: D(MISS.omitWrong, 'この グラフは 0から はじまって いて、変わり方が 小さく 見えるね。波線で 省く ところを えらぼう。') },
    ],
    hints: ['グラフの いちばん 小さい データの 点を さがそう。', 'その 点が 目もりの 中に のる ことが たいせつ。', '点より 下の、数字の ある 線の うち、いちばん 上の ものまで 省こう。'],
    explain: `いちばん 小さい データは ${fmt(mn)}。それより 小さい 線の うち いちばん 大きい ${fmt(b)}まで 省くと、すべての 点が のるよ。`, meta: { k: 'omit', b, mn },
  });
}

/** 目もりの ちがう 2つの グラフ（同じ 高さに かく）。A・B の 見た目は にているが、1目もりの 大きさが ちがう。 */
export function makePair(): { a: Series; b: Series; ua: number; ub: number; ra: number; rb: number } {
  for (let t = 0; t < 3000; t++) {
    const ctx = pick(CTXS.filter((c) => ['grow', 'people', 'bike'].includes(c.id)));
    const sc = ctx.scales.filter((x) => x.rows === 20 && x.base === 0);
    if (sc.length < 2) continue;
    const sa = pick(sc), sb = pick(sc);
    if (sa.tick === sb.tick) continue;
    const n = rnd(4, 6);
    const ka = [rnd(2, 6)], kb = [rnd(2, 6)];
    for (let i = 1; i < n; i++) { ka.push(ka[i - 1]! + rnd(0, 3)); kb.push(kb[i - 1]! + rnd(0, 3)); }
    if (Math.max(...ka) > 19 || Math.max(...kb) > 19) continue;
    const ua = ka[n - 1]! - ka[0]!, ub = kb[n - 1]! - kb[0]!;
    if (ua <= 0 || ub <= 0 || ua === ub) continue;
    const ra = fix(ua * sa.tick), rb = fix(ub * sb.tick);
    if (ra === rb) continue;
    // 見た目（目もりの 数）と ほんとうの 量が 逆に なる 組だけ
    if ((ua > ub) === (ra > rb)) continue;
    const x = ctx.makeX(n);
    const mk = (sc2: typeof sa, ks: number[]): Series => ({
      ctxId: ctx.id,
      spec: { title: '', xName: ctx.xName, yName: ctx.yName, unit: ctx.unit, xs: x.xs, xUnit: ctx.xUnit, tick: sc2.tick, labelEvery: sc2.labelEvery, base: 0, rows: 20, broken: false },
      xt: x.xt, ks, vals: ks.map((k) => fix(k * sc2.tick)),
    });
    const A = mk(sa, ka), B = mk(sb, kb);
    const t1 = pick(ctx.titles);
    A.spec.title = `${t1}（A）`;
    B.spec.title = `${t1}（B）`;
    return { a: A, b: B, ua, ub, ra, rb };
  }
  throw new Error('2つの グラフを つくれない');
}

function genKufuuTwo(level: string): QProblem {
  const kind = pick(['who', 'who', 'diff']);
  let p = makePair();
  // 量の ちがいの 答えが、目もりの 数字や 横じくの 数字と 同じに ならないように する
  for (let t = 0; t < 500 && kind === 'diff'; t++) {
    const d = fix(Math.abs(p.ra - p.rb));
    if (!leaksNumber(p.a, d) && !leaksNumber(p.b, d)) break;
    p = makePair();
  }
  const { a, b } = p;
  const ctx = ctxOf(a);
  const first = a.xt[0]!, last = a.xt[a.xt.length - 1]!;
  const fig: Fig = { t: 'pair', a: gfig(a, { tag: 'A' }), b: gfig(b, { tag: 'B' }) };
  if (kind === 'who') {
    const ans = p.ra > p.rb ? 'A' : 'B';
    const vis = p.ua > p.ub ? 'A' : 'B';
    return choiceQ({
      level, text: `A と Bの グラフで、${first}から ${last}までに ふえた ${ctx.yName}が 多いのは どちらですか。目もりの 大きさに 気をつけよう。`, fig,
      correct: ans,
      wrongs: [
        { v: vis, d: D(MISS.twoScale, 'グラフの 見た目の かたむきだけで くらべて いないかな。1目もりの 大きさが ちがうよ。') },
        { v: '同じ', d: D(MISS.twoScale, '見た目が にていても、1目もりの 大きさが ちがえば、ふえた 量も ちがうよ。') },
      ],
      hints: ['A と Bの たてのじくの 1目もりを、それぞれ 調べよう。', 'それぞれの グラフで ふえた 目もりの 数を 数えよう。', '目もりの 数に 1目もりの 大きさを かけて、ふえた 量を くらべよう。'],
      explain: `Aは ${p.ua}目もり×${fmt(a.spec.tick)}＝${fmt(p.ra)}${a.spec.unit}、Bは ${p.ub}目もり×${fmt(b.spec.tick)}＝${fmt(p.rb)}${a.spec.unit}。ふえた 量が 多いのは ${ans}。`, meta: { k: 'two' },
    });
  }
  const ans = fix(Math.abs(p.ra - p.rb));
  return numQ({
    level, text: `A と Bの グラフで、${first}から ${last}までに ふえた 量の ちがいは 何${a.spec.unit}ですか。`, fig, answer: ans, unit: a.spec.unit,
    wrong: [
      { v: Math.abs(p.ua - p.ub), d: D(MISS.twoScale, '目もりの 数の ちがいを 答えて いるよ。1目もりの 大きさを かけて 量に しよう。') },
      { v: p.ra, d: D(MISS.diffMix, 'A の ふえた 量だけを 答えて いるよ。B との ちがいを 求めよう。') },
      { v: p.rb, d: D(MISS.diffMix, 'B の ふえた 量だけを 答えて いるよ。A との ちがいを 求めよう。') },
      { v: fix(p.ra + p.rb), d: D(MISS.diffAdd, '「ちがい」は ひき算で 求めよう。') },
    ],
    hints: ['A と Bの 1目もりの 大きさを、それぞれ 調べよう。', 'それぞれ ふえた 目もりの 数を 数えて、量に しよう。', '2つの 量の ちがいを、ひき算で 求めよう。'],
    explain: `Aは ${fmt(p.ra)}${a.spec.unit}、Bは ${fmt(p.rb)}${a.spec.unit}。ちがいは ${fmt(ans)}${a.spec.unit}。`, meta: { k: 'twoDiff' },
  });
}

const TWO_STATEMENTS = [
  { ok: '目もりの 大きさを たしかめて、ふえた 量で くらべる', ng: ['線の かたむきが 急な ほうが たくさん ふえて いる', 'グラフが 高い ところに ある ほうが たくさん ふえて いる', '目もりは かんけいなく、どちらも 同じ'] },
];

function genKufuuWord(level: string): QProblem {
  const p = makePair();
  const ctx = ctxOf(p.a);
  const st = pick(TWO_STATEMENTS);
  const kind = pick(['say', 'who']);
  const fig: Fig = { t: 'pair', a: gfig(p.a, { tag: 'A' }), b: gfig(p.b, { tag: 'B' }) };
  if (kind === 'say') {
    return choiceQ({
      level, text: `ゆうたさんは「Aの グラフの ほうが かたむきが 急だから、${ctx.yName}が 大きく ふえた」と 言いました。2つの グラフを くらべる とき、正しい 考え方は どれですか。`, fig,
      correct: st.ok, wrongs: st.ng.map((v) => ({ v, d: D(MISS.twoScale, '1目もりの 大きさが ちがう グラフは、見た目の かたむきだけでは くらべられないよ。') })),
      hints: ['2つの グラフの たてのじくの 1目もりを 見くらべよう。', '1目もりの 大きさが ちがうと、同じ かたむきでも ふえた 量は ちがうね。', 'ふえた 目もりの 数と 1目もりの 大きさから、ふえた 量を 出そう。'],
      explain: '目もりの 大きさが ちがう グラフは、かたむきだけでは くらべられない。ふえた 量を 計算して くらべよう。', meta: { k: 'twoSay' },
    });
  }
  const first = p.a.xt[0]!, last = p.a.xt[p.a.xt.length - 1]!;
  const ans = p.ra > p.rb ? 'A' : 'B';
  return choiceQ({
    level, text: `ゆうたさんは「Aの グラフの ほうが かたむきが 急だから、Aの ほうが ふえた」と 言いました。${first}から ${last}までに、ほんとうに ふえた 量が 多いのは どちらですか。`, fig,
    correct: ans, wrongs: [
      { v: ans === 'A' ? 'B' : 'A', d: D(MISS.twoScale, '見た目の かたむきではなく、目もりの 大きさを かけて 量を くらべよう。') },
      { v: '同じ', d: D(MISS.twoScale, '1目もりの 大きさが ちがうので、同じ 見た目でも 量は ちがうよ。') },
    ],
    hints: ['A と Bの 1目もりの 大きさを 見くらべよう。', 'ふえた 目もりの 数 × 1目もりの 大きさ で 量を 出そう。', '出した 量を くらべよう。'],
    explain: `Aは ${fmt(p.ra)}${p.a.spec.unit}、Bは ${fmt(p.rb)}${p.a.spec.unit}ふえたよ。`, meta: { k: 'two' },
  });
}

/* ===================== えらぶ・組み合わせ ===================== */

export function comboFig(c: ComboData, mark?: number): Fig { return { t: 'combo', c, mark }; }

function genErabuChoose(level: string): QProblem {
  const sc = makeChooseScene();
  const order = shuffle<'bar' | 'line'>(['bar', 'line']);
  const letter = (k: 'bar' | 'line') => (order.indexOf(k) === 0 ? 'あ' : 'い');
  const ans = sc.kind === 'bar' ? `${letter('bar')}（棒グラフ）` : `${letter('line')}（折れ線グラフ）`;
  const other = sc.kind === 'bar' ? `${letter('line')}（折れ線グラフ）` : `${letter('bar')}（棒グラフ）`;
  return choiceQ({
    level, text: `${sc.text}と 思います。どちらの グラフに あらわすと よいですか。`, fig: { t: 'choose', c: sc.data, order },
    correct: ans,
    wrongs: [
      { v: other, d: sc.kind === 'line' ? D(MISS.barForChange, '変わり方を 見たい ときは 折れ線グラフが 合っているよ。線の かたむきで 変わり方が わかるね。') : D(MISS.lineForCompare, '大きさを くらべたい ときは 棒グラフが 合っているよ。棒の 高さで くらべられるね。') },
      { v: 'どちらでも 同じ', d: D(MISS.explainWrong, '調べたい ことに よって、合う グラフが あるよ。') },
    ],
    hints: ['何を 調べたいのか、もう一度 読もう。', '「変わり方」を 見たいのか、「大きさ」を くらべたいのかを 考えよう。', '変わり方なら 折れ線グラフ、大きさ くらべなら 棒グラフ。'],
    explain: sc.kind === 'line' ? '時間が たつ ときの 変わり方は、折れ線グラフが 合っているよ。' : '数の 大きさを くらべるには、棒グラフが 合っているよ。', meta: { k: 'choose', kind: sc.kind },
  });
}

function genErabuAxis(level: string): QProblem {
  const c = makeCombo();
  const kind = pick(['line', 'bar']);
  const ly = c.layers.find((l) => l.kind === kind)!;
  const left = ly.side === 'left';
  return choiceQ({
    level, text: `この グラフで、${kind === 'line' ? '折れ線' : '棒'}の 高さは、左と 右の どちらの 目もりで 読みますか。`, fig: comboFig(c),
    correct: left ? '左の 目もり' : '右の 目もり',
    wrongs: [
      { v: left ? '右の 目もり' : '左の 目もり', d: D(MISS.axisLR, '左右の 目もりを とりちがえて いるよ。たてじくの 上の ことばと、折れ線・棒の 色を 見くらべよう。') },
      { v: 'どちらの 目もりでも 同じ', d: D(MISS.axisLR, '左と 右の 目もりは 1目もりの 大きさが ちがうよ。同じでは ないよ。') },
    ],
    hints: ['グラフの 左と 右の たてじくの 上に 書いてある ことばを 見よう。', `「${ly.name}」は 左右の どちらに 書いてあるかな。`, '折れ線（棒）の 色と、じくの ことばの 色を 見くらべよう。'],
    explain: `「${ly.name}」は ${left ? '左' : '右'}の じくに 書いてある。${kind === 'line' ? '折れ線' : '棒'}は ${ly.name}を あらわすので ${left ? '左' : '右'}の 目もりで 読むよ。`, meta: { k: 'axis', kind },
  });
}

function comboRead(c: ComboData, kind: 'line' | 'bar', i: number): number { return c.layers.find((l) => l.kind === kind)!.vals[i]!; }

function genErabuCombo(level: string): QProblem {
  const kind = pick<'line' | 'bar'>(['line', 'bar']);
  for (let t = 0; t < 500; t++) {
    const c = makeCombo();
    const i = rnd(0, c.xs.length - 1);
    const ly = c.layers.find((l) => l.kind === kind)!;
    const k = ly.ks[i]!;
    if (k % c.labelEvery === 0 || c.xs.includes(fmt(ly.vals[i]!))) continue;
    const other = c.layers.find((l) => l.kind !== kind)!;
    const mis = fix(k * other.tick);
    if (mis === ly.vals[i]) continue;
    const labsOf = (l: typeof ly) => Array.from({ length: c.rows / c.labelEvery + 1 }, (_, j) => fix(j * c.labelEvery * l.tick));
    if (labsOf(ly).includes(ly.vals[i]!)) continue;
    return numQ({
      level, text: `${c.xt[i]}の ${ly.name}は いくつですか。（${ly.name}の 目もりは ${ly.side === 'left' ? '左' : '右'}の じくで 読むよ）`, fig: comboFig(c, i), answer: ly.vals[i]!, unit: ly.unit,
      wrong: [
        { v: mis, d: D(MISS.axisLR, `${other.name}の 目もりで 読んで いるよ。${ly.name}は ${ly.side === 'left' ? '左' : '右'}の じくの 目もりで 読もう。`) },
        { v: fix(ly.vals[i]! + ly.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。数字の ある 線から 数えなおそう。') },
        { v: fix(ly.vals[i]! - ly.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。数字の ある 線から 数えなおそう。') },
        { v: fix(k), d: D(MISS.tickSize, '目もりの 数を 答えて いるよ。1目もりの 大きさを かけよう。') },
      ],
      hints: [`「${ly.name}」の じくは 左右の どちらかな。`, 'その じくの 1目もりの 大きさを 求めよう。', `${c.xt[i]}の ${kind === 'line' ? '点' : '棒の 上'}の 高さを、その じくの 目もりで 読もう。`],
      explain: `${ly.name}は ${ly.side === 'left' ? '左' : '右'}の じく。1目もりは ${fmt(ly.tick)}${ly.unit}。${c.xt[i]}は ${fmt(ly.vals[i]!)}${ly.unit}。`, meta: { k: 'combo', kind, i },
    });
  }
  throw new Error('erabu-combo を つくれない');
}

const EXPLAINS: { fig: 'combo' | 'wave' | 'table' | 'choose'; q: string; ok: string; ng: string[] }[] = [
  { fig: 'choose', q: '棒グラフと 折れ線グラフの 使い分けで、正しい 説明は どれですか。', ok: '棒グラフは 大きさを くらべる とき、折れ線グラフは 変わり方を 見る とき', ng: ['棒グラフは 変わり方を 見る とき、折れ線グラフは 大きさを くらべる とき', 'どちらも まったく 同じ ときに つかう', '折れ線グラフは 人数にしか つかえない'] },
  { fig: 'combo', q: '気温の 折れ線と 降水量の 棒を 組み合わせた グラフの 説明で、正しいのは どれですか。', ok: '左と 右の じくは 1目もりの 大きさが ちがうので、どちらの じくで 読むかを たしかめる', ng: ['左と 右の じくは 同じ 目もりだから、どちらで 読んでも よい', '折れ線も 棒も 左の じくで 読む', '右の じくは 月を あらわして いる'] },
  { fig: 'wave', q: '波線が ある グラフの 説明で、正しいのは どれですか。', ok: '0から ある 数までを 省いて いるので、いちばん 下の 目もりの 数字を たしかめて 読む', ng: ['いちばん 下の 目もりは いつも 0', '波線の ところの 数は 0に なる', '波線が あると グラフは つかえない'] },
  { fig: 'wave', q: '波線で 省いた グラフと、0から かいた グラフについて、正しいのは どれですか。', ok: '波線で 省くと、同じ データでも 変わり方が 大きく 見える', ng: ['波線で 省くと、データの 数が かわる', '波線で 省くと、変わり方が 小さく 見える', '波線は データを けす しるし'] },
  { fig: 'table', q: '二次元の 表の 合計の 説明で、正しいのは どれですか。', ok: 'たての 合計を ぜんぶ たしても、横の 合計を ぜんぶ たしても、ぜんぶの 合計に なる', ng: ['たての 合計と 横の 合計は 同じ 数に なる', 'ぜんぶの 合計は たての 合計と 横の 合計を たした 数', '合計は ひとつの たてだけで 決まる'] },
  { fig: 'table', q: '二次元の 表の よいところは どれですか。', ok: '2つの 見方（たてと 横）を 組み合わせて、どの 組が 多いかが わかる', ng: ['1つの 見方しか 調べられない', '合計は 出せない', '変わり方が すぐ わかる'] },
  { fig: 'choose', q: '折れ線グラフの 見方で、正しい 説明は どれですか。', ok: '線の かたむきが 急な ところほど、変わり方が 大きい', ng: ['線が 高い ところほど、変わり方が 大きい', '線が 右上がりの ときは へって いる', '点の 数が 多い ところが 変わり方が 大きい'] },
];

function genErabuExplain(level: string): QProblem {
  const e = pick(EXPLAINS);
  let fig: Fig;
  if (e.fig === 'combo') fig = comboFig(makeCombo());
  else if (e.fig === 'wave') fig = gfig(makeSeries({ n: rnd(5, 6), ok: (x) => x.spec.broken }));
  else if (e.fig === 'table') { const t = makeTable2({ nr: 3, nc: 3 }); fig = { t: 'table2', d: t }; }
  else { const sc = makeChooseScene(); fig = { t: 'choose', c: sc.data, order: shuffle<'bar' | 'line'>(['bar', 'line']) }; }
  return choiceQ({
    level, text: e.q, fig, correct: e.ok,
    wrongs: e.ng.map((v) => ({ v, d: D(MISS.explainWrong, '図を もう一度 見て、ほんとうに そうなるか 考えよう。') })),
    hints: ['図を よく 見よう。', '4つの 文を 1つずつ、図と くらべて たしかめよう。', 'ことばの 一つ一つが 図と 合って いるかを 見よう。'],
    explain: e.ok + '。', meta: { k: 'explain' },
  });
}

function genErabuWord(level: string): QProblem {
  const kind = pick(['tempRain', 'count', 'rainTemp']);
  for (let t = 0; t < 1000; t++) {
    const c = makeCombo();
    const line = c.layers.find((l) => l.kind === 'line')!;
    const bar = c.layers.find((l) => l.kind === 'bar')!;
    if (kind === 'tempRain') {
      if (!uniqueMax(line.vals)) continue;
      const i = argMax(line.vals);
      if (bar.ks[i]! % c.labelEvery === 0) continue;
      return numQ({
        level, text: `気温が いちばん 高い 月の 降水量は、何${bar.unit}ですか。`, fig: comboFig(c), answer: bar.vals[i]!, unit: bar.unit,
        wrong: [
          { v: fix(bar.ks[i]! * line.tick), d: D(MISS.axisLR, `降水量を、気温の 目もりで 読んで いるよ。${bar.side === 'left' ? '左' : '右'}の じくで 読もう。`) },
          { v: line.vals[i]!, d: D(MISS.axisLR, '気温を 答えて いるよ。聞かれて いるのは 降水量だよ。') },
          { v: fix(bar.vals[i]! + bar.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。') },
          { v: fix(bar.vals[i]! - bar.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。') },
        ],
        hints: ['まず 折れ線の いちばん 高い 点を さがそう。', 'その 月の 棒の 高さを 見よう。', '降水量の じくの 目もりで、棒の 高さを 読もう。'],
        explain: `気温が いちばん 高いのは ${c.xt[i]}。その 月の 降水量は ${fmt(bar.vals[i]!)}${bar.unit}。`, meta: { k: 'tempRain', i },
      });
    }
    if (kind === 'rainTemp') {
      if (!uniqueMax(bar.vals)) continue;
      const i = argMax(bar.vals);
      if (line.ks[i]! % c.labelEvery === 0) continue;
      return numQ({
        level, text: `降水量が いちばん 多い 月の 気温は、何${line.unit}ですか。`, fig: comboFig(c), answer: line.vals[i]!, unit: line.unit,
        wrong: [
          { v: fix(line.ks[i]! * bar.tick), d: D(MISS.axisLR, `気温を、降水量の 目もりで 読んで いるよ。${line.side === 'left' ? '左' : '右'}の じくで 読もう。`) },
          { v: bar.vals[i]!, d: D(MISS.axisLR, '降水量を 答えて いるよ。聞かれて いるのは 気温だよ。') },
          { v: fix(line.vals[i]! + line.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。') },
          { v: fix(line.vals[i]! - line.tick), d: D(MISS.valueOff1, '1目もり ずれて いるよ。') },
        ],
        hints: ['まず いちばん 高い 棒を さがそう。', 'その 月の 折れ線の 点の 高さを 見よう。', '気温の じくの 目もりで、点の 高さを 読もう。'],
        explain: `降水量が いちばん 多いのは ${c.xt[i]}。その 月の 気温は ${fmt(line.vals[i]!)}${line.unit}。`, meta: { k: 'rainTemp', i },
      });
    }
    const thr = bar.tick * pick([3, 4, 5, 6]);
    if (bar.vals.some((v) => v === thr)) continue;
    const cnt = bar.vals.filter((v) => v > thr).length;
    if (cnt < 1 || cnt > bar.vals.length - 1) continue;
    return numQ({
      level, text: `降水量が ${fmt(thr)}${bar.unit}より 多い 月は、何か月 ありますか。`, fig: comboFig(c), answer: cnt, unit: 'か月',
      wrong: [
        { v: bar.vals.length - cnt, d: D(MISS.hiLo, '多い 月と 少ない 月を とりちがえて いないかな。') },
        { v: cnt + 1, d: D(MISS.other, '数えすぎて いないかな。棒の 高さを 目もりで たしかめよう。') },
        { v: cnt - 1, d: D(MISS.other, '数えもらして いないかな。棒の 高さを 目もりで たしかめよう。') },
      ],
      hints: ['降水量は 棒で あらわされて いるよ。', `${fmt(thr)}${bar.unit}の 高さに 線を ひいて みよう。`, 'その 線より 高い 棒を 数えよう。'],
      explain: `${fmt(thr)}${bar.unit}より 高い 棒は ${cnt}本。だから ${cnt}か月。`, meta: { k: 'rainCount', thr },
    });
  }
  throw new Error('erabu-word を つくれない');
}

/* ===================== 二次元の 表 ===================== */

export const t2fig = (d: Table2): Fig => ({ t: 'table2', d });

const cellName = (t: Table2, r: number, c: number): string => `${t.colNames[c]}の ${t.rowNames[r]}`;

function genHyouRead(level: string): QProblem {
  const t = makeTable2({ nr: rnd(2, 4), nc: rnd(2, 4), min: 1, max: 9 });
  const kind = pick(['cell', 'cell', 'row', 'col', 'grand']);
  const r = rnd(0, t.rowNames.length - 1), c = rnd(0, t.colNames.length - 1);
  const noun = t2noun(t);
  if (kind === 'cell') {
    const v = t.cells[r]![c]!;
    const same = t.cells[r]!.filter((_, k) => k !== c);
    const sameC = t.cells.filter((_, k) => k !== r).map((row) => row[c]!);
    return numQ({
      level, text: `「${t.title}」の 表です。${t.colTitle}が ${t.colNames[c]}で、${t.rowTitle}が ${t.rowNames[r]}の ${noun}は、何${t.unit}ですか。`, fig: t2fig(t), answer: v, unit: t.unit,
      wrong: [
        ...same.map((x) => ({ v: x, d: D(MISS.cellMix, `${t.colTitle}の 見方を まちがえて いるよ。${t.colTitle}の 列を たしかめよう。`) })),
        ...sameC.map((x) => ({ v: x, d: D(MISS.cellMix, `${t.rowTitle}の 見方を まちがえて いるよ。${t.rowTitle}の 行を たしかめよう。`) })),
        { v: rowSum(t, r), d: D(MISS.cellMix, '合計を 答えて いるよ。1つの ますの 数を 読もう。') },
      ],
      hints: [`「${t.colTitle}」は 表の どこに 書いてあるかな。`, `「${t.rowTitle}」は 表の どこに 書いてあるかな。`, `${t.colNames[c]}の 列と ${t.rowNames[r]}の 行が まじわる ますを 読もう。`],
      explain: `${t.colNames[c]}の 列と ${t.rowNames[r]}の 行が まじわる ますは ${v}${t.unit}。`, meta: { k: 'cell', r, c },
    });
  }
  if (kind === 'row') {
    const v = rowSum(t, r);
    return numQ({
      level, text: `「${t.title}」の 表です。${t.rowNames[r]}の ${noun}は、${t.colTitle}を ぜんぶ 合わせて 何${t.unit}ですか。`, fig: t2fig(t), answer: v, unit: t.unit, scratch: true,
      wrong: [
        { v: colSum(t, c), d: D(MISS.cellMix, '合計の 見方が たてと 横で ぎゃくに なって いるよ。' + t.rowNames[r] + 'の 行の 右はしの 合計を 読もう。') },
        { v: t.cells[r]![c]!, d: D(MISS.cellMix, '1つの ますだけを 読んで いるよ。合計の らんを 読もう。') },
        { v: grandSum(t), d: D(MISS.cellMix, 'ぜんぶの 合計を 答えて いるよ。' + t.rowNames[r] + 'だけの 合計を 読もう。') },
      ],
      hints: [`${t.rowNames[r]}の 行を 左から 右へ 見よう。`, '右はしに 合計の らんが あるよ。', 'その らんの 数を 読もう。'],
      explain: `${t.rowNames[r]}の 行の 合計の らんを 読んで ${v}${t.unit}。`, meta: { k: 'row', r },
    });
  }
  if (kind === 'col') {
    const v = colSum(t, c);
    return numQ({
      level, text: `「${t.title}」の 表です。${t.colNames[c]}の ${noun}は、${t.rowTitle}を ぜんぶ 合わせて 何${t.unit}ですか。`, fig: t2fig(t), answer: v, unit: t.unit, scratch: true,
      wrong: [
        { v: rowSum(t, r), d: D(MISS.cellMix, '合計の 見方が たてと 横で ぎゃくに なって いるよ。' + t.colNames[c] + 'の 列の 下の 合計を 読もう。') },
        { v: t.cells[r]![c]!, d: D(MISS.cellMix, '1つの ますだけを 読んで いるよ。合計の らんを 読もう。') },
        { v: grandSum(t), d: D(MISS.cellMix, 'ぜんぶの 合計を 答えて いるよ。' + t.colNames[c] + 'だけの 合計を 読もう。') },
      ],
      hints: [`${t.colNames[c]}の 列を 上から 下へ 見よう。`, '下はしに 合計の らんが あるよ。', 'その らんの 数を 読もう。'],
      explain: `${t.colNames[c]}の 列の 合計の らんを 読んで ${v}${t.unit}。`, meta: { k: 'col', c },
    });
  }
  const v = grandSum(t);
  return numQ({
    level, text: `「${t.title}」の 表です。ぜんぶで 何${t.unit}ですか。`, fig: t2fig(t), answer: v, unit: t.unit, scratch: true,
    wrong: [
      { v: rowSum(t, r), d: D(MISS.cellMix, '1つの 行だけの 合計だよ。ぜんぶの 合計は 右下の ますを 読もう。') },
      { v: colSum(t, c), d: D(MISS.cellMix, '1つの 列だけの 合計だよ。ぜんぶの 合計は 右下の ますを 読もう。') },
    ],
    hints: ['表の 右下の すみを 見よう。', 'たての 合計と 横の 合計が 出あう ますだよ。', 'その ますの 数を 読もう。'],
    explain: `右下の ますが ぜんぶの 合計で ${v}${t.unit}。`, meta: { k: 'grand' },
  });
}

function genHyouFind(level: string): QProblem {
  const kind = pick(['max', 'min', 'grand', 'cmp']);
  if (kind === 'max' || kind === 'min') {
    for (let g = 0; g < 500; g++) {
      const t = makeTable2({ nr: rnd(2, 4), nc: rnd(2, 4), min: 1, max: 12 });
      const flat = t.cells.flat();
      const ex = kind === 'max' ? Math.max(...flat) : Math.min(...flat);
      if (flat.filter((x) => x === ex).length !== 1) continue;
      const at = flat.indexOf(ex);
      const r = Math.floor(at / t.colNames.length), c = at % t.colNames.length;
      const all: [number, number][] = [];
      t.cells.forEach((row, i) => row.forEach((_, j) => all.push([i, j])));
      const others = shuffle(all.filter(([i, j]) => !(i === r && j === c)));
      const pickList = others.slice(0, 3);
      const word = kind === 'max' ? '多い' : '少ない';
      return choiceQ({
        level, text: `「${t.title}」の 表で、いちばん ${word} 組は どれですか。`, fig: t2fig(t), correct: cellName(t, r, c),
        wrongs: pickList.map(([i, j]) => ({ v: cellName(t, i, j), d: D(MISS.cellMix, `その ますは ${t.cells[i]![j]}${t.unit}。ほかの ますと 数を くらべて みよう。`) })),
        hints: ['表の 合計ではなく、1つ 1つの ますの 数を 見よう。', `いちばん ${word} 数を さがそう。`, 'その ますの たて・横の ことばを 読もう。'],
        explain: `いちばん ${word}のは ${cellName(t, r, c)}（${ex}${t.unit}）。`, meta: { k: kind, r, c },
      });
    }
    throw new Error('hyou-find を つくれない');
  }
  if (kind === 'grand') {
    const t = makeTable2({ nr: rnd(2, 4), nc: rnd(2, 4), min: 1, max: 9 });
    t.hideGrand = true;
    const v = grandSum(t);
    const r = rnd(0, t.rowNames.length - 1);
    return numQ({
      level, text: `「${t.title}」の 表で、ぜんぶの 合計の ますが 空いて います。たての 合計を 合わせても、横の 合計を 合わせても 同じ 数に なります。ぜんぶの 合計は いくつですか。`, fig: t2fig(t), answer: v, unit: t.unit, scratch: true,
      wrong: [
        { v: rowSum(t, r), d: D(MISS.totalOff, '1つの 行だけの 合計を 答えて いるよ。ぜんぶの 行の 合計を 合わせよう。') },
        { v: v - t.cells[0]![0]!, d: D(MISS.totalOff, '1つ たしわすれて いないかな。') },
        { v: v + 1, d: D(MISS.tallyDouble, 'たしすぎて いないかな。もう一度 たしなおそう。') },
        { v: v - 1, d: D(MISS.tallyMiss, 'たしわすれて いないかな。もう一度 たしなおそう。') },
      ],
      hints: ['横の 合計の らんを ぜんぶ 見よう。', '横の 合計を ぜんぶ たそう。', 'たての 合計を ぜんぶ たしても 同じに なるか たしかめよう。'],
      explain: `横の 合計を たすと ${v}${t.unit}。たての 合計を たしても ${v}${t.unit}で 同じ。`, meta: { k: 'grandFill' },
    });
  }
  for (let g = 0; g < 500; g++) {
    const t = makeTable2({ nr: rnd(2, 4), nc: rnd(2, 4), min: 1, max: 12 });
    const all: [number, number][] = [];
    t.cells.forEach((row, i) => row.forEach((_, j) => all.push([i, j])));
    const [a, b] = shuffle(all);
    if (!a || !b) continue;
    const va = t.cells[a[0]]![a[1]]!, vb = t.cells[b[0]]![b[1]]!;
    if (va === vb) continue;
    const hi = va > vb ? a : b, lo = va > vb ? b : a;
    const d = Math.abs(va - vb);
    return numQ({
      level, text: `「${t.title}」の 表で、${cellName(t, hi[0], hi[1])}は ${cellName(t, lo[0], lo[1])}より 何${t.unit} 多いですか。`, fig: t2fig(t), answer: d, unit: t.unit, scratch: true,
      wrong: [
        { v: va + vb, d: D(MISS.diffAdd, '「何${t.unit} 多い」は ちがいを 求めるので ひき算だよ。'.replace('${t.unit}', t.unit)) },
        { v: va, d: D(MISS.cellMix, '片方の 数を 答えて いるよ。2つの 数の ちがいを 求めよう。') },
        { v: vb, d: D(MISS.cellMix, '片方の 数を 答えて いるよ。2つの 数の ちがいを 求めよう。') },
      ],
      hints: ['2つの ますを それぞれ 表から さがそう。', 'それぞれの 数を 読もう。', '大きい 数から 小さい 数を ひこう。'],
      explain: `${Math.max(va, vb)} − ${Math.min(va, vb)} ＝ ${d}${t.unit}。`, meta: { k: 'cmpCell', ar: hi[0], ac: hi[1], br: lo[0], bc: lo[1] },
    });
  }
  throw new Error('hyou-find を つくれない');
}

function genHyouTotal(level: string): QProblem {
  const kind = pick(['row', 'col', 'inner', 'grand']);
  const t = makeTable2({ nr: rnd(2, 4), nc: rnd(2, 4), min: 1, max: 9 });
  const nr = t.rowNames.length, nc = t.colNames.length;
  const noun = t2noun(t);
  if (kind === 'row' || kind === 'col') {
    const r = rnd(0, nr - 1), c = rnd(0, nc - 1);
    if (kind === 'row') { t.hideRow = Array.from({ length: nr }, (_, i) => i === r); }
    else { t.hideCol = Array.from({ length: nc }, (_, j) => j === c); }
    const v = kind === 'row' ? rowSum(t, r) : colSum(t, c);
    const line = kind === 'row' ? t.cells[r]! : t.cells.map((row) => row[c]!);
    const nm = kind === 'row' ? t.rowNames[r]! : t.colNames[c]!;
    return numQ({
      level, text: `「${t.title}」の 表で、？の ますに あてはまる 数を もとめましょう。（${nm}の ${noun}の 合計です）`, fig: t2fig(t), answer: v, unit: t.unit, scratch: true,
      wrong: [
        { v: v - line[0]!, d: D(MISS.tallyMiss, '1つ たしわすれて いないかな。ぜんぶの ますを たそう。') },
        { v: v + 1, d: D(MISS.tallyDouble, 'たしすぎて いないかな。もう一度 たしなおそう。') },
        { v: v - 1, d: D(MISS.tallyMiss, 'たしわすれて いないかな。もう一度 たしなおそう。') },
        { v: grandSum(t), d: D(MISS.totalOff, 'ほかの 行（列）まで たして いるよ。' + nm + 'だけを たそう。') },
      ],
      hints: [`${nm}の ます（${kind === 'row' ? '横' : 'たて'}の ならび）を ぜんぶ 見つけよう。`, 'その ますの 数を、1つずつ たして いこう。', 'たし忘れが ないか、ますの 数を 数えて たしかめよう。'],
      explain: `${line.join(' ＋ ')} ＝ ${v}。`, meta: { k: kind === 'row' ? 'hideRow' : 'hideCol', r: kind === 'row' ? r : c },
    });
  }
  if (kind === 'grand') {
    t.hideGrand = true;
    const v = grandSum(t);
    return numQ({
      level, text: `「${t.title}」の 表で、ぜんぶの 合計（？）を もとめましょう。`, fig: t2fig(t), answer: v, unit: t.unit, scratch: true,
      wrong: [
        { v: v - 1, d: D(MISS.tallyMiss, 'たしわすれて いないかな。もう一度 たしなおそう。') },
        { v: v + 1, d: D(MISS.tallyDouble, 'たしすぎて いないかな。もう一度 たしなおそう。') },
        { v: t.cells.flat().reduce((a, b) => Math.max(a, b), 0), d: D(MISS.totalOff, '大きい ますだけを 答えて いるよ。ぜんぶ たそう。') },
      ],
      hints: ['横の 合計を ぜんぶ 見よう。', '横の 合計を たそう。', 'たての 合計を たしても 同じに なるか、たしかめよう。'],
      explain: `横の 合計を たして ${v}。`, meta: { k: 'grandFill' },
    });
  }
  const r = rnd(0, nr - 1), c = rnd(0, nc - 1);
  t.hideCell = t.cells.map((row, i) => row.map((_, j) => i === r && j === c));
  const v = t.cells[r]![c]!;
  const rowOthers = t.cells[r]!.filter((_, j) => j !== c);
  const total = rowSum(t, r);
  return numQ({
    level, text: `「${t.title}」の 表で、？の ますに あてはまる 数を もとめましょう。（合計を 使って 考えよう）`, fig: t2fig(t), answer: v, unit: t.unit, scratch: true,
    wrong: [
      { v: total, d: D(MISS.totalOff, '合計の 数を そのまま 答えて いるよ。ほかの ますの 数を ひこう。') },
      { v: total + rowOthers.reduce((a, b) => a + b, 0), d: D(MISS.totalOff, 'たし算に なって いるよ。合計から ほかの ますを ひこう。') },
      { v: v + 1, d: D(MISS.tallyDouble, 'ひきすぎ（たしすぎ）では ないかな。もう一度 計算しよう。') },
      { v: v - 1, d: D(MISS.tallyMiss, 'ひきわすれて いないかな。もう一度 計算しよう。') },
    ],
    hints: [`${t.rowNames[r]}の 行の 合計は いくつかな。`, 'その 行の ほかの ますを ぜんぶ たそう。', '合計から、ほかの ますの 合計を ひこう。'],
    explain: `${t.rowNames[r]}の 合計は ${total}。ほかの ますは ${rowOthers.join(' ＋ ') || '0'}。${total} − ${rowOthers.reduce((a, b) => a + b, 0)} ＝ ${v}。`, meta: { k: 'hideCell', r, c },
  });
}

function genHyouWord(level: string): QProblem {
  const kind = pick(['diff', 'who', 'inner']);
  for (let g = 0; g < 500; g++) {
    const t = makeTable2({ nr: rnd(3, 5), nc: rnd(2, 4), min: 1, max: 12 });
    const noun = t2noun(t);
    if (kind === 'diff') {
      const a = rnd(0, t.rowNames.length - 1), b = rnd(0, t.rowNames.length - 1);
      if (a === b || rowSum(t, a) === rowSum(t, b)) continue;
      const hi = rowSum(t, a) > rowSum(t, b) ? a : b, lo = hi === a ? b : a;
      t.noTotals = true;
      const d = rowSum(t, hi) - rowSum(t, lo);
      return numQ({
        level, text: `「${t.title}」の 表です。${t.rowNames[hi]}の ${noun}は、${t.rowNames[lo]}より ぜんぶで 何${t.unit} 多いですか。（それぞれの 合計を 求めて くらべよう）`, fig: t2fig(t), answer: d, unit: t.unit, scratch: true,
        wrong: [
          { v: rowSum(t, hi), d: D(MISS.cellMix, '片方の 合計だけを 答えて いるよ。ちがいを 求めよう。') },
          { v: rowSum(t, hi) + rowSum(t, lo), d: D(MISS.diffAdd, '「多い」は ちがいを 求めるので ひき算だよ。') },
          { v: d + 1, d: D(MISS.tallyDouble, '合計の たしまちがいが ないかな。') },
          { v: d - 1, d: D(MISS.tallyMiss, '合計の たしまちがいが ないかな。') },
        ],
        hints: [`${t.rowNames[hi]}の ます（横の ならび）を ぜんぶ たそう。`, `${t.rowNames[lo]}の ますも ぜんぶ たそう。`, '2つの 合計の ちがいを 求めよう。'],
        explain: `${t.rowNames[hi]}は ${rowSum(t, hi)}、${t.rowNames[lo]}は ${rowSum(t, lo)}。ちがいは ${d}${t.unit}。`, meta: { k: 'rowDiff', a: hi, b: lo },
      });
    }
    if (kind === 'who') {
      const sums = t.rowNames.map((_, r) => rowSum(t, r));
      if (!uniqueMax(sums)) continue;
      t.noTotals = true;
      const at = argMax(sums);
      const others = shuffle(t.rowNames.map((_, i) => i).filter((i) => i !== at)).slice(0, 3);
      return choiceQ({
        level, text: `「${t.title}」の 表です。${noun}が いちばん 多い ${t.rowTitle}は どれですか。（それぞれの 合計を 求めて くらべよう）`, fig: t2fig(t), correct: t.rowNames[at]!,
        wrongs: others.map((i) => ({ v: t.rowNames[i]!, d: D(MISS.cellMix, '1つの ますだけで 決めて いないかな。ぜんぶの ますを たした 合計で くらべよう。') })),
        hints: ['1つの ますではなく、行ごとの 合計を くらべるよ。', 'それぞれの 行の ますを ぜんぶ たそう。', '合計が いちばん 大きい 行を えらぼう。'],
        explain: `合計は ${t.rowNames.map((n, i) => `${n} ${sums[i]}`).join('、')}。いちばん 多いのは ${t.rowNames[at]}。`, meta: { k: 'rowMax' },
      });
    }
    const r = rnd(0, t.rowNames.length - 1), c = rnd(0, t.colNames.length - 1);
    t.hideCell = t.cells.map((row, i) => row.map((_, j) => i === r && j === c));
    const v = t.cells[r]![c]!;
    return numQ({
      level, text: `「${t.title}」の 表です。${cellName(t, r, c)}（？）は 何${t.unit}ですか。（${t.colNames[c]}の 合計を 使って 考えよう）`, fig: t2fig(t), answer: v, unit: t.unit, scratch: true,
      wrong: [
        { v: colSum(t, c), d: D(MISS.totalOff, '合計を そのまま 答えて いるよ。ほかの ますを ひこう。') },
        { v: v + 1, d: D(MISS.tallyDouble, 'ひき算の まちがいが ないかな。') },
        { v: v - 1, d: D(MISS.tallyMiss, 'ひき算の まちがいが ないかな。') },
      ],
      hints: [`${t.colNames[c]}の 列の 合計は いくつかな。`, 'その 列の ほかの ますを ぜんぶ たそう。', '合計から ひこう。'],
      explain: `${t.colNames[c]}の 合計は ${colSum(t, c)}。ほかの ますの 合計を ひいて ${v}。`, meta: { k: 'hideCell', r, c },
    });
  }
  throw new Error('hyou-word を つくれない');
}

/* ===================== 入口 ===================== */

export function generateQ(level: string): QProblem {
  switch (level) {
    case 'yomi-axis': return genYomiAxis(level);
    case 'yomi-tick': return genYomiTick(level);
    case 'yomi-value': return genYomiValue(level);
    case 'yomi-maxmin': return genYomiMaxMin(level);
    case 'yomi-diff': return genYomiDiff(level);
    case 'yomi-word': return genYomiWord(level);
    case 'henka-trend': return genHenkaTrend(level);
    case 'henka-slope': return genHenkaSlope(level);
    case 'henka-amount': return genHenkaAmount(level);
    case 'henka-word': return genHenkaWord(level);
    case 'kaku-scale': return genKakuScale(level);
    case 'kufuu-wave': return genKufuuWave(level);
    case 'kufuu-omit': return genKufuuOmit(level);
    case 'kufuu-two': return genKufuuTwo(level);
    case 'kufuu-word': return genKufuuWord(level);
    case 'erabu-choose': return genErabuChoose(level);
    case 'erabu-axis': return genErabuAxis(level);
    case 'erabu-combo': return genErabuCombo(level);
    case 'erabu-explain': return genErabuExplain(level);
    case 'erabu-word': return genErabuWord(level);
    case 'hyou-read': return genHyouRead(level);
    case 'hyou-find': return genHyouFind(level);
    case 'hyou-total': return genHyouTotal(level);
    case 'hyou-word': return genHyouWord(level);
    default: throw new Error(`問題を つくれない レベル: ${level}`);
  }
}

export { comboRead };
