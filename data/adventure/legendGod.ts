/**
 * ナンバリオン GOD（2026-12-21 先生と決めた）。HELL（legendHell.ts）の さらに上。
 *
 * 祠で あらわれる ナンバリオン（幻・さいごの1体）は **いつも GOD**（野生の伝説は 今のまま。ナンバリオンに 野生は いない）。
 *  - すでに なかまにした子も、祠で もう一度 GOD に いどめる（勝つと 今いる ナンバリオンに ✦GOD。2体目は ふやさない）。
 *    まだの子は 勝つと なかま＋✦GOD。
 *  - 問題は **14（15）単元の「いちばん上のレベル」と エラーハンターだけ**（apps/<app>/sanmon.tsx の ラウンドの 並びの さいごのレベル）。
 *    1戦で 15単元ぜんぶ 1回は 出る（変身の段ごとに その段の単元を ひとまわり。苦手な単元は 少し 多め）。
 *    アプリと同じ問題・同じ答え方・1回目のまちがいで ×。表は ここ（GOD_UNITS）の 1か所。
 *  - **3だんかいの変身**：ナンバリオンの HP が へるごとに 変身（1段目＝数と計算／2段目＝図形と量／3段目＝変化と関係・データ）。
 *    段ごとに 時計の こうげき・まちがいの ダメージが 強くなる。
 *  - 時間 0.5倍（HELL は 0.6倍）・時計の こうげき（制限時間の 3分の1 ごと）・ヒント・しおり・どうぐ・おまもりなし・もう一度なし。
 *  - **少なくとも 30問 正解しないと たおれない**（HELL は 16問）。
 *  - **負けたら その日（日本時間）は もう いどめない**（こうさん・にげる・とちゅうで やめるも 同じ。はじめた日づけを セーブに のこす）。
 *  - 勝つと「✦GOD」の しるし：さいだいHP・こうげき 1.2倍（HELL の 1.1倍より 上。かさねない＝GOD が あれば HELL の 倍率は 使わない）・
 *    しょうごう「ナンバーランドの神」。
 * 数を かえたら `node scripts/sim-god.mjs`（見つもり）と `node scripts/verify-god.mjs`。くわしくは docs/BATTLE.md「ナンバリオン GOD」。
 */
import type { Problem } from '../../types';
import { APP_ROUND_ANSWER } from '../appRounds';

/** GOD に なる 幻（祠の ナンバリオン） */
export const GOD_LEGEND_ID = 'mythical-number';
/** しょうごう（data/adventure/ranks.ts の id と同じ） */
export const GOD_TITLE_ID = 'adv_god';

// ---- 強さ（数） ----
/** 制限時間の ばいりつ（HELL は 0.6） */
export const GOD_TIME_MULT = 0.5;
/** 時計の こうげき：制限時間の 何分の1 ごとに くるか（HELL と同じ 3） */
export const GOD_CLOCK_DIV = 3;
/** 時計の こうげき 1回の ダメージ（いま出ている子の 最大HP に対する わりあい）。変身の 段ごと（HELL は 7％）。 */
export const GOD_CLOCK_RATIO: readonly [number, number, number] = [0.05, 0.065, 0.08];
/** まちがえたときの ダメージ：（相手の こうげき×0.8）の この倍 か、いま出ている子の 最大HPの わりあい（段ごと）の 大きい方（HELL は 1.5倍・35％） */
export const GOD_MISS_MULT = 1.4;
export const GOD_MISS_MIN_RATIO: readonly [number, number, number] = [0.40, 0.45, 0.50];
/** 伝説を たおすのに いる 正解の数（少なくとも。HELL は 16） */
export const GOD_MIN_HITS = 30;
/** 相手の HP が この わりあい いかに なると 変身（2だんめ・3だんめ） */
export const GOD_STAGE_AT_HP: readonly [number, number] = [0.5, 0.25];
/** 相手の さいだいHP・こうげき の ばいりつ（レベル65の ステータスに かける。どの伝説・HELL より 上） */
export const GOD_BASE_HP_MULT = 1.5;
export const GOD_ATK_MULT = 1.6;
/** GOD に勝った ナンバリオンの さいだいHP・こうげきの ばいりつ（HELL は 1.1）。数は godMark.ts（本体の読みこみを重くしないため切りはなし） */
export { GOD_MARK_MULT } from './godMark';
/** 勝ったときの ごほうび */
export const GOD_REWARD = { mp: 6000, balls: 10 };

