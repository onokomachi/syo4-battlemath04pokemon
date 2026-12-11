// このファイルは単元アプリ syo4-oresenngurafutohyou の src/lib/errorHunter.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * エラーハンター（誤り例を 見つける・直す・理由を えらぶ）の 問題。
 * 折れ線グラフと表で 定番の まちがい（誤概念）を、ともだちの 答えとして 見せる:
 *   ① 1目もりの 取りちがえ／② かたむきでなく 高さで 変わり方を 決める／③ 目もりの えらびまちがい／
 *   ④ 点の 位置が 1目もり ずれる／⑤ 波線の 見落とし／⑥ 目もりの ちがう 2つの グラフを かたむきだけで くらべる／
 *   ⑦ 変わり方なのに 棒グラフ（くらべるのに 折れ線）／⑧ 組み合わせグラフの 左右の じくの とりちがえ／
 *   ⑨ 合計を 二重に たす／⑩ カードの 数えまちがい（二重・数えもらし）
 * どれも 図は データから つくり、図と 答えが ずれないようにして ある。
 */
import { fix, fmt, pick, rnd, shuffle } from './rand';
import {
  CTXS, diffs, makeChooseScene, makeCombo, makeSeries, makeTable2, colSum, grandSum, rowSum, uniqueMin, argMin,
  type Series,
} from './graphData';
import { generatePlot } from './problemsSpecial';
import { intervalsPair, makePair, type Fig } from './problems';

export type EHKey = 'tick' | 'slope' | 'scale' | 'dot' | 'wave' | 'twograph' | 'barline' | 'axisLR' | 'sum' | 'tally';
export const EH_KEYS: EHKey[] = ['tick', 'slope', 'scale', 'dot', 'wave', 'twograph', 'barline', 'axisLR', 'sum', 'tally'];

export interface EHExample {
  key: EHKey;
  character: string;
  question: string;
  shownAnswer: string;
  isCorrect: boolean;
  fix:
    | { kind: 'num'; answer: number; prompt: string; decimal?: boolean }
    | { kind: 'choice'; choices: string[]; answerIndex: number; prompt: string };
  reasonOptions: string[];
  correctReasonIndex: number;
  explain: string;
  fixHint: string;
  fig?: Fig;
  scratch: boolean;
}

const CHARS = ['ゆうた', 'みさき', 'そうた', 'ひなた', 'あおい', 'けんと'];

export const REASONS: Record<EHKey, string> = {
  tick: '1目もりが いくつかを たしかめずに、1目もりを 1と 考えて 読んで しまった。',
  slope: '線の かたむきではなく、線が 高い ところに あるかで 変わり方を 決めて しまった。',
  scale: 'ぜんぶの 数が のるかを たしかめずに、目もりを えらんで しまった。',
  dot: '点を うつ とき、いちばん 下から 目もりを 数えまちがえて、1目もり ずれて しまった。',
  wave: '波線で 省いた ところが あるのに、いちばん 下の 線を 0だと 思って 読んで しまった。',
  twograph: '2つの グラフの 1目もりの 大きさを 見ずに、かたむきだけで くらべて しまった。',
  barline: '調べたい こと（変わり方か 大きさくらべか）に 合わない グラフを えらんで しまった。',
  axisLR: '左右の どちらの たてじくの 目もりで 読むかを とりちがえて しまった。',
  sum: 'たての 合計と 横の 合計を 両方 たして、二重に 数えて しまった。',
  tally: 'カードを 二重に 数えたり、数えもらしたり して、まい数と 合わなく なった。',
};

function reasonsFor(key: EHKey): { options: string[]; correct: number } {
  const others = shuffle(EH_KEYS.filter((k) => k !== key)).slice(0, 2).map((k) => REASONS[k]);
  const options = shuffle([REASONS[key], ...others]);
  return { options, correct: options.indexOf(REASONS[key]) };
}

const base = (key: EHKey, p: Omit<EHExample, 'key' | 'character' | 'reasonOptions' | 'correctReasonIndex'>): EHExample => {
  const r = reasonsFor(key);
  return { key, character: pick(CHARS), reasonOptions: r.options, correctReasonIndex: r.correct, ...p };
};

const gfig = (s: Series, o: { markX?: number; seg?: { i: number; tag: string }[] } = {}): Fig => ({ t: 'graph', s, ...o });

