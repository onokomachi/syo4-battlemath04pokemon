// このファイルは単元アプリ syo4-oresenngurafutohyou の src/lib/problemsSpecial.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 「選ぶ・数を入れる」では 答えられない 3つの 操作の 問題。
 *
 * - SegProblem   : 折れ線グラフの 線（区間）を タップして 答える（henka-tap）
 * - PlotProblem  : 方眼に 点を うって 線で むすぶ・目もりを えらぶ・題を つける（kaku-dots / line / full / use）
 * - TallyProblem : カードを 1まいずつ 表の ますに 数えて（正の字）、合計を 出す（hyou-tally）
 *
 * どれも 数を 打ちこむ だけの 問題に おきかえない（「かく」「数える」操作そのものを 学ぶ 単元だから）。
 * 純粋（画面を 読まない）。答えは データから 計算しなおせる（scripts/verify-problems.ts が 確かめる）。
 */
import { MISS } from './missTypes';
import { fix, fmt, numEq, pick, rnd, shuffle } from './rand';
import {
  CTXS, CTX_BY_ID, argMax, argMin, colSum, diffs, genKs, grandSum, makeSeries, makeTable2, rowSum, seriesFromKs, t2noun, uniqueMax,
  type Series, type Table2,
} from './graphData';
import type { Diag } from './problems';

const D = (type: string, msg: string): Diag => ({ type, msg });

/* ===================== 線を タップ（henka-tap） ===================== */

export type SegMode = 'big' | 'small' | 'up' | 'down';

export interface SegProblem {
  level: 'henka-tap';
  s: Series;
  mode: SegMode;
  text: string;
  /** 正解の 区間（i 番目の 点と i+1 番目の 点の 間） */
  answer: number;
  /** 高さに つられると えらびたくなる わなの 区間（無ければ null） */
  trap: number | null;
  hints: [string, string, string];
  explain: string;
  /** タップした 区間を 診断する（正解なら null） */
  diagnose: (i: number) => Diag | null;
}

/** 区間ごとの 「そのモードでの 大きさ」。いちばん 大きい 区間が 答え */
export function segScore(s: Series, mode: SegMode): number[] {
  const d = diffs(s);
  switch (mode) {
    case 'big': return d.map(Math.abs);
    case 'small': return d.map((x) => -Math.abs(x));
    case 'up': return d;
    case 'down': return d.map((x) => -x);
  }
}

export const SEG_TEXT: Record<SegMode, (yName: string) => string> = {
  big: (y) => `${y}の 変わり方が いちばん 大きいのは どこですか。線を タップして 答えましょう。`,
  small: (y) => `${y}の 変わり方が いちばん 小さいのは どこですか。線を タップして 答えましょう。`,
  up: (y) => `${y}が いちばん 大きく 上がった（ふえた）のは どこですか。線を タップして 答えましょう。`,
  down: (y) => `${y}が いちばん 大きく 下がった（へった）のは どこですか。線を タップして 答えましょう。`,
};