// ---- 日づけ（日本時間） ----
/** 日本時間の 日づけ（YYYY-MM-DD） */
export const jstDay = (now: number = Date.now()): string => new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);
/** きょうは もう GOD に いどめないか（きょう はじめた GOD の 日づけが のこっている）。負けたら・やめたら その日は おしまい */
export const godLockedToday = (save: { godTryDate?: string }, now: number = Date.now()): boolean =>
  !!save.godTryDate && save.godTryDate === jstDay(now);

// ---- 3だんかいの変身 ----
export interface GodStage {
  no: 1 | 2 | 3;
  name: string;
  /** バトル画面の 札 */
  badge: string;
  /** 見た目（光の いろ・絵に かける CSS filter。絵の ファイルは 上書きしない） */
  color: string;
  filter: string;
  /** 変身の セリフ（1段目は はじまりの セリフ） */
  lines: string[];
}

export const GOD_STAGES: readonly [GodStage, GodStage, GodStage] = [
  {
    no: 1, name: 'かずと けいさんの 神', badge: '✦ GOD 1', color: '#facc15',
    filter: 'drop-shadow(0 0 14px #fde68a) drop-shadow(0 0 30px #facc15)',
    lines: [
      '✦ GOD ―― ナンバリオンが 神の すがたで 目を さました！',
      'ナンバリオン「ここは ぼくの せかい。数を 知らない者は、一歩も 進めない。」',
      'ナンバリオン「まずは 数と けいさん。ぼくは 14の 町の いちばん むずかしい もんだいを 持っている。」',
      '(時間は 半分。時計が 3つに 分かれて こうげきしてくる。ヒントも どうぐも もう一度も ない。30もん こたえても まだ 終わらない。)',
    ],
  },
  {
    no: 2, name: 'かたちと りょうの 神', badge: '✦ GOD 2', color: '#38bdf8',
    filter: 'hue-rotate(150deg) saturate(1.45) drop-shadow(0 0 18px #38bdf8) drop-shadow(0 0 40px #0ea5e9)',
    lines: [
      '✦ ナンバリオンの からだが 青く 光りだした ――',
      'ナンバリオン「……ほう。数は 見せてもらった。」',
      'ナンバリオン「ならば ―― 形と 量の 世界を 見せよう！」',
      '(第2のすがた：かたちと りょうの 神。時計の こうげきが 強くなった！)',
    ],
  },
  {
    no: 3, name: 'すべてを しる 神', badge: '✦ GOD 3', color: '#f43f5e',
    filter: 'hue-rotate(290deg) saturate(1.8) brightness(1.12) contrast(1.1) drop-shadow(0 0 22px #f43f5e) drop-shadow(0 0 48px #a855f7)',
    lines: [
      '✦✦ 空が われ、ナンバリオンの 光が まっかに もえあがった ――',
      'ナンバリオン「これが さいごの すがた。」',
      'ナンバリオン「変わり方・グラフ・倍・分数 ―― 世界の しくみ そのものを、きみは 解けるか！」',
      '(第3のすがた：すべてを しる 神。時計の こうげきも まちがいの ダメージも いちばん 強い！)',
    ],
  },
];

/** 相手の HP の わりあい（0〜1）から、いまの 変身の 段（0・1・2） */
export const godStageOf = (hpRatio: number): 0 | 1 | 2 =>
  hpRatio <= GOD_STAGE_AT_HP[1] ? 2 : hpRatio <= GOD_STAGE_AT_HP[0] ? 1 : 0;