function genTick(correct: boolean): EHExample {
  for (let g = 0; g < 2000; g++) {
    const s = makeSeries({ n: 5, ok: (x) => x.spec.tick !== 1 && x.ks.every((k) => k % x.spec.labelEvery !== 0) });
    const i = Math.floor(Math.random() * s.vals.length);
    const v = s.vals[i]!;
    const wrong = fix(s.spec.base + s.ks[i]!);
    if (wrong === v) continue;
    const shown = correct ? v : wrong;
    return base('tick', {
      question: `${s.xt[i]}の ${s.spec.yName}は いくつですか。`, shownAnswer: `${fmt(shown)}${s.spec.unit}`, isCorrect: shown === v,
      fix: { kind: 'num', answer: v, prompt: `正しい ${s.spec.yName}を 書こう`, decimal: !Number.isInteger(v) },
      explain: `1目もりは ${fmt(s.spec.tick)}${s.spec.unit}。いちばん 下の ${fmt(s.spec.base)}から ${s.ks[i]}目もり 上で ${fmt(v)}${s.spec.unit}。`,
      fixHint: '1目もりが いくつかを、数字の ある 2本の 線の ちがいを 目もりの すきまで わって 求めよう。', fig: gfig(s, { markX: i }), scratch: false,
    });
  }
  throw new Error('eh tick');
}

function genSlope(correct: boolean): EHExample {
  for (let g = 0; g < 2000; g++) {
    let pr: { a: number; b: number } | null = null;
    const s = makeSeries({ n: 6, flatP: 0.05, ok: (x) => { pr = intervalsPair(x); return pr !== null; } });
    const { a, b } = pr!;
    const ds = diffs(s);
    const bigger = Math.abs(ds[a]!) > Math.abs(ds[b]!) ? a : b;
    const sw = Math.random() < 0.5;
    const ia = sw ? b : a, ib = sw ? a : b;
    const ans = bigger === ia ? 'ア' : 'イ';
    const shown = correct ? ans : ans === 'ア' ? 'イ' : 'ア';
    return base('slope', {
      question: `${s.spec.yName}の 変わり方が 大きいのは、アと イの どちらの 線ですか。`, shownAnswer: shown, isCorrect: shown === ans,
      fix: { kind: 'choice', choices: ['ア', 'イ'], answerIndex: ans === 'ア' ? 0 : 1, prompt: '正しい ほうを えらぼう' },
      explain: `変わり方は 線の かたむき。${ans}の ほうが 急だよ。（変わった 量 ア ${fmt(Math.abs(ds[ia]!))}、イ ${fmt(Math.abs(ds[ib]!))}）`,
      fixHint: '高い ところに あるかでは なく、左右の 点の 高さの ちがい（かたむき）を くらべよう。',
      fig: gfig(s, { seg: [{ i: ia, tag: 'ア' }, { i: ib, tag: 'イ' }] }), scratch: false,
    });
  }
  throw new Error('eh slope');
}

function genScale(correct: boolean): EHExample {
  const p = generatePlot('kaku-full');
  const ok = p.scaleOpts.find((o) => o.ok)!;
  const bad = pick(p.scaleOpts.filter((o) => !o.ok));
  const shown = correct ? ok : bad;
  const choices = shuffle(p.scaleOpts.map((o) => o.text));
  return base('scale', {
    question: '下の 表を 折れ線グラフに かきます。たての 目もりは どう しますか。',
    shownAnswer: shown.text, isCorrect: shown.ok,
    fix: { kind: 'choice', choices, answerIndex: choices.indexOf(ok.text), prompt: 'ぜんぶの 数が のる 目もりを えらぼう' },
    explain: `いちばん 小さい 数も 大きい 数も のって、ぜんぶの 数が 線の 上に のる 目もりは「${ok.text}」だよ。`,
    fixHint: '表の いちばん 大きい 数と 小さい 数を たしかめて、ぜんぶの 数が 目もりの 線の 上に のるかを 見よう。',
    fig: { t: 'data', xs: p.s.xt, xName: p.s.spec.xName, yName: p.s.spec.yName, ys: p.s.vals.map(fmt), unit: p.s.spec.unit }, scratch: false,
  });
}

function genDot(correct: boolean): EHExample {
  for (let g = 0; g < 2000; g++) {
    const p = generatePlot('kaku-line');
    const s = p.s;
    const j = Math.floor(Math.random() * s.ks.length);
    const d = pick([1, -1]);
    const nk = s.ks[j]! + d;
    if (nk < 0 || nk > s.spec.rows) continue;
    const ks2 = s.ks.map((k, i) => (i === j && !correct ? nk : k));
    const s2: Series = { ...s, ks: ks2, vals: ks2.map((k) => fix(s.spec.base + k * s.spec.tick)) };
    const choices = ['1目もり 上に うつす', '1目もり 下に うつす', '2目もり 上に うつす', '2目もり 下に うつす'];
    const ans = d === 1 ? '1目もり 下に うつす' : '1目もり 上に うつす';
    return base('dot', {
      question: `下の 表の とおりに 折れ線グラフを かきました。${s.xt[j]}の 点は 正しい 高さに うって ありますか。`,
      shownAnswer: '正しい 高さに うって ある', isCorrect: correct,
      fix: { kind: 'choice', choices, answerIndex: choices.indexOf(ans), prompt: 'どう 直せば よいかな' },
      explain: `${s.xt[j]}は ${fmt(s.vals[j]!)}${s.spec.unit}。いちばん 下から ${s.ks[j]}目もりの ところに うつよ。`,
      fixHint: `表の ${s.xt[j]}の 数を 見て、いちばん 下の ${fmt(s.spec.base)}から 目もりを 数えて、点の 高さを たしかめよう。`,
      fig: { t: 'stack', figs: [{ t: 'data', xs: s.xt, xName: s.spec.xName, yName: s.spec.yName, ys: s.vals.map(fmt), unit: s.spec.unit }, gfig(s2)] }, scratch: false,
    });
  }
  throw new Error('eh dot');
}