export function generateSeg(): SegProblem {
  for (let g = 0; g < 3000; g++) {
    const mode = pick<SegMode>(['big', 'big', 'small', 'up', 'down']);
    const s = makeSeries({ n: rnd(5, 7), flatP: mode === 'small' ? 0.25 : 0.08 });
    const sc = segScore(s, mode);
    if (!uniqueMax(sc)) continue;
    const answer = argMax(sc);
    const d = diffs(s);
    if (mode === 'up' && d[answer]! <= 0) continue;
    if (mode === 'down' && d[answer]! >= 0) continue;
    if (mode === 'big' && d[answer] === 0) continue;
    // わな: いちばん 高い 点の ある 区間（答えと ちがう）
    const top = Math.max(...s.vals);
    const trapCands = d.map((_, i) => i).filter((i) => i !== answer && (s.vals[i] === top || s.vals[i + 1] === top));
    // 「変わり方 いちばん 小さい」は 変わらない 区間が 答えに なるので わなは 高い 点の 区間
    const trap = trapCands.length > 0 ? trapCands[0]! : null;
    // 区間の 数が 少なすぎる / どれも 同じに 見える ものは さける
    if (new Set(d.map((x) => Math.abs(x))).size < 3) continue;
    const ctx = CTX_BY_ID[s.ctxId]!;
    const y = s.spec.yName;
    const word = mode === 'big' ? '大きく 変わって' : mode === 'small' ? '小さく 変わって' : mode === 'up' ? `大きく ${ctx.up}` : `大きく ${ctx.down}`;
    const exp = mode === 'small'
      ? `線が いちばん 平らな ところ（変わり方が いちばん 小さい）は ${s.xt[answer]}から ${s.xt[answer + 1]}。`
      : `線の かたむきが いちばん 急な ところ（${word}いる）は ${s.xt[answer]}から ${s.xt[answer + 1]}。`;
    return {
      level: 'henka-tap', s, mode, text: SEG_TEXT[mode](y), answer, trap,
      hints: [
        mode === 'small' ? '線の かたむきが ゆるやかな ところを さがそう。' : '線の かたむきに 注目しよう。',
        mode === 'small' ? '横に ほとんど まっすぐな ところが 変わり方が 小さいよ。' : mode === 'big' ? '上がる 場合も 下がる 場合も、急な ところが 変わり方が 大きいよ。' : mode === 'up' ? '右上がりの 線の うち、いちばん 急な ところを さがそう。' : '右下がりの 線の うち、いちばん 急な ところを さがそう。',
        '高い ところに あるかどうかではなく、となりの 点との 高さの ちがいが 大きい ところを えらぼう。',
      ],
      explain: `${exp}（変わった 量は ${fmt(Math.abs(d[answer]!))}${s.spec.unit}）`,
      diagnose: (i) => {
        if (i === answer) return null;
        if (trap !== null && i === trap) return D(MISS.valueBased, '高い ところに ある 線を えらんで いないかな。変わり方は 高さではなく、かたむきで 決まるよ。');
        if ((mode === 'up' && d[i]! <= 0) || (mode === 'down' && d[i]! >= 0)) return D(MISS.trendReverse, mode === 'up' ? 'その 間は 上がって いないよ。右上がりの 線を さがそう。' : 'その 間は 下がって いないよ。右下がりの 線を さがそう。');
        return D(MISS.slopeRead, mode === 'small' ? 'その 線より もっと 平らな ところが あるよ。かたむきを くらべよう。' : 'その 線より もっと 急な ところが あるよ。かたむきを くらべよう。');
      },
    };
  }
  throw new Error('henka-tap を つくれない');
}

/* ===================== 方眼に かく（kaku-dots / line / full / use） ===================== */

export type PlotStage = 'scale' | 'dots' | 'line' | 'title' | 'ask';
export type PlotLevel = 'kaku-dots' | 'kaku-line' | 'kaku-full' | 'kaku-use';

export interface ScaleOpt {
  text: string;
  /** 数の 目もりで あらわせる ものは 数を もつ（ふぞろいは null） */
  tick: number | null;
  base: number | null;
  rows: number | null;
  ok: boolean;
  diag?: Diag;
}

export interface PlotAsk {
  text: string;
  choices: string[];
  answerIndex: number;
  diags: (Diag | null)[];
}

export interface PlotProblem {
  level: PlotLevel;
  /** かく 折れ線グラフ（題は 正解の もの。ks は 目もりの 数） */
  s: Series;
  text: string;
  stages: PlotStage[];
  scaleOpts: ScaleOpt[];
  titleOpts: { text: string; ok: boolean }[];
  unitOpts: { text: string; ok: boolean }[];
  ask?: PlotAsk;
  hints: [string, string, string];
  explain: string;
}

/** 目もり（tick・base・rows）で、ぜんぶの 数が 方眼の 交点に のるか */
export function scaleFits(vals: readonly number[], tick: number, base: number, rows: number): boolean {
  return vals.every((v) => {
    const k = (v - base) / tick;
    return Math.abs(k - Math.round(k)) < 1e-6 && Math.round(k) >= 0 && Math.round(k) <= rows;
  });
}

const scaleText = (tick: number, base: number, rows: number, unit: string): string =>
  `1目もり ＝ ${fmt(tick)}${unit}　いちばん 下 ＝ ${fmt(base)}${unit}　たて ${rows}目もり`;

