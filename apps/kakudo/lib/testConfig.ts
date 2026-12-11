// このファイルは単元アプリ syo4-kakunoookisa の src/lib/testConfig.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 「本番テストモード」の設定表。
 * 東京書籍『新しい算数4上』「角の大きさ」の 単元テストの 典型的な 大問構成を 仮に 組んである
 * （表＝知識・技能 100点＝5点×20問／裏＝思考・判断・表現 50点＝10点×5問。先生から 実際の 紙の テストを
 * 受け取ったら、大問の順と 配点に 合わせて ここと trialConfig.ts を 書きかえる）。
 * 各設問は 既存ジェネレーターを 呼び、練習と 同じ 解答画面で 解く（数値は ランダム生成）。
 * 採点: ノーミス完答＝満点、ミスありで完答＝0点（＝一発正解を採点）。
 */
import { generateQ, QProblem } from './problems';
import { generateMeasure, generateDrawAngle, generateDrawReflex, generateDrawTri, type MeasureProblem, type DrawProblem } from './problemsSpecial';
import { skillToModuleId, type ModuleId } from '../store/progressStore';

export type TestProblem =
  | { kind: 'q'; level: string; p: QProblem }
  | { kind: 'measure'; level: 'hakaru-measure'; p: MeasureProblem }
  | { kind: 'draw'; level: 'kaku-angle' | 'kaku-reflex' | 'kaku-tri'; p: DrawProblem };

