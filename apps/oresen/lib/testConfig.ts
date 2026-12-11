// このファイルは単元アプリ syo4-oresenngurafutohyou の src/lib/testConfig.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 「本番テストモード」の設定表。
 * 東京書籍『新しい算数4上』「折れ線グラフと表」（二次元の表＝整理のしかたを ふくむ）の 単元テストの
 * 典型的な 大問構成を 仮に 組んである
 * （表＝知識・技能 100点＝5点×20問／裏＝思考・判断・表現 50点＝10点×5問。先生から 実際の 紙の テストを
 * 受け取ったら、大問の順と 配点に 合わせて ここと trialConfig.ts を 書きかえる）。
 * 各設問は 既存ジェネレーターを 呼び、練習と 同じ 解答画面で 解く（数値は ランダム生成）。
 * 採点: ノーミス完答＝満点、ミスありで完答＝0点（＝一発正解を採点）。
 */
import { generateQ, QProblem } from './problems';
import {
  generateSeg, generatePlot, generateTally, type SegProblem, type PlotProblem, type PlotLevel, type TallyProblem,
} from './problemsSpecial';
import { skillToModuleId, type ModuleId } from '../store/progressStore';
import { fmt } from './rand';

export type TestProblem =
  | { kind: 'q'; level: string; p: QProblem }
  | { kind: 'seg'; level: 'henka-tap'; p: SegProblem }
  | { kind: 'plot'; level: PlotLevel; p: PlotProblem }
  | { kind: 'tally'; level: 'hyou-tally'; p: TallyProblem };

/** 項目（skillId）から、その 1問を つくる（練習・本番テスト・実力の階段・ボス戦 で 共通） */
export function makeProblem(level: string): TestProblem {
  switch (level) {
    case 'henka-tap': return { kind: 'seg', level, p: generateSeg() };
    case 'kaku-dots': case 'kaku-line': case 'kaku-full': case 'kaku-use': return { kind: 'plot', level, p: generatePlot(level) };
    case 'hyou-tally': return { kind: 'tally', level, p: generateTally() };
    default: return { kind: 'q', level, p: generateQ(level) };
  }
}

export type Section = '表' | '裏';

export interface TestStep {
  daimon: number;
  sub?: string;
  title: string;
  section: Section;
  points: number;
  /** モジュールが recordResult に記録するのと同じ skillId（ボス戦の苦手スキル重みづけに使う） */
  skillId: string;
  /** 1問の中で 何度も 入力する 画面（グラフを かく・表を 数える）。2回まちがえても 打ち切らず「わからない」だけで 降りる */
  multi?: boolean;
  gen: () => TestProblem;
}

const S = (daimon: number, sub: string | undefined, title: string, section: Section, points: number, skillId: string, multi = false): TestStep =>
  ({ daimon, sub, title, section, points, skillId, multi, gen: () => makeProblem(skillId) });