function makeScaleOpts(ctxUnit: string, tick: number, base: number, rows: number, ks: number[], vals: number[]): ScaleOpt[] | null {
  const correct: ScaleOpt = { text: scaleText(tick, base, rows, ctxUnit), tick, base, rows, ok: true };
  const kmin = Math.min(...ks), kmax = Math.max(...ks);
  const pool: ScaleOpt[] = [];
  // 1目もりが 大きすぎる（線の 上に のらない 数が ある）
  for (const f of [2, 5, 3]) {
    if (ks.some((k) => k % f !== 0)) {
      const t2 = fix(tick * f);
      pool.push({ text: scaleText(t2, base, rows, ctxUnit), tick: t2, base, rows, ok: false, diag: D(MISS.scaleBig, '1目もりが 大きすぎて、線の 上に のらない 数が あるよ。すべての 数が のる 目もりに しよう。') });
      break;
    }
  }
  // 目もりの 数が たりなくて いちばん 大きい 数が はみ出す
  if (kmax - 1 >= 5 && kmax - 1 !== rows) {
    const r2 = kmax - 1;
    pool.push({ text: scaleText(tick, base, r2, ctxUnit), tick, base: base, rows: r2, ok: false, diag: D(MISS.scaleSmall, '目もりが たりなくて、いちばん 大きい 数が かけないよ。いちばん 上まで とどく 目もりに しよう。') });
  }
  // いちばん 下が 高すぎる（小さい 数が かけない）
  {
    const b2 = fix(base + tick * (kmin + 1));
    pool.push({ text: scaleText(tick, b2, rows, ctxUnit), tick, base: b2, rows, ok: false, diag: D(MISS.baseHigh, 'いちばん 下の 数が 高すぎて、いちばん 小さい 数が かけないよ。いちばん 小さい 数より 低い 数から はじめよう。') });
  }
  // 0から はじめる（目もりが たりない）
  if (base > 0) {
    pool.push({ text: scaleText(tick, 0, rows, ctxUnit), tick, base: 0, rows, ok: false, diag: D(MISS.scaleSmall, '0から はじめると、目もりが たりなくて かけないよ。いらない ところは 波線で 省こう。') });
  }
  // 目もりが ふぞろい
  {
    const labs = [0, 1, 2, 4, 5].map((j) => fmt(base + j * tick));
    pool.push({ text: `目もりの 数字（下から）：${labs.join(' ・ ')} ・ …`, tick: null, base: null, rows: null, ok: false, diag: D(MISS.scaleUneven, '目もりは 同じ 間かくで ならべるよ。数字の ならびを 見て、ちがう ところを さがそう。') });
  }
  // 全部「ほんとうに だめ」か 確かめる
  const bad = pool.filter((o) => o.tick === null || !scaleFits(vals, o.tick, o.base!, o.rows!));
  if (bad.length < 2) return null;
  const chosen = shuffle(bad).slice(0, 3);
  return shuffle([correct, ...chosen]);
}

/** その 区間の ことば（ask 用） */
const spanOf = (s: Series, i: number): string => `${s.xt[i]}から ${s.xt[i + 1]}`;