// ---- ダメージ（BattleScreen・sim-god.mjs・verify-god.mjs が同じ式を使う） ----
/** ナンバリオン GOD の さいだいHP：ふつうの 1.5倍 か、手持ちで いちばん つよい子が GOD_MIN_HITS 回 当てても たおれない量 の 大きい方。 */
export const godMaxHp = (baseMaxHp: number, bestHit: number, difficulty: number): number => {
  const tough = 1 - Math.min(0.25, (difficulty - 1) * 0.05);
  return Math.max(Math.round(baseMaxHp * GOD_BASE_HP_MULT), Math.round(bestHit * 1.35 * tough * GOD_MIN_HITS));
};
export const godAtk = (baseAtk: number): number => Math.round(baseAtk * GOD_ATK_MULT);
/** 時計の こうげき 1回 */
export const godClockDamage = (activeMaxHp: number, stage: number): number =>
  Math.max(1, Math.round(activeMaxHp * GOD_CLOCK_RATIO[Math.min(2, Math.max(0, stage))]));
/** まちがえたとき。oppAtk＝相手の こうげき、shieldFactor＝アビリティ「まもりのこころ」ぶん（1−へらす割合） */
export const godMissDamage = (oppAtk: number, shieldFactor: number, activeMaxHp: number, stage: number): number => {
  const atkBased = oppAtk * 0.8 * shieldFactor * GOD_MISS_MULT;
  return Math.max(3, Math.round(Math.max(atkBased, activeMaxHp * GOD_MISS_MIN_RATIO[Math.min(2, Math.max(0, stage))])));
};

// ============================================================
// 問題の表（14＋1 単元の「いちばん上のレベル」と エラーハンター）
// ============================================================

/**
 * 1つの 出し方。app・round・level は apps/registry.ts の もの（verify-god.mjs が ぜんぶ 作れることを 確かめる）。
 * sub＝記録・制限時間に使う SANMON の サブトピック（その単元の もの。むずかしさ 3〜5 のもの）。
 */
export interface GodEntry {
  app: string;
  round: string;
  /** ラウンドの中の 1つのレベル（アプリの skill_id）。省略＝ラウンドの レベルから 毎回 えらぶ（エラーハンターなど） */
  level?: string;
  sub: string;
  /**
   * 'top'＝そのアプリの ラウンドの 並びの さいごの レベル（機械で きまる。verify-god.mjs が たしかめる）／
   * 'error'＝エラーハンター／'extra'＝エラーハンターの 無いアプリや、1つの アプリを 2単元で 使うときの 手で えらんだ もの
   */
  kind: 'top' | 'error' | 'extra';
}

export interface GodUnit {
  /** 町の単元名（data/adventure/towns.ts の unit） */
  unit: string;
  /** 変身の 段（0＝数と計算・1＝図形と量・2＝変化と関係・データ） */
  stage: 0 | 1 | 2;
  entries: GodEntry[];
}