export const TEST_STEPS: TestStep[] = [
  /* ===== 表・知識技能（計100点＝5点×20問） ===== */
  // 大問1: 折れ線グラフを 読む
  S(1, '①', '題・じく・単位', '表', 5, 'yomi-axis'),
  S(1, '②', '1目もりは いくつ？', '表', 5, 'yomi-tick'),
  S(1, '③', 'ある時の 数を 読む', '表', 5, 'yomi-value'),
  S(1, '④', 'いちばん 高い・低い 時', '表', 5, 'yomi-maxmin'),
  S(1, '⑤', '2つの 時の ちがい', '表', 5, 'yomi-diff'),
  // 大問2: 変わり方
  S(2, '①', 'ふえる？ へる？', '表', 5, 'henka-trend'),
  S(2, '②', '変わり方が 大きい 区間', '表', 5, 'henka-tap'),
  S(2, '③', '線の かたむき', '表', 5, 'henka-slope'),
  S(2, '④', '変わった 量', '表', 5, 'henka-amount'),
  // 大問3: グラフを かく
  S(3, '①', '1目もりを きめる', '表', 5, 'kaku-scale'),
  S(3, '②', '点を うって 線で むすぶ', '表', 5, 'kaku-line', true),
  S(3, '③', '目もり・点・線・題', '表', 5, 'kaku-full', true),
  // 大問4: 二次元の 表
  S(4, '①', '二次元の 表を 読む', '表', 5, 'hyou-read'),
  S(4, '②', '合計・あいている ます', '表', 5, 'hyou-total'),
  S(4, '③', 'いちばん 多い 組', '表', 5, 'hyou-find'),
  S(4, '④', 'カードを 数えて 表に まとめる', '表', 5, 'hyou-tally', true),
  // 大問5: グラフの くふう
  S(5, '①', '波線の グラフを 読む', '表', 5, 'kufuu-wave'),
  S(5, '②', 'どこを 省くと よい？', '表', 5, 'kufuu-omit'),
  // 大問6: 組み合わせグラフ
  S(6, '①', '組み合わせグラフを 読む', '表', 5, 'erabu-combo'),
  S(6, '②', '左右の じくを 見わける', '表', 5, 'erabu-axis'),

  /* ===== 裏・思考判断表現（計50点＝10点×5問） ===== */
  S(7, undefined, '目もりの ちがう 2つの グラフ', '裏', 10, 'kufuu-two'),
  S(8, undefined, '棒グラフ？ 折れ線グラフ？', '裏', 10, 'erabu-choose'),
  S(9, undefined, '正しい 説明を えらぶ', '裏', 10, 'erabu-explain'),
  S(10, undefined, 'かいて 読む（活用）', '裏', 10, 'kaku-use', true),
  S(11, undefined, '文章題（人数の 表）', '裏', 10, 'hyou-word'),
];

/**
 * テスト結果のきろく用に、各問題を「問題文」と「正しい答え」の文字列にする。
 * 児童の入力値そのものは保存せず、問題・正答・○×だけを残す。
 */
export function describeProblem(tp: TestProblem): { q: string; a: string } {
  switch (tp.kind) {
    case 'q': {
      const p = tp.p;
      const q = `${p.text}${p.big ? `　${p.big}` : ''}`;
      return { q, a: p.kind === 'choice' ? p.choices![p.answerIndex!]! : `${fmt(p.answer!)}${p.unit ?? ''}` };
    }
    case 'seg': return { q: tp.p.text, a: `${tp.p.s.xt[tp.p.answer]}から ${tp.p.s.xt[tp.p.answer + 1]}` };
    case 'plot': return { q: `${tp.p.s.spec.title}を 折れ線グラフに かく`, a: `1目もり ${fmt(tp.p.s.spec.tick)}${tp.p.s.spec.unit}・いちばん 下 ${fmt(tp.p.s.spec.base)}${tp.p.s.spec.unit}` };
    case 'tally': return { q: `${tp.p.table.title}の カードを 数えて 表に まとめる`, a: `ぜんぶで ${tp.p.cards.length}まい` };
  }
}

export const OMOTE_MAX = TEST_STEPS.filter((s) => s.section === '表').reduce((a, s) => a + s.points, 0); // 100
export const URA_MAX = TEST_STEPS.filter((s) => s.section === '裏').reduce((a, s) => a + s.points, 0);   // 50
export const TOTAL_MAX = OMOTE_MAX + URA_MAX; // 150

/* ---------------- テストのあとに出す「やり方の一言」 ---------------- */

/**
 * まちがえた問題に添える、やり方のひとこと。
 *
 * テスト中は出さない（テストとして成り立たなくなる）。**終わってから**
 * まちがえた問題にだけ添える。長い解説は読まれないので、1文にする。
 *
 * 項目ごとに書いたものが無ければ、モジュール（記号の前半）のものを使う。
 * 新しいレベルを足しても、説明が空になることがない。
 */