export function generatePlot(level: PlotLevel): PlotProblem {
  const stages: PlotStage[] = level === 'kaku-dots' ? ['dots']
    : level === 'kaku-line' ? ['dots', 'line']
      : level === 'kaku-full' ? ['scale', 'dots', 'line', 'title']
        : ['scale', 'dots', 'line', 'ask'];
  for (let g = 0; g < 3000; g++) {
    const ctx = pick(CTXS);
    const tick = pick(ctx.plot.ticks);
    const base = pick(ctx.plot.bases);
    const rows = rnd(7, 12);
    const n = rnd(5, 6);
    const shape = pick(ctx.shapes);
    const ks = genKs(n, rows, shape, level === 'kaku-use' ? 0.05 : 0.1);
    if (!ks) continue;
    const labelEvery = rows >= 10 ? pick([2, 5]) : 2;
    const s = seriesFromKs(ctx, { tick, labelEvery, base, rows }, ks);
    // 同じ 高さが 続く ときだけの ような 単調な データは さける
    if (new Set(ks).size < 4) continue;
    // 数の ならびが 目もりの 数字（labelEvery ごと）に ぜんぶ のると 読みとる 練習に ならない
    const needsOpts = stages.includes('scale');
    const scaleOpts = needsOpts ? makeScaleOpts(ctx.unit, tick, base, rows, ks, s.vals) : [];
    if (!scaleOpts) continue;
    const otherCtx = CTXS.filter((c) => c.yName !== ctx.yName);
    const wrongTitles = shuffle(otherCtx.map((c) => pick(c.titles))).filter((t, i, a) => a.indexOf(t) === i).slice(0, 3);
    const titleOpts = shuffle([{ text: s.spec.title, ok: true }, ...wrongTitles.map((t) => ({ text: t, ok: false }))]);
    const unitPool = ['度', 'cm', '人', 'kg', 'L', '円'].filter((u) => u !== ctx.unit);
    const unitOpts = shuffle([{ text: ctx.unit, ok: true }, ...shuffle(unitPool).slice(0, 3).map((u) => ({ text: u, ok: false }))]);
    let ask: PlotAsk | undefined;
    if (stages.includes('ask')) {
      const d = diffs(s);
      const ab = d.map(Math.abs);
      if (!uniqueMax(ab) || Math.max(...ab) === 0) continue;
      const at = argMax(ab);
      const top = Math.max(...s.vals);
      const others = shuffle(d.map((_, i) => i).filter((i) => i !== at)).slice(0, 3);
      if (others.length < 3) continue;
      const choices = shuffle([at, ...others]);
      ask = {
        text: `かいた グラフで、${s.spec.yName}の 変わり方が いちばん 大きいのは どの 間ですか。`,
        choices: choices.map((i) => spanOf(s, i)),
        answerIndex: choices.indexOf(at),
        diags: choices.map((i) => (i === at ? null
          : (s.vals[i] === top || s.vals[i + 1] === top) ? D(MISS.valueBased, '高い ところの 間を えらんで いないかな。変わり方は かたむきが 急な ところだよ。')
            : D(MISS.slopeRead, 'その 間より もっと 急な ところが あるよ。線の かたむきを くらべよう。'))),
      };
    }
    const xRow = s.xt.join('・');
    const text = level === 'kaku-dots'
      ? `下の 表は「${s.spec.title}」です。表の とおりに 方眼を タップして、点を うちましょう。（${s.spec.xName}ごとに 1つずつ）`
      : level === 'kaku-line'
        ? `下の 表は「${s.spec.title}」です。点を うって、左から じゅんに 線で むすびましょう。`
        : level === 'kaku-full'
          ? `下の 表を 折れ線グラフに かきましょう。目もりを きめて、点を うち、線で むすび、題を つけます。`
          : `下の 表を 折れ線グラフに かいて、変わり方を 読みましょう。目もりを きめて、点を うち、線で むすびます。`;
    void xRow;
    const d = diffs(s);
    return {
      level, s, text, stages, scaleOpts, titleOpts, unitOpts, ask,
      hints: [
        stages.includes('scale') ? 'いちばん 大きい 数と いちばん 小さい 数が のる 目もりを 考えよう。' : '横の じくの ことばと、表の 数を 対応させよう。',
        '1つずつ、横の 位置（時こくなど）を きめてから、たての 目もりを 数えて 点を うとう。',
        '点の 高さは、いちばん 下の 数から 何目もり 上かを 数えて きめよう。',
      ],
      explain: `1目もりは ${fmt(tick)}${s.spec.unit}、いちばん 下は ${fmt(base)}${s.spec.unit}。点は 表の 数に 合わせて うち、左から じゅんに 線で むすぶよ。${ask ? `変わり方が いちばん 大きいのは ${spanOf(s, argMax(d.map(Math.abs)))}。` : ''}`,
    };
  }
  throw new Error(`${level} を つくれない`);
}

/**
 * 点の チェック。cols[i] は i 番目の 横の 位置に うった 点の 目もりの 数（うって いなければ null）。
 * 返す: 各列の 判定（'ok' | 'off1' | 'wrong' | 'none'）
 */
export function checkDots(ks: readonly number[], placed: readonly (number | null)[]): ('ok' | 'off1' | 'wrong' | 'none')[] {
  return ks.map((k, i) => {
    const p = placed[i];
    if (p === null || p === undefined) return 'none';
    if (p === k) return 'ok';
    return Math.abs(p - k) === 1 ? 'off1' : 'wrong';
  });
}

export function dotDiag(judges: readonly string[]): Diag {
  if (judges.includes('off1')) return D(MISS.dotOff, '点の 位置が 1目もり ずれて いるところが あるよ。いちばん 下から 目もりを 数えなおそう。');
  return D(MISS.dotWrong, '点の 高さが ちがう ところが あるよ。表の 数が いちばん 下から 何目もり 上かを 数えよう。');
}