function genWave(correct: boolean): EHExample {
  const s = makeSeries({ n: 6, ok: (x) => x.spec.broken && uniqueMin(x.vals) && Math.min(...x.ks) >= 2 && x.spec.base > 0 });
  const i = argMin(s.vals);
  const v = s.vals[i]!;
  const wrong = fix(s.ks[i]! * s.spec.tick);
  const shown = correct ? v : wrong;
  return base('wave', {
    question: `いちばん ${CTXS.find((c) => c.id === s.ctxId)!.lo}ときの ${s.spec.yName}は いくつですか。`, shownAnswer: `${fmt(shown)}${s.spec.unit}`, isCorrect: shown === v,
    fix: { kind: 'num', answer: v, prompt: `正しい ${s.spec.yName}を 書こう`, decimal: !Number.isInteger(v) },
    explain: `波線で 0から ${fmt(s.spec.base)}までを 省いて いるので、いちばん 下の 線は ${fmt(s.spec.base)}。そこから ${s.ks[i]}目もり 上だから ${fmt(v)}${s.spec.unit}。`,
    fixHint: 'たてのじくの いちばん 下に ある 数字を たしかめよう。波線が ある ときは 0とは かぎらないよ。',
    fig: gfig(s, { markX: i }), scratch: false,
  });
}

function genTwo(correct: boolean): EHExample {
  const p = makePair();
  const ans = p.ra > p.rb ? 'A' : 'B';
  const vis = p.ua > p.ub ? 'A' : 'B';
  const shown = correct ? ans : vis;
  const first = p.a.xt[0]!, last = p.a.xt[p.a.xt.length - 1]!;
  const choices = ['A', 'B', '同じ'];
  return base('twograph', {
    question: `A と Bの グラフで、${first}から ${last}までに ふえた ${p.a.spec.yName}が 多いのは どちらですか。`, shownAnswer: shown, isCorrect: shown === ans,
    fix: { kind: 'choice', choices, answerIndex: choices.indexOf(ans), prompt: '正しい ほうを えらぼう' },
    explain: `Aは ${p.ua}目もり×${fmt(p.a.spec.tick)}＝${fmt(p.ra)}${p.a.spec.unit}、Bは ${p.ub}目もり×${fmt(p.b.spec.tick)}＝${fmt(p.rb)}${p.a.spec.unit}。ふえた 量が 多いのは ${ans}。`,
    fixHint: 'A と Bの 1目もりの 大きさが ちがうよ。ふえた 目もりの 数に 1目もりの 大きさを かけて 量を 出して くらべよう。',
    fig: { t: 'pair', a: { t: 'graph', s: p.a, tag: 'A' }, b: { t: 'graph', s: p.b, tag: 'B' } }, scratch: true,
  });
}

function genBarLine(correct: boolean): EHExample {
  const sc = makeChooseScene();
  const ans = sc.kind === 'bar' ? '棒グラフ' : '折れ線グラフ';
  const shown = correct ? ans : sc.kind === 'bar' ? '折れ線グラフ' : '棒グラフ';
  const choices = ['棒グラフ', '折れ線グラフ'];
  return base('barline', {
    question: `${sc.text}と 思います。どの グラフに あらわすと よいですか。`, shownAnswer: shown, isCorrect: shown === ans,
    fix: { kind: 'choice', choices, answerIndex: choices.indexOf(ans), prompt: '合う グラフを えらぼう' },
    explain: sc.kind === 'line' ? '時間が たつ ときの 変わり方は 折れ線グラフ。' : '数の 大きさを くらべるには 棒グラフ。',
    fixHint: '「変わり方」を 見たい → 折れ線グラフ、「大きさ」を くらべたい → 棒グラフ。', scratch: false,
  });
}