/** 項目（skillId）から、その 1問を つくる（練習・本番テスト・実力の階段・ボス戦 で 共通） */
export function makeProblem(level: string): TestProblem {
  switch (level) {
    case 'hakaru-measure': return { kind: 'measure', level, p: generateMeasure(level) };
    case 'kaku-angle': return { kind: 'draw', level, p: generateDrawAngle(level) };
    case 'kaku-reflex': return { kind: 'draw', level, p: generateDrawReflex(level) };
    case 'kaku-tri': return { kind: 'draw', level, p: generateDrawTri(level) };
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
  /** 1問の中で 何度も 操作する 画面（分度器を あわせる・角を かく）。2回まちがえても 打ち切らず「わからない」だけで 降りる */
  multi?: boolean;
  gen: () => TestProblem;
}

const S = (daimon: number, sub: string | undefined, title: string, section: Section, points: number, skillId: string, multi = false): TestStep =>
  ({ daimon, sub, title, section, points, skillId, multi, gen: () => makeProblem(skillId) });

export const TEST_STEPS: TestStep[] = [
  /* ===== 表・知識技能（計100点＝5点×20問） ===== */
  // 大問1: 角の 大きさ（ひらきぐあい・直角・半回転・1回転）
  S(1, '①', '角の 大きさを くらべる', '表', 5, 'imi-hiraki'),
  S(1, '②', '辺の 長さと 角の 大きさ', '表', 5, 'imi-nagasa'),
  S(1, '③', '直角 いくつ分', '表', 5, 'imi-choku'),
  S(1, '④', '半回転・1回転', '表', 5, 'imi-kaiten'),
  // 大問2: 分度器で はかる
  S(2, '①', '分度器の 目もりを 選ぶ', '表', 5, 'hakaru-scale'),
  S(2, '②', '目もりを 読む', '表', 5, 'hakaru-read'),
  S(2, '③', '分度器を あわせて はかる', '表', 5, 'hakaru-measure', true),
  S(2, '④', '目もりを 読む（内がわ・外がわ）', '表', 5, 'hakaru-read'),
  // 大問3: 180°より 大きい 角
  S(3, '①', '180°＋○°', '表', 5, 'ookii-plus'),
  S(3, '②', '360°−○°', '表', 5, 'ookii-minus'),
  S(3, '③', '分度器と 計算', '表', 5, 'ookii-measure'),
  // 大問4: 角を かく
  S(4, '①', '角を かく', '表', 5, 'kaku-angle', true),
  S(4, '②', '180°より 大きい 角を かく', '表', 5, 'kaku-reflex', true),
  // 大問5: 三角じょうぎ
  S(5, '①', '三角じょうぎの 角', '表', 5, 'jougi-know'),
  S(5, '②', 'ならべた 角', '表', 5, 'jougi-add'),
  S(5, '③', '重ねた 角', '表', 5, 'jougi-sub'),
  // 大問6: 計算で 求める
  S(6, '①', '一直線の 角', '表', 5, 'keisan-line'),
  S(6, '②', '向かい合う 角', '表', 5, 'keisan-cross'),
  S(6, '③', '1回転の 角', '表', 5, 'keisan-around'),
  S(6, '④', '時計の 針の 角', '表', 5, 'keisan-clock'),

  /* ===== 裏・思考判断表現（計50点＝10点×5問） ===== */
  // 大問7: 角の 大きさの 説明を えらぶ
  S(7, undefined, '正しい 説明を えらぶ', '裏', 10, 'imi-explain'),
  // 大問8: 作図の 手順
  S(8, undefined, 'かき方の 手順を えらぶ', '裏', 10, 'kaku-order'),
  // 大問9: 三角形を かく
  S(9, undefined, '三角形を かく', '裏', 10, 'kaku-tri', true),
  // 大問10: 180°より 大きい 角の 式
  S(10, undefined, '大きい 角を 求める 式を えらぶ', '裏', 10, 'ookii-which'),
  // 大問11: 文章題
  S(11, undefined, '文章題（時計・道・ドア）', '裏', 10, 'keisan-word'),
];

/**
 * テスト結果のきろく用に、各問題を「問題文」と「正しい答え」の文字列にする。
 * 児童の入力値そのものは保存せず、問題・正答・○×だけを残す。
 */
export function describeProblem(tp: TestProblem): { q: string; a: string } {
  switch (tp.kind) {
    case 'q': {
      const p = tp.p;
      const q = `${p.text.replace(/\n/g, ' ')}${p.big ? `　${p.big}` : ''}`;
      return { q, a: p.kind === 'choice' ? p.choices![p.answerIndex!]! : `${p.answer}${p.unit ?? ''}` };
    }
    case 'measure': return { q: '分度器を あわせて 角の 大きさを はかる', a: `${tp.p.open}°` };
    case 'draw': return { q: tp.p.text, a: tp.p.kind === 'tri' ? `角B ${tp.p.tri!.beta}°・角C ${tp.p.tri!.gamma}°` : `${tp.p.kind === 'reflex' ? tp.p.reflex!.T : tp.p.tasks[0]!.target}°` };
  }
}

export const OMOTE_MAX = TEST_STEPS.filter((s) => s.section === '表').reduce((a, s) => a + s.points, 0); // 100
export const URA_MAX = TEST_STEPS.filter((s) => s.section === '裏').reduce((a, s) => a + s.points, 0);   // 50
export const TOTAL_MAX = OMOTE_MAX + URA_MAX;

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
  'imi-hiraki': '角の 大きさは 辺の ひらきぐあいで 決まるよ。辺の 長さでは 決まらないよ。',
  'imi-nagasa': '辺を のばしても 角の ひらきぐあいは かわらないよ。',
  'imi-choku': '直角は 90°。四角い しるしを 数えて、こ数 × 90° で 角度に なるよ。',
  'imi-kaiten': '半回転は 180°（一直線）、1回転は 360° だよ。',
  'hakaru-scale': '0°の 線が のった 辺の ところに「0」が ある ほうの 目もりを 読むよ。',
  'hakaru-read': '先に 見当を つけよう（90°より 大きいか 小さいか）。読んだ 数が 見当と あうか たしかめるよ。',
  'hakaru-measure': '①中心を 頂点に ②0°の 線を 辺に ③内がわか 外がわかを 決めて ④読む、の じゅんだよ。',
  'ookii-plus': '一直線の 180° に、のこりの 角を たすよ。',
  'ookii-minus': '1回転の 360° から、小さい ほうの 角を ひくよ。',
  'ookii-measure': '分度器で 小さい ほうの 角を はかって、360° から ひくよ。',
  'ookii-which': '図に 一直線が あれば 180° ＋ ○°、小さい 角が 見えて いれば 360° − ○° だよ。',
  'kaku-angle': '0°の 線が のっている 辺から 数える ほうの 目もりに 点を うとう。反対がわの 目もりに 注意。',
  'kaku-reflex': '180°より 大きい 角は、180° ＋ ○° か 360° − ○° に わけて 分度器で かこう。',
  'kaku-tri': 'BとCに 分度器を あてて 角を かこう。Cでは 0°の 線が 辺CBに なるよ。',
  'kaku-order': '頂点と 半直線 → 分度器を あわせる → 目もりに 点 → 直線で むすぶ、の じゅんだよ。',
  'jougi-know': '三角じょうぎの 角は 30°・60°・90° と 45°・45°・90°。長い 辺の 向かいが 大きい 角。',
  'jougi-add': 'ならべた 角は、2つの 角を たし算するよ。',
  'jougi-sub': '重ねた 角は、大きい 角から 小さい 角を ひき算するよ。',
  'keisan-line': '一直線は 180°。わかって いる 角を ひいて のこりを 求めよう。',
  'keisan-cross': '向かい合う 角は 同じ 大きさ。となり合う 角を あわせると 180° だよ。',
  'keisan-around': '1回転は 360°。わかって いる 角を ぜんぶ ひこう。',
  'keisan-clock': '1目もりは 30°。30分の ときは 短針が 数字の まん中に あるよ。',
  'keisan-word': '図から 一直線（180°）か 1回転（360°）かを 見つけて 式を 立てよう。',
};

const HOW_BY_MODULE: Record<string, string> = {
  imi: '角の 大きさは 辺の ひらきぐあい。直角は 90°、半回転は 180°、1回転は 360° だよ。',
  hakaru: '分度器は ①中心 ②0°の 線 ③内がわ・外がわ ④読む の じゅんに つかおう。',
  ookii: '180°より 大きい 角は、180° ＋ ○° か 360° − ○° で 求めよう。',
  kaku: '分度器で 点を うって、頂点と むすぼう。180°より 大きい 角は わけて かこう。',
  jougi: '三角じょうぎの 角は 30°・60°・90° と 45°・45°・90°。たしたり ひいたり しよう。',
  keisan: '一直線は 180°、1回転は 360°、向かい合う 角は 同じ 大きさ。',
  eh: 'どこで まちがえたかを、図に かきこんで 順に たしかめよう。',
  mock: '見直しは「内がわ・外がわ」と「180°・360°」から。',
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