export const GOD_UNITS: readonly GodUnit[] = [
  // ---- 1だんめ：数と計算 ----
  { unit: '大きい数のしくみ', stage: 0, entries: [
    { app: 'ookiikazu', round: 'keisan-word', level: 'keisan-word', sub: '数字カードで整数づくり', kind: 'top' },
    { app: 'ookiikazu', round: 'error', sub: '大きい数のいろいろな見方', kind: 'error' },
  ] },
  { unit: 'わり算の筆算(÷1けた)', stage: 0, entries: [
    { app: 'hissan', round: 'hissan-zero', level: 'hissan-3-1', sub: '商に0がたつわり算', kind: 'extra' },
    { app: 'hissan', round: 'error', sub: 'あまりのわなを見ぬけ', kind: 'error' },
  ] },
  { unit: '小数のしくみ', stage: 0, entries: [
    { app: 'decimal', round: 'sub-whole', level: 'sub-whole', sub: '小数のひき算(空位に注意)', kind: 'top' },
    { app: 'decimal', round: 'error', sub: '小数のまちがい探し', kind: 'error' },
  ] },
  { unit: 'わり算の筆算(÷2けた)', stage: 0, entries: [
    { app: 'hissan', round: 'hissan-3-3', level: 'hissan-3-3', sub: '3けた÷3けた', kind: 'top' },
    { app: 'hissan', round: 'error', sub: 'わり算のまちがい探し', kind: 'error' },
  ] },
  { unit: 'がい数', stage: 0, entries: [
    { app: 'gaisu', round: 'roundjudge-floor', level: 'roundjudge-floor', sub: '切り捨てで何こ買えるか', kind: 'top' },
    { app: 'gaisu', round: 'error', sub: 'がい数のまちがい探し', kind: 'error' },
  ] },
  { unit: '計算のきまり', stage: 0, entries: [
    { app: 'karakuri', round: 'inverse', level: 'inverse-muldiv', sub: '□を求めよう', kind: 'top' },
    { app: 'karakuri', round: 'kufuu', level: 'kufuu-blank', sub: '計算のくふう', kind: 'extra' },
  ] },
  { unit: '小数のかけ算とわり算', stage: 0, entries: [
    { app: 'syousu', round: 'times', level: 'div-times', sub: '小数倍', kind: 'top' },
    { app: 'syousu', round: 'div2digit', level: 'div-2digit', sub: '小数÷2けた', kind: 'extra' },
  ] },
  // ---- 2だんめ：図形と量 ----
  { unit: '角の大きさ', stage: 1, entries: [
    { app: 'kakudo', round: 'keisan-word', level: 'keisan-word', sub: '三角じょうぎの角', kind: 'top' },
    { app: 'kakudo', round: 'error', sub: '180°をこえる角', kind: 'error' },
  ] },
  { unit: '垂直・平行と四角形', stage: 1, entries: [
    { app: 'suihei', round: 'life', level: 'life-object', sub: '四角形のせいしつ', kind: 'top' },
    { app: 'suihei', round: 'error', sub: '垂直・平行のまちがい探し', kind: 'error' },
  ] },
  { unit: '面積', stage: 1, entries: [
    { app: 'menseki4', round: 'change', level: 'change-max', sub: '面積の変わり方', kind: 'top' },
    { app: 'menseki4', round: 'error', sub: '面積のまちがい探し', kind: 'error' },
  ] },
  { unit: '直方体と立方体', stage: 1, entries: [
    { app: 'rippoutai', round: 'katsuyo', level: 'katsuyo-ribbonnet', sub: '直方体をいかそう', kind: 'top' },
    { app: 'rippoutai', round: 'error', sub: '直方体のまちがい探し', kind: 'error' },
  ] },
  // ---- 3だんめ：変化と関係・データ ----
  { unit: '折れ線グラフと表', stage: 2, entries: [
    { app: 'oresen', round: 'hyou-word', level: 'hyou-word', sub: '組み合わせグラフ', kind: 'top' },
    { app: 'oresen', round: 'error', sub: 'グラフのくふう', kind: 'error' },
  ] },
  { unit: '変わり方調べ', stage: 2, entries: [
    { app: 'kawari', round: 'apply', level: 'app-life', sub: '変わり方をつかってとく', kind: 'top' },
    { app: 'kawari', round: 'error', sub: '変わり方のまちがい探し', kind: 'error' },
  ] },
  { unit: '倍の見方', stage: 2, entries: [
    { app: 'bai', round: 'wp-ratio', level: 'wp-ratio', sub: '倍の文章題(割合でくらべる)', kind: 'top' },
    { app: 'bai', round: 'error', sub: 'まちがいをなおそう(倍の見方)', kind: 'error' },
  ] },
  { unit: '分数', stage: 2, entries: [
    { app: 'bunsuu4', round: 'prog', level: 'wp-prog', sub: 'どこまで進んだ？', kind: 'top' },
    { app: 'bunsuu4', round: 'error', sub: 'まちがい探し', kind: 'error' },
  ] },
];