function genAxisLR(correct: boolean): EHExample {
  for (let g = 0; g < 2000; g++) {
    const c = makeCombo();
    const kind = pick<'line' | 'bar'>(['line', 'bar']);
    const ly = c.layers.find((l) => l.kind === kind)!;
    const other = c.layers.find((l) => l.kind !== kind)!;
    const i = Math.floor(Math.random() * c.xs.length);
    const k = ly.ks[i]!;
    if (k % c.labelEvery === 0) continue;
    const wrong = fix(k * other.tick);
    if (wrong === ly.vals[i]) continue;
    const shown = correct ? ly.vals[i]! : wrong;
    return base('axisLR', {
      question: `${c.xt[i]}の ${ly.name}は いくつですか。`, shownAnswer: `${fmt(shown)}${ly.unit}`, isCorrect: shown === ly.vals[i],
      fix: { kind: 'num', answer: ly.vals[i]!, prompt: `正しい ${ly.name}を 書こう` },
      explain: `${ly.name}は ${ly.side === 'left' ? '左' : '右'}の じく。1目もりは ${fmt(ly.tick)}${ly.unit}。${k}目もり 分で ${fmt(ly.vals[i]!)}${ly.unit}。`,
      fixHint: `「${ly.name}」は 左右の どちらの じくかを、じくの 上の ことばと 色で たしかめよう。`,
      fig: { t: 'combo', c, mark: i }, scratch: false,
    });
  }
  throw new Error('eh axisLR');
}

function genSum(correct: boolean): EHExample {
  const t = makeTable2({ nr: rnd(2, 3), nc: rnd(2, 3), min: 1, max: 9 });
  const total = grandSum(t);
  const rs = t.rowNames.reduce((a, _, r) => a + rowSum(t, r), 0);
  const cs = t.colNames.reduce((a, _, c) => a + colSum(t, c), 0);
  const wrong = rs + cs;
  const shown = correct ? total : wrong;
  const t2 = { ...t, hideGrand: true };
  return base('sum', {
    question: `「${t.title}」の 表です。ぜんぶの 合計（？）は いくつですか。`, shownAnswer: `${shown}${t.unit}`, isCorrect: shown === total,
    fix: { kind: 'num', answer: total, prompt: '正しい 合計を 書こう' },
    explain: `たての 合計を ぜんぶ たしても、横の 合計を ぜんぶ たしても ${total}。両方を たしては いけないよ。`,
    fixHint: '横の 合計だけを ぜんぶ たそう。（たての 合計を たしても 同じに なるか たしかめよう）', fig: { t: 'table2', d: t2 }, scratch: true,
  });
}

function genTally(correct: boolean): EHExample {
  for (let g = 0; g < 500; g++) {
    const t = makeTable2({ nr: 2, nc: 3, min: 1, max: 4 });
    const n = grandSum(t);
    const j = rnd(0, t.rowNames.length - 1), k = rnd(0, t.colNames.length - 1);
    const d = pick([1, -1]);
    if (t.cells[j]![k]! + d < 0) continue;
    const cells = t.cells.map((row, r) => row.map((v, c) => (!correct && r === j && c === k ? v + d : v)));
    const shownT = { ...t, cells };
    const shown = grandSum(shownT);
    const choices = shuffle(['どれか 1つの ますの 数を 1つ へらす', 'どれか 1つの ますの 数を 1つ ふやす', '合計の 数だけを 書きかえる', 'そのままで よい']);
    const ans = correct ? 'そのままで よい' : d === 1 ? 'どれか 1つの ますの 数を 1つ へらす' : 'どれか 1つの ますの 数を 1つ ふやす';
    return base('tally', {
      question: `カードが ぜんぶで ${n}まい あります。1まいずつ 数えて 下の 表に まとめました。ぜんぶの 合計は ${shown}まいです。`,
      shownAnswer: `${shown}まい（表の 合計）`, isCorrect: shown === n,
      fix: { kind: 'choice', choices, answerIndex: choices.indexOf(ans), prompt: '表を どう 直せば よいかな' },
      explain: `カードは ${n}まいなので、表の ぜんぶの 合計も ${n}に なるはず。${shown === n ? '合っているよ。' : `${shown}は ${d === 1 ? '二重に 数えた' : '数えもらした'}しるしだよ。`}`,
      fixHint: '表の ぜんぶの 合計は、カードの まい数と 同じに なるはず。ちがう ときは どこかで 二重に 数えたか、数えもらしたよ。',
      fig: { t: 'table2', d: shownT }, scratch: false,
    });
  }
  throw new Error('eh tally');
}

export function generateEH(): EHExample {
  const key = pick(EH_KEYS);
  const correct = Math.random() < 0.25;
  switch (key) {
    case 'tick': return genTick(correct);
    case 'slope': return genSlope(correct);
    case 'scale': return genScale(correct);
    case 'dot': return genDot(correct);
    case 'wave': return genWave(correct);
    case 'twograph': return genTwo(correct);
    case 'barline': return genBarLine(correct);
    case 'axisLR': return genAxisLR(correct);
    case 'sum': return genSum(correct);
    case 'tally': return genTally(correct);
  }
}

