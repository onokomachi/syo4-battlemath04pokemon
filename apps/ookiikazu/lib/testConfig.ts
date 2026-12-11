// このファイルは単元アプリ syo4-ookiikazunosikumi の src/lib/testConfig.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 「本番テストモード」の設定表。
 * 東京書籍『新しい算数4上』「大きい数のしくみ」の 単元テストの 典型的な 大問構成を 仮に 組んである
 * （表＝知識・技能 100点＝5点×20問／裏＝思考・判断・表現 50点＝10点×5問。先生から 実際の 紙の テストを
 * 受け取ったら、大問の順と 配点に 合わせて ここと trialConfig.ts を 書きかえる）。
 * 各設問は 既存ジェネレーターを 呼び、練習と 同じ 解答画面で 解く（数値は ランダム生成）。
 * 採点: ノーミス完答＝満点、ミスありで完答＝0点（＝一発正解を採点）。
 */
import { generateQ, QProblem } from './problems';
import { generateTable, TableProblem, generatePlace, PlaceProblem, generateCards, CardsProblem, generateHissan, HissanProblem, generateKufuu, KufuuProblem } from './problemsSpecial';
import { skillToModuleId, type ModuleId } from '../store/progressStore';
import { fmtJP } from './jpnum';

export type TestProblem =
  | { kind: 'q'; level: string; p: QProblem }
  | { kind: 'table'; level: 'yomi-table'; p: TableProblem }
  | { kind: 'place'; level: 'suuchoku-place'; p: PlaceProblem }
  | { kind: 'cards'; level: 'kurabe-make' | 'kurabe-near' | 'kurabe-cond'; p: CardsProblem }
  | { kind: 'hissan'; level: 'keisan-hissan'; p: HissanProblem }
  | { kind: 'kufuu'; level: 'keisan-kufuu'; p: KufuuProblem };