/** 出す 単元アプリ（バトルが はじまる前に 先読みする：読みこみ待ちで 時計が すすまないように） */
export const GOD_APPS: readonly string[] = Array.from(new Set(GOD_UNITS.flatMap(u => u.entries.map(e => e.app))));

/** GOD の 問題（ProblemQuestionView が そのまま 出せる形。subTopic は 記録・制限時間用） */
export type GodProblem = Problem & { subTopic: string };

export const godProblemOf = (e: GodEntry): GodProblem => ({
  type: 'guided',
  data: { guidedKind: 'app-round', app: e.app, round: e.round, ...(e.level ? { level: e.level } : {}), question: e.sub },
  answer: APP_ROUND_ANSWER,
  subTopic: e.sub,
});

/** その段の 単元 */
export const godUnitsOfStage = (stage: number): GodUnit[] => GOD_UNITS.filter(u => u.stage === stage);

/**
 * 単元ごとの 正答率（その単元の サブトピックの 合計）。まだ やっていない単元は 0.6（HELL と同じ あつかい）。
 * subtopicsOf：単元名 → その単元の サブトピック。mastery：getAllMastery() の もの。
 */
export const godUnitAccuracy = (
  subtopicsOf: (unit: string) => readonly string[],
  mastery: Record<string, { attempts: number; corrects: number } | undefined>,
): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const u of GOD_UNITS) {
    let a = 0, c = 0;
    for (const s of subtopicsOf(u.unit)) { const m = mastery[s]; if (m) { a += m.attempts; c += m.corrects; } }
    out[u.unit] = a > 0 ? c / a : 0.6;
  }
  return out;
};

/** その段で 苦手（正答率が低い）単元：3分の1（少なくとも 1つ） */
export const godWeakUnits = (stage: number, acc: Record<string, number>): string[] => {
  const us = godUnitsOfStage(stage);
  const n = Math.max(1, Math.ceil(us.length / 3));
  return us
    .map((u, i) => ({ u: u.unit, a: acc[u.unit] ?? 0.6, i }))
    .sort((x, y) => x.a - y.a || x.i - y.i)
    .slice(0, n)
    .map(x => x.u);
};

/**
 * その段の 問題の 並び。1まわり＝その段の 単元を 1回ずつ（ぜんぶ 出る）＋ 苦手な単元を もう1回（少し多め）。
 * ひとまわりの中は ばらばらに（同じ単元が 続かないように）。同じ単元の 出し方は（いちばん上・エラーハンター）を 交互に。
 */
export function makeGodDeck(
  stage: number,
  acc: Record<string, number> = {},
  cycles = 3,
  rng: () => number = Math.random,
): GodProblem[] {
  const us = godUnitsOfStage(stage);
  const weak = new Set(godWeakUnits(stage, acc));
  const turn: Record<string, number> = {};
  for (const u of us) turn[u.unit] = Math.floor(rng() * u.entries.length);
  const out: GodProblem[] = [];
  let prev: string | null = null;
  for (let c = 0; c < cycles; c++) {
    const names = [...us.map(u => u.unit), ...us.filter(u => weak.has(u.unit)).map(u => u.unit)];
    // ばらばらに ならべる。同じ単元が つづかないように（前の まわりの さいごとも）ならびなおす
    const shuffle = () => { for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; } };
    const bad = () => names.some((n, i) => n === (i === 0 ? prev : names[i - 1]));
    shuffle();
    for (let t = 0; t < 200 && bad(); t++) shuffle();
    for (const name of names) {
      const u = us.find(x => x.unit === name)!;
      const e = u.entries[turn[name]++ % u.entries.length];
      out.push(godProblemOf(e));
    }
    prev = names[names.length - 1];
  }
  return out;
}