/* ===================== 正の字で 数える（hyou-tally） ===================== */

export interface TallyCard { r: number; c: number }

export interface TallyProblem {
  level: 'hyou-tally';
  table: Table2;
  noun: string;
  /** 1まいずつ 出す カード（まぜてある） */
  cards: TallyCard[];
  /** さいごの 問い（いちばん 多い ます） */
  ask: { text: string; choices: string[]; answerIndex: number; diags: (Diag | null)[] };
  hints: [string, string, string];
  explain: string;
}

export function generateTally(): TallyProblem {
  for (let g = 0; g < 3000; g++) {
    const nr = rnd(2, 3), nc = rnd(2, 3);
    const t = makeTable2({ nr, nc, min: 0, max: 4 });
    const total = grandSum(t);
    if (total < 9 || total > 15) continue;
    if (t.cells.some((row) => row.every((x) => x === 0))) continue;
    if (t.cells[0]!.map((_, c) => colSum(t, c)).some((x) => x === 0)) continue;
    const flat = t.cells.flat();
    if (!uniqueMax(flat)) continue;
    const names: string[] = t.rowNames.flatMap((rn, r) => t.colNames.map((cn, c) => `${cn}の ${rn}`));
    const at = argMax(flat);
    const others = shuffle(flat.map((_, i) => i).filter((i) => i !== at)).slice(0, 3);
    if (others.length < 2) continue;
    const idxs = shuffle([at, ...others]);
    const cards: TallyCard[] = shuffle(t.cells.flatMap((row, r) => row.flatMap((n, c) => Array.from({ length: n }, () => ({ r, c })))));
    const noun = t2noun(t);
    return {
      level: 'hyou-tally', table: t, noun, cards,
      ask: {
        text: `数えおわった 表で、${noun}が いちばん 多い ますは どれですか。`,
        choices: idxs.map((i) => names[i]!),
        answerIndex: idxs.indexOf(at),
        diags: idxs.map((i) => (i === at ? null : D(MISS.cellMix, '数が いちばん 大きい ますを さがそう。「正」の 数を くらべよう。'))),
      },
      hints: [
        `カードの「${t.colTitle}」と「${t.rowTitle}」を 見て、表の たて・横の 見出しを たしかめよう。`,
        `「${t.colTitle}」は 表の 横（上の）見出し、「${t.rowTitle}」は たての 見出しだよ。`,
        '2つが 交わる ますに 1本ずつ 書きたそう。',
      ],
      explain: `カードを 1まいずつ、${t.colTitle}と ${t.rowTitle}が 交わる ますに 数えるよ。たて・横の 合計は どちらも ${total}に なるはず。`,
    };
  }
  throw new Error('hyou-tally を つくれない');
}

/** カードを 数える ますを まちがえたときの 診断 */
export function tallyTapDiag(card: TallyCard, r: number, c: number): Diag | null {
  if (card.r === r && card.c === c) return null;
  if (card.r !== r && card.c !== c) return D(MISS.cardBoth, 'たても 横も ちがう ますだよ。カードの 2つの ことばを もう一度 見よう。');
  if (card.c !== c) return D(MISS.cardCol, '横（上の 見出し）が ちがう ますだよ。カードの ことばと 見出しを 合わせよう。');
  return D(MISS.cardRow, 'たて（左の 見出し）が ちがう ますだよ。カードの ことばと 見出しを 合わせよう。');
}

/** 合計の 入力の 診断（kind: 行の 合計・列の 合計・ぜんぶの 合計） */
export function tallyTotalDiag(t: Table2, kind: 'row' | 'col' | 'grand', idx: number, v: number): Diag | null {
  const truth = kind === 'row' ? rowSum(t, idx) : kind === 'col' ? colSum(t, idx) : grandSum(t);
  if (numEq(v, truth)) return null;
  if (kind === 'grand') return D(MISS.totalMismatch, 'たての 合計を たしても、横の 合計を たしても 同じ 数に なるよ。もう一度 たしかめよう。');
  return D(v > truth ? MISS.tallyDouble : MISS.tallyMiss, v > truth ? '二重に 数えて いないかな。ますの 数を もう一度 たそう。' : '数えもらしが ないかな。ますの 数を もう一度 たそう。');
}

export { argMin };