/** 項目（skillId）から、その 1問を つくる（練習・本番テスト・実力の階段・ボス戦 で 共通） */
export function makeProblem(level: string): TestProblem {
  switch (level) {
    case 'yomi-table': return { kind: 'table', level, p: generateTable() };
    case 'suuchoku-place': return { kind: 'place', level, p: generatePlace() };
    case 'kurabe-make': case 'kurabe-near': case 'kurabe-cond': return { kind: 'cards', level, p: generateCards(level) };
    case 'keisan-hissan': return { kind: 'hissan', level, p: generateHissan() };
    case 'keisan-kufuu': return { kind: 'kufuu', level, p: generateKufuu() };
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
  /** 1問の中で 何度も 入力する 画面（筆算・位取り表・カード・手順）。2回まちがえても 打ち切らず「わからない」だけで 降りる */
  multi?: boolean;
  gen: () => TestProblem;
}

const S = (daimon: number, sub: string | undefined, title: string, section: Section, points: number, skillId: string, multi = false): TestStep =>
  ({ daimon, sub, title, section, points, skillId, multi, gen: () => makeProblem(skillId) });

export const TEST_STEPS: TestStep[] = [
  /* ===== 表・知識技能（計100点＝5点×20問） ===== */
  // 大問1: 大きい数の 読み・書き（万→億→兆）
  S(1, '①', '万の 数の よみかき', '表', 5, 'yomi-man'),
  S(1, '②', '億の 数の よみかき', '表', 5, 'yomi-oku'),
  S(1, '③', '兆の 数の よみかき', '表', 5, 'yomi-chou'),
  // 大問2: 位取り表に 書く
  S(2, undefined, '位取り表に 書く', '表', 5, 'yomi-table', true),
  // 大問3: 数の しくみ（何の位・合わせた数・いくつ分・いろいろな見方）
  S(3, '①', '何の位の 数字？', '表', 5, 'shikumi-place'),
  S(3, '②', '合わせた 数', '表', 5, 'shikumi-sum'),
  S(3, '③', '何こ 集めた 数？', '表', 5, 'shikumi-collect'),
  S(3, '④', 'いろいろな 見方', '表', 5, 'shikumi-view'),
  // 大問4: 数直線
  S(4, '①', '数直線の 目もりを 読む', '表', 5, 'suuchoku-read'),
  S(4, '②', '数直線に 点を おく', '表', 5, 'suuchoku-place', true),
  // 大問5: 10倍・10分の1
  S(5, '①', '10倍・100倍・1000倍', '表', 5, 'bai-10'),
  S(5, '②', '10分の1・100分の1', '表', 5, 'bai-tenth'),
  // 大問6: 大小
  S(6, '①', '大小（けた数が ちがう）', '表', 5, 'kurabe-sign'),
  S(6, '②', '大小（けた数が 同じ）', '表', 5, 'kurabe-sign2'),
  // 大問7: 億・兆の 計算
  S(7, '①', '億・兆の たし算・ひき算', '表', 5, 'keisan-unit'),
  S(7, '②', '単位が ちがう たし算・ひき算', '表', 5, 'keisan-addsub'),
  S(7, '③', '○万×○・○億×○', '表', 5, 'keisan-mul'),
  S(7, '④', '0の ある かけ算の くふう', '表', 5, 'keisan-kufuu', true),
  // 大問8: 3けた×3けたの 筆算
  S(8, '①', '3けた×3けたの 筆算', '表', 5, 'keisan-hissan', true),
  S(8, '②', '3けた×3けたの 筆算', '表', 5, 'keisan-hissan', true),

  /* ===== 裏・思考判断表現（計50点＝10点×5問） ===== */
  // 大問9: 数字カードで 整数づくり
  S(9, undefined, 'カードで いちばん 大きい・小さい 数', '裏', 10, 'kurabe-make', true),
  S(10, undefined, 'カードで ○に いちばん 近い 数', '裏', 10, 'kurabe-near', true),
  S(11, undefined, 'カードで 条件に あう 数', '裏', 10, 'kurabe-cond', true),
  // 大問12: 文章題（予算・人口の 計算）
  S(12, undefined, '文章題（予算・人口）', '裏', 10, 'keisan-word'),
  // 大問13: 数の しくみの 説明を えらぶ
  S(13, undefined, '正しい 説明を えらぶ', '裏', 10, 'shikumi-explain'),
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
      return { q, a: p.kind === 'choice' ? p.choices![p.answerIndex!]! : `${p.answer}${p.unit ?? ''}` };
    }
    case 'table': return { q: `「${tp.p.reading}」を 位取り表に 書く`, a: String(tp.p.answer) };
    case 'place': return { q: `数直線で ${fmtJP(tp.p.target)}の 場所`, a: `左から ${tp.p.answerIndex}目もり` };
    case 'cards': return { q: tp.p.text, a: String(tp.p.answer) };
    case 'hissan': return { q: `${tp.p.a} × ${tp.p.b} の 筆算`, a: String(tp.p.total) };
    case 'kufuu': return { q: `${tp.p.a} × ${tp.p.b}（くふうして 計算）`, a: String(tp.p.answer) };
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
  'yomi-table': '読まない 位にも 0を 書こう。「兆」「億」「万」の まとまりごとに 4けたの ますを つかうよ。',
  'shikumi-collect': '「○を 何こ 集めた 数」は、○の 位より 左の 数字を 読むよ。0の 数を くらべよう。',
  'shikumi-view': '10こ・100こ・1000こは、0の 数で 決まるよ。2つの 数の 0の 数の ちがいを 数えよう。',
  'suuchoku-place': '先に 1目もりの 大きさを 求めよう（左右の 数の ちがい ÷ 10）。',
  'kurabe-sign': 'まず けた数を くらべよう。けた数が 多い ほうが 大きいよ。',
  'kurabe-sign2': 'けた数が 同じなら、上の位から 順に くらべて、はじめて ちがう 位で 決めるよ。',
  'kurabe-make': '大きい 数は 大きい 数字から、小さい 数は 小さい 数字から。ただし 先頭に 0は おけないよ。',
  'kurabe-near': '目標より 大きい ほうと 小さい ほうを どちらも つくって、近い ほうを えらぼう。',
  'kurabe-cond': '先に 一の位の カードを 決めてから、のこりを 大きい順（小さい順）に ならべよう。',
  'keisan-kufuu': '0を のぞいて 計算し、あとで とった 0の 数だけ 0を つけよう。',
  'keisan-hissan': '十の位の 答えは 1つ、百の位の 答えは 2つ 左へ ずらして 書いて、たそう。',
};

const HOW_BY_MODULE: Record<string, string> = {
  yomi: '右から 4けたごとに 区切って、「万」「億」「兆」を つけて 読もう。0の 位も わすれずに。',
  shikumi: '位取り表に 入れて、位の 名前と 0の 数を たしかめよう。',
  suuchoku: '数直線は 1目もりの 大きさが たいせつ。左と 右の 数の ちがいを 目もりの 数で わろう。',
  bai: '10倍は 数字が 1つ 左へ、10分の1は 1つ 右へ ずれるよ。',
  kurabe: '数の 大小は、けた数 → 上の位 の 順に くらべよう。',
  keisan: '億・万の まとまりで 考えて、単位を そろえてから 計算しよう。',
  eh: 'どこで まちがえたかを、位取り表に 入れて 順に たしかめよう。',
  mock: '見直しは「0の 数」と「位の ずれ」から。',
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