const HOW_BY_SKILL: Record<string, string> = {
  'yomi-tick': '数字の ある 2本の 線の ちがいを、その 間の 目もりの すきまの 数で わろう。',
  'yomi-value': '数字の ある 線から、目もりの すきまを 数えて 読もう。1目もりの 大きさを かけるよ。',
  'yomi-diff': '2つの 時の 数を 読んで、大きい 数から 小さい 数を ひこう（ちがいを 聞かれて いるよ）。',
  'henka-tap': '変わり方は 線の かたむき。高い ところではなく、いちばん 急な 線を えらぼう。',
  'henka-slope': 'かたむきが 急な ほど 変わり方が 大きいよ。高さと かたむきは べつの ことだよ。',
  'kaku-scale': 'いちばん 大きい 数と 小さい 数が のって、ぜんぶの 数が 線の 上に のる 目もりを えらぼう。',
  'kaku-line': '点は いちばん 下から 何目もり 上かを 数えて うとう。線は 左から じゅんに むすぶよ。',
  'kaku-full': '目もり → 点 → 線 → 題の じゅんに。題には たて・横の ことばを 入れよう。',
  'kaku-use': 'かいた 線の かたむきが いちばん 急な ところが、変わり方が いちばん 大きい ところだよ。',
  'kufuu-wave': '波線（〰）は 0から 下の ところを 省いた しるし。いちばん 下の 数字を たしかめて 読もう。',
  'kufuu-two': '2つの グラフの 1目もりの 大きさを たしかめよう。かたむきだけで くらべては いけないよ。',
  'erabu-axis': 'じくの 上の ことばと 色を 見て、折れ線と 棒が どちらの 目もりかを たしかめよう。',
  'erabu-combo': 'その 層（折れ線か 棒）の じくの 1目もりの 大きさで 読もう。左右で ちがうよ。',
  'erabu-choose': '変わり方を 見たい → 折れ線グラフ。大きさを くらべたい → 棒グラフ。',
  'hyou-total': 'たての 合計・横の 合計・ぜんぶの 合計は どれも つながって いるよ。合計から 空いた ますを 求めよう。',
  'hyou-tally': 'カードの 2つの ことばを、たてと 横の 見出しに 合わせて、交わる ますに 1本ずつ 数えよう。',
  'hyou-word': 'それぞれの 合計を 先に 求めて、そのあと くらべよう。',
};

const HOW_BY_MODULE: Record<string, string> = {
  yomi: '題・たて・横の じく・1目もりを 先に たしかめてから、点の 高さを 読もう。',
  henka: '右へ 進んで 線が 上がれば ふえて いる、下がれば へって いる、横なら 変わらない。',
  kaku: '1目もりを きめて、点を うち、線で むすび、題を つける 順番だよ。',
  kufuu: 'いちばん 下の 目もりと、1目もりの 大きさを 見てから 読もう。',
  erabu: '調べたい ことに 合う グラフを えらび、左右の じくを 見わけよう。',
  hyou: 'たてと 横の 見出しを たしかめて、合計は たてでも 横でも たしかめよう。',
  eh: 'どこで まちがえたかを、グラフや 表に もどって 順に たしかめよう。',
  mock: '見直しは「1目もりの 大きさ」と「たて・横の 見出し」から。',
};

export function howTo(skillId: string): string {
  return HOW_BY_SKILL[skillId]
    ?? HOW_BY_MODULE[skillId.split('-')[0] ?? '']
    ?? 'もう一度 ゆっくり やってみよう。';
}

/** その項目を練習できるモジュール。テストのあと「れんしゅうする」で飛ぶ先。 */
export function practiceModuleOf(skillId: string): ModuleId | null {
  const m = skillToModuleId(skillId);
  return m === 'mock-test' || m === 'boss-battle' ? null : m;
}
