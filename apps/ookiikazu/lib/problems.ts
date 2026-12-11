// このファイルは単元アプリ syo4-ookiikazunosikumi の src/lib/problems.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 「大きい数のしくみ」（小4）の 問題ジェネレーター集（答え方が「選ぶ」「数を入れる」の もの）。
 * 位取り表・数直線に 置いたり、カードや 筆算の ますに 入れる 問題は problemsSpecial.ts。
 *
 * - yomi     : 読み・書き（万→億→兆。0のある数・4けた区切り）
 * - shikumi  : 数のしくみ（何の位・いくつ分・合わせた数・いろいろな見方・説明を選ぶ）
 * - suuchoku : 数直線（目もりを読む・1目もりの大きさ）
 * - bai      : 10倍・100倍・1000倍・10分の1
 * - kurabe   : 不等号（けた数がちがう／同じ）
 * - keisan   : 億・兆の たし算ひき算・○万×○・文章題
 *
 * どのジェネレーターも 純粋（画面を 読まない）。scripts/verify-problems.ts が 全レベルを 1万回ずつ 作って 確かめる。
 */
import { MISS } from './missTypes';
import { PLACE_NAMES, MAX_N, digitAt, fmtJP, groupDigits, toKanjiReading, unitName } from './jpnum';

export const rnd = (min: number, max: number): number => Math.floor(Math.random() * (max - min + 1)) + min;
export const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;
export function shuffle<T>(a: readonly T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j]!, b[i]!];
  }
  return b;
}

/* ===================== 共通の型 ===================== */

export interface Diag { type: string; msg: string }

/** 問題に 添える 図 */
export type Fig =
  /** 位取り表。rows は 入れる 数（null は からっぽ）。mark は 色を つける 位（0=一の位） */
  | { t: 'table'; rows: (number | null)[]; groups: number; mark?: number }
  /** 10倍・10分の1 で 数字の 位が ずれる ようす（from → to） */
  | { t: 'shift'; from: number; to: number; groups: number }
  /** 数直線。left から 10目もり（1目もり tick）。labelAt の 目もりに 数を 書く。arrow の 目もりに ↓ */
  | { t: 'line'; left: number; tick: number; labelAt: number[]; arrow?: number };

export interface QProblem {
  level: string;
  kind: 'choice' | 'num';
  /** 問題文（答えを 含まない） */
  text: string;
  /** 大きく 出す 数・式 */
  big?: string;
  fig?: Fig;
  /** 正解の あとに 見せる 図（位が ずれる ようす など） */
  after?: Fig;
  choices?: string[];
  answerIndex?: number;
  /** 選択肢ごとの まちがいの 型（正解の 位置は null） */
  choiceDiag?: (Diag | null)[];
  answer?: number;
  /** 答えの うしろに 出す ことば（億・こ・倍・人 など） */
  unit?: string;
  /** まちがえた 数の 答えを 診断する（正解を 入れると null） */
  diagnose?: (v: number) => Diag | null;
  hints: [string, string, string];
  explain: string;
  /** けいさんらんを 出すか（暗算では 厳しい 計算が ある 画面だけ） */
  scratch?: boolean;
}

export const groupsFor = (...ns: number[]): number => Math.max(2, Math.ceil(Math.max(...ns.map((n) => String(n).length)) / 4));

/* ===================== 数の 診断（数字を 入れる 問題の 共通） ===================== */

/** 数字の 並びで 診断する。0の 数・4けた区切り・単位の とりちがえ（万↔億）。 */
export function diagDigits(answer: number, v: number): Diag | null {
  if (v === answer) return null;
  const sa = String(answer);
  const sv = String(v);
  const za = sa.replace(/0/g, '');
  const zv = sv.replace(/0/g, '');
  if (za === zv) {
    if (sv.length < sa.length) return { type: MISS.zeroDropped, msg: '0の 数が たりないよ。0の 位にも 0を 書こう。右から 4けたごとに 区切って たしかめよう。' };
    if (sv.length > sa.length) return { type: MISS.zeroTooMany, msg: '0が 多すぎるよ。4けたごとに 区切って、0の 数を かぞえなおそう。' };
    return { type: MISS.groupShift, msg: '0の 場所が ちがうよ。右から 4けたごとに 区切って、「万」「億」「兆」の 前後を たしかめよう。' };
  }
  if (v === answer * 10000 || v * 10000 === answer) return { type: MISS.unitMix, msg: '万と 億（億と 兆）を とりちがえて いないかな。4けた上がるごとに 新しい 単位に なるよ。' };
  return null;
}

/** 診断の 型で 「その他」に ならないよう 補う */
export const diagOrOther = (d: Diag | null): Diag => d ?? { type: MISS.other, msg: '' };

/* ===================== よみかき ===================== */

/** 4けたの まとまりを ng 個 つなげた 数（0を ふくむ）。いちばん上の まとまりは 4兆の位でも 999までに おさえる */
export function randGroups(ng: 2 | 3 | 4): number {
  let n = 0;
  for (let gi = ng - 1; gi >= 0; gi--) {
    let g: number;
    if (gi === ng - 1) {
      const len = rnd(1, ng === 4 ? 3 : 4);
      let s = String(rnd(1, 9));
      for (let i = 1; i < len; i++) s += Math.random() < 0.38 ? '0' : String(rnd(1, 9));
      g = Number(s);
    } else if (Math.random() < 0.2) {
      g = 0;
    } else {
      let s = '';
      for (let i = 0; i < 4; i++) s += Math.random() < 0.38 ? '0' : String(rnd(1, 9));
      g = Number(s);
      if (g === 0) g = rnd(1, 9) * 10 ** rnd(0, 3);
    }
    n += g * 10 ** (4 * gi);
  }
  return n;
}

/** 読みの まちがい（ぬかし・0が多い・4けた区切りのずれ・単位のとりちがえ・数字の ならびかえ） */
export function wrongReadings(n: number): { value: number; diag: Diag }[] {
  const s = String(n);
  const cand: { value: number; diag: Diag }[] = [];
  const zeroIdx = [...s].map((c, i) => (c === '0' ? i : -1)).filter((i) => i >= 0);
  if (zeroIdx.length > 0) {
    const i = pick(zeroIdx);
    cand.push({ value: Number(s.slice(0, i) + s.slice(i + 1)), diag: { type: MISS.zeroDropped, msg: '0の 位を とばして 読んで いないかな。0の 位も 1けたと 数えよう。' } });
  }
  if (n * 10 <= MAX_N) cand.push({ value: n * 10, diag: { type: MISS.zeroTooMany, msg: '0が 1つ 多いよ。数字を 右から 4けたごとに 区切って 読もう。' } });
  if (s.length > 4) {
    const hi = s.slice(0, s.length - 3);
    const lo = s.slice(s.length - 3);
    cand.push({ value: Number(hi) * 10000 + Number(lo), diag: { type: MISS.groupShift, msg: '区切りが ずれて いるよ。右から 4けたごとに 区切ってから 読もう（3けたでは ないよ）。' } });
  }
  if (n * 10000 <= MAX_N) cand.push({ value: n * 10000, diag: { type: MISS.unitMix, msg: '単位を まちがえて いるよ。4けた 区切るごとに 万・億・兆と ふえるよ。' } });
  else if (n % 10000 === 0) cand.push({ value: n / 10000, diag: { type: MISS.unitMix, msg: '単位を まちがえて いるよ。4けた 区切るごとに 万・億・兆と ふえるよ。' } });
  const ds = [...s];
  const sw = [...Array(ds.length - 1).keys()].filter((i) => ds[i] !== ds[i + 1] && !(i === 0 && ds[i + 1] === '0'));
  if (sw.length > 0) {
    const i = pick(sw);
    [ds[i], ds[i + 1]] = [ds[i + 1]!, ds[i]!];
    cand.push({ value: Number(ds.join('')), diag: { type: MISS.place1, msg: '数字の 並びが ちがうよ。位取り表に 1つずつ 入れて たしかめよう。' } });
  }
  const out: { value: number; diag: Diag }[] = [];
  for (const c of shuffle(cand)) {
    if (c.value !== n && c.value > 0 && !out.some((o) => o.value === c.value)) out.push(c);
    if (out.length === 3) break;
  }
  let guard = 0;
  while (out.length < 3 && guard++ < 50) {
    const v = n + pick([-1, 1]) * 10 ** rnd(0, Math.max(0, s.length - 2));
    if (v > 0 && v !== n && !out.some((o) => o.value === v)) out.push({ value: v, diag: { type: MISS.other, msg: '位取り表に 入れて、4けたごとに 読みなおそう。' } });
  }
  return out;
}

const YOMI_NG: Record<string, 2 | 3 | 4> = { 'yomi-man': 2, 'yomi-oku': 3, 'yomi-chou': 4 };
const YOMI_UNIT: Record<string, string> = { 'yomi-man': '万', 'yomi-oku': '億', 'yomi-chou': '兆' };

function genYomi(level: string): QProblem {
  const ng = YOMI_NG[level]!;
  const n = randGroups(ng);
  const groups = ng;
  const unit = YOMI_UNIT[level]!;
  const reading = toKanjiReading(n);
  const topSuffix = unit;
  const hints = (kind: 'read' | 'write'): [string, string, string] => kind === 'read'
    ? [
        '右から 4けたごとに 区切って、位取り表に 入れて みよう。',
        `4けたの まとまりの うしろに「万」「億」「兆」を つけて 読むよ。0の 位は 読まないで とばすよ。`,
        `いちばん 左の まとまりは「${String(n).slice(0, ((String(n).length - 1) % 4) + 1)}${topSuffix}」だね。つぎの まとまりへ 進もう。`,
      ]
    : [
        '「兆」「億」「万」で 区切って、位取り表に まとまりごとに 書いて みよう。',
        '読まなかった 位（0の 位）には 0を 書くよ。4けたの まとまりを そろえよう。',
        `いちばん 左の まとまりは「${reading.match(new RegExp(`^.*?${topSuffix}`))?.[0] ?? reading}」だよ。そのあとを 4けたずつ 書こう。`,
      ];
  if (Math.random() < 0.5) {
    const wrong = wrongReadings(n);
    const items = shuffle([{ text: reading, diag: null as Diag | null }, ...wrong.map((w) => ({ text: toKanjiReading(w.value), diag: w.diag as Diag | null }))]);
    return {
      level, kind: 'choice',
      text: 'この 数は どう 読みますか。', big: String(n),
      fig: { t: 'table', rows: [n], groups },
      choices: items.map((x) => x.text),
      answerIndex: items.findIndex((x) => x.diag === null),
      choiceDiag: items.map((x) => x.diag),
      hints: hints('read'),
      explain: `${n} は 右から 4けたごとに 区切って「${reading}」と 読むよ。`,
    };
  }
  return {
    level, kind: 'num',
    text: '次の 数を 数字で 書きましょう。', big: reading,
    fig: { t: 'table', rows: [null], groups },
    answer: n,
    diagnose: (v) => diagDigits(n, v),
    hints: hints('write'),
    explain: `「${reading}」は ${n} と 書くよ。読まない 位には 0を 書くんだね。`,
  };
}

const WORD_PEOPLE = ['ある 県の 人口', 'ある 市の 人口', 'ある 町の 人口', 'ある スタジアムの 1年間の 来場者数'];
const WORD_MONEY = ['ある 国の 1年の 予算', 'ある 会社の 売り上げ', 'ある 県の 1年の 予算'];

function genYomiWord(level: string): QProblem {
  if (Math.random() < 0.55) {
    // 人の 数：1万〜数億（万の まとまりで 切れる）
    const big = Math.random() < 0.5;
    const m = big ? rnd(1, 12) * 10 ** 8 + (Math.random() < 0.7 ? rnd(1, 9999) * 10 ** 4 : 0) : rnd(1, 9999) * 10 ** 4;
    const noun = big ? pick(['ある 国の 人口', 'ある 国の 1年間の 外国からの 旅行者数']) : pick(['ある 県の 人口', 'ある 市の 人口', 'ある テーマパークの 1年間の 来場者数']);
    return {
      level, kind: 'num',
      text: `${noun}は 約 ${fmtJP(m)}人 です。数字で 書くと 何人ですか。`,
      fig: { t: 'table', rows: [null], groups: groupsFor(m) },
      answer: m, unit: '人', diagnose: (v) => diagDigits(m, v),
      hints: ['「億」「万」の まとまりを 4けたずつ 位取り表に 書こう。', '「億」「万」の 数が ない 位には 0を 書くよ。', `全部で ${String(m).length}けたの 数に なるよ。`],
      explain: `${fmtJP(m)}人は ${m}人 だね。0の 位も わすれずに 書けたかな。`,
    };
  }
  // お金：億〜数百兆円
  const tri = Math.random() < 0.5;
  const v = tri ? rnd(10, 999) * 10 ** 12 + (Math.random() < 0.6 ? rnd(1, 9999) * 10 ** 8 : 0) : rnd(1, 9999) * 10 ** 8 + (Math.random() < 0.5 ? rnd(1, 9999) * 10 ** 4 : 0);
  const noun = pick(['ある 国の 1年の 予算', 'ある 会社の 1年の 売り上げ', 'ある 県の 1年の 予算']);
  return {
    level, kind: 'num',
    text: `${noun}は 約 ${fmtJP(v)}円 です。数字で 書くと 何円ですか。`,
    fig: { t: 'table', rows: [null], groups: groupsFor(v) },
    answer: v, unit: '円', diagnose: (x) => diagDigits(v, x),
    hints: ['「兆」「億」「万」の まとまりを 4けたずつ 位取り表に 書こう。', '数が ない まとまりや 位には 0を 書くよ。', `全部で ${String(v).length}けたの 数に なるよ。`],
    explain: `${fmtJP(v)}円は ${v}円 だね。`,
  };
}

/* ===================== 数のしくみ ===================== */

const POS_CHOICES = (p: number): { choices: string[]; idx: number; diags: (Diag | null)[] } => {
  // 答えの 位の となり・4けたずれの 位を まぎれさせる
  const cand = [p - 1, p + 1, p - 4, p + 4, p - 2, p + 2].filter((x) => x >= 0 && x < PLACE_NAMES.length && x !== p);
  const picked = shuffle(cand).slice(0, 3);
  const items = shuffle([p, ...picked]);
  return {
    choices: items.map((x) => PLACE_NAMES[x]!),
    idx: items.indexOf(p),
    diags: items.map((x) => (x === p ? null : { type: Math.abs(x - p) === 4 ? MISS.groupShift : MISS.place1, msg: Math.abs(x - p) === 4 ? '4けた 区切りを 見ちがえて いないかな。右から 4けたごとに 新しい 単位に なるよ。' : '位を 1つ ずらして 数えて いないかな。右から 順に 数えなおそう。' })),
  };
};

function genShikumiPlace(level: string): QProblem {
  const ng = rnd(2, 4) as 2 | 3 | 4;
  const n = randGroups(ng);
  const len = String(n).length;
  if (Math.random() < 0.5) {
    const p = rnd(0, len - 1);
    const d = digitAt(n, p);
    return {
      level, kind: 'num',
      text: `${PLACE_NAMES[p]}の 数字は 何ですか。`, big: String(n),
      fig: { t: 'table', rows: [n], groups: groupsFor(n) },
      answer: d,
      diagnose: (v) => (v !== d && (v === digitAt(n, p - 1) || v === digitAt(n, p + 1)) ? { type: MISS.place1, msg: `となりの 位の 数字を 見ているよ。${PLACE_NAMES[p]}は 右から ${p + 1}番目だよ。` } : null),
      hints: ['位取り表に 入れて、右から 数えよう。', `${PLACE_NAMES[p]}は、右から ${p + 1}番目の 位だよ。`, '0の 位も 1つの 位だよ。とばさずに 数えよう。'],
      explain: `${PLACE_NAMES[p]}の 数字は ${d} だね。`,
    };
  }
  const p = rnd(0, len - 1);
  const pc = POS_CHOICES(p);
  return {
    level, kind: 'choice',
    text: '色の ついた 数字は、何の位の 数字ですか。', big: String(n),
    fig: { t: 'table', rows: [n], groups: groupsFor(n), mark: p },
    choices: pc.choices, answerIndex: pc.idx, choiceDiag: pc.diags,
    hints: ['色の ついた 数字は、右から 何番目か かぞえよう。', '右から 4けたごとに「千・百・十・一」と 数えて、その 上の「万・億・兆」を 見よう。', `右から ${p + 1}番目の 位だよ。`],
    explain: `色の ついた 数字は ${PLACE_NAMES[p]}の 数字だよ。`,
  };
}

const UNIT_POWERS = [4, 5, 6, 7, 8, 9, 10, 11, 12]; // 1万 … 1兆

function genShikumiSum(level: string): QProblem {
  const k = rnd(3, 5);
  const ps = shuffle(UNIT_POWERS).slice(0, k).sort((a, b) => b - a);
  const parts = ps.map((p) => ({ p, c: rnd(1, 9) }));
  const n = parts.reduce((a, x) => a + x.c * 10 ** x.p, 0);
  const text = `${parts.map((x) => `${unitName(x.p)}を ${x.c}こ`).join('、')} 合わせた 数は いくつですか。`;
  return {
    level, kind: 'num', text,
    fig: { t: 'table', rows: [null], groups: groupsFor(n) },
    answer: n,
    diagnose: (v) => diagDigits(n, v),
    hints: ['それぞれの 位に 数字を 書いて、位取り表に 入れよう。', '何も 入らない 位には 0を 書くよ。', `いちばん 大きい 位は ${PLACE_NAMES[ps[0]!]}だよ。`],
    explain: `${parts.map((x) => `${unitName(x.p)}が ${x.c}こ`).join('、')}で、${n} に なるよ。`,
  };
}

const diagCountMix = (m: number, v: number): Diag | null => {
  if (v === m) return null;
  if (v === m * 10 || v === m * 100 || v === m * 1000 || (m % 10 === 0 && (v === m / 10 || v === m / 100)) || v * 10 === m || v * 100 === m || v * 1000 === m) {
    return { type: MISS.countMix, msg: '10こ・100こ・1000こを とりちがえて いるよ。0の 数を かぞえなおそう。' };
  }
  return null;
};

function genShikumiCollect(level: string): QProblem {
  const c = pick([4, 5, 6, 7, 8, 9, 10, 11]);
  const m = Math.random() < 0.25 ? rnd(100, 999) : rnd(2, 99);
  const n = m * 10 ** c;
  return {
    level, kind: 'num',
    text: `${fmtJP(n)}は、${unitName(c)}を 何こ 集めた 数ですか。`,
    fig: { t: 'table', rows: [n], groups: groupsFor(n), mark: c },
    answer: m, unit: 'こ', diagnose: (v) => diagCountMix(m, v),
    hints: [`${unitName(c)}が 1こ分の 位は、位取り表の 色の ついた 位だよ。`, `${fmtJP(n)}の うち、${unitName(c)}の 位より 左の 数字が「何こ」を あらわすよ。`, `${unitName(c)}の 位より 右は ぜんぶ 0 だね。`],
    explain: `${fmtJP(n)}は ${unitName(c)}を ${m}こ 集めた 数だよ。`,
  };
}

function genShikumiView(level: string): QProblem {
  const b = rnd(5, 12);
  const c = rnd(3, b - 1);
  const k = 10 ** (b - c);
  const U = unitName(b), V = unitName(c);
  const t = pick([1, 2, 3, 4]);
  if (t === 4) {
    const m = pick([10, 100, 1000, 10000].filter((x) => x * 10 ** c <= MAX_N));
    const n = m * 10 ** c;
    return {
      level, kind: 'num', text: `${V}を ${m}こ 集めた 数は いくつですか。`,
      fig: { t: 'table', rows: [null], groups: groupsFor(n) },
      answer: n, diagnose: (v) => diagDigits(n, v),
      hints: [`${V}の 10こ分で 1つ 上の 位に なるよ。`, `${V}は 1の 後ろに 0が ${c}こ 続く 数だよ。`, `${m}こ だから、0が ${String(m).length - 1}こ 増えるよ。`],
      explain: `${V}を ${m}こ 集めると ${fmtJP(n)}（${n}）に なるよ。`,
    };
  }
  const texts: [string, string, string][] = [
    [`${U}は、${V}の 何こ分 ですか。`, 'こ分', `${U}は ${V}を ${k}こ 集めた 数だよ。`],
    [`${U}は、${V}の 何倍 ですか。`, '倍', `${U}は ${V}の ${k}倍だよ。`],
    [`${V}を 何こ 集めると、${U}に なりますか。`, 'こ', `${V}を ${k}こ 集めると ${U}だよ。`],
  ];
  const [text, unit, ex] = texts[t - 1]!;
  return {
    level, kind: 'num', text,
    fig: { t: 'table', rows: [10 ** c, 10 ** b], groups: groupsFor(10 ** b), mark: c },
    answer: k, unit, diagnose: (v) => diagCountMix(k, v),
    hints: ['2つの 数を 位取り表に 書いて くらべよう。', `1の 位置が ${b - c}けた ちがうよ。`, `${V}の あとに 0を ${b - c}こ つけると ${U}だね。`],
    explain: ex,
  };
}

const NAMES_PLACE = ['A県', 'B市', 'C町', 'D県', 'E市'];
function genShikumiWord(level: string): QProblem {
  const t = rnd(1, 3);
  if (t === 1) {
    const m = rnd(100, 999);
    const noun = pick(['人口', '来場者数']);
    const n = m * 10000;
    return {
      level, kind: 'num', text: `${pick(NAMES_PLACE)}の ${noun}は、1万人を ${m}こ 集めた 数 でした。${noun}は 何人ですか。`,
      fig: { t: 'table', rows: [null], groups: groupsFor(n) },
      answer: n, unit: '人', diagnose: (v) => diagDigits(n, v),
      hints: ['1万人は 1の 後ろに 0が 4こ 続く 数だよ。', '1万人が ふえるごとに 万の 位から 数えて いこう。', `${m}こ なので、万の 位より 左に ${m}が 入るよ。`],
      explain: `1万人を ${m}こ 集めると ${n}人だね。`,
    };
  }
  if (t === 2) {
    const c = pick([8, 7, 9]);
    const m = rnd(12, 480);
    const n = m * 10 ** c;
    const noun = pick(['予算', '売り上げ']);
    return {
      level, kind: 'num', text: `${pick(NAMES_PLACE)}の ${noun}は ${fmtJP(n)}円 です。${unitName(c)}円の 何こ分 ですか。`,
      fig: { t: 'table', rows: [n], groups: groupsFor(n), mark: c },
      answer: m, unit: 'こ分', diagnose: (v) => diagCountMix(m, v),
      hints: [`${unitName(c)}円の 位に 色が ついているよ。`, `${unitName(c)}円が 1こ分の 位より 左の 数が「何こ分」だよ。`, '0が 何こ 続くかを たしかめよう。'],
      explain: `${fmtJP(n)}円は ${unitName(c)}円の ${m}こ分だね。`,
    };
  }
  const x = rnd(2, 99);
  const k = pick([10, 100]);
  const base = x * 10 ** pick([4, 5, 6]);
  const n = base * k;
  return {
    level, kind: 'num', text: `${pick(NAMES_PLACE)}の 人口は ${fmtJP(base)}人 です。${pick(NAMES_PLACE)}の 人口は、それの ${k}倍 でした。何人ですか。`,
    fig: { t: 'table', rows: [base], groups: groupsFor(n) },
    answer: n, unit: '人', diagnose: (v) => diagDigits(n, v),
    hints: [`${k}倍に すると、数字の 位が ${String(k).length - 1}つ 左へ ずれるよ。`, '位取り表で 数字を 左へ ずらして みよう。', `右に あいた 位には 0が ${String(k).length - 1}こ 入るよ。`],
    explain: `${fmtJP(base)}の ${k}倍は ${fmtJP(n)}（${n}）だね。`,
  };
}

/* ---------- 説明を えらぶ ---------- */

const STATIC_TRUE = [
  '右から 4けたごとに 区切ると、数を 読みやすい。',
  '10倍すると、どの 数字も 1つ 左の 位に うつる。',
  '10分の1に すると、どの 数字も 1つ 右の 位に うつる。',
  '数直線では、右に 行くほど 数は 大きく なる。',
  '0を 先頭に 置いた 数は、ふつうは つくれない。',
  '位取り表で、0の 位にも 0を 書く。',
  '億の 次に 大きい 位の 単位は 兆だ。',
  '同じ けた数の 数は、上の 位から 順に くらべる。',
];
const STATIC_FALSE = [
  '10倍すると、どの 数字も 1つ 右の 位に うつる。',
  '10分の1に すると、どの 数字も 1つ 左の 位に うつる。',
  '数字の 先頭が 大きい 数が いつも 大きい 数だ。',
  '位取り表では、0の 位は 空けて おいても よい。',
  '右から 3けたごとに 区切ると、万・億・兆の 単位に なる。',
  '10倍すると、0が 2こ ふえる。',
  '1つの 位に 入る 数字は 0から 10までだ。',
  'けた数が 多い 数は、先頭の 数字が 小さくても 小さい 数だ。',
];

function genShikumiExplain(level: string): QProblem {
  if (Math.random() < 0.5) {
    const b = rnd(5, 12);
    const c = rnd(3, b - 1);
    const k = 10 ** (b - c);
    const U = unitName(b), V = unitName(c);
    const fmtK = (x: number) => String(x);
    const form = rnd(1, 2);
    const mk = (x: number) => (form === 1 ? `${U}は ${V}の ${fmtK(x)}こ分 だ。` : `${V}を ${fmtK(x)}倍 すると ${U}に なる。`);
    const wrongs = shuffle([k * 10, k * 100, k / 10, k / 100].filter((x) => x >= 2 && x !== k && Number.isInteger(x))).slice(0, 2);
    while (wrongs.length < 2) wrongs.push(k * 1000 * (wrongs.length + 1));
    const items = shuffle([{ t: mk(k), ok: true }, ...wrongs.map((x) => ({ t: mk(x), ok: false }))]);
    return {
      level, kind: 'choice', text: '正しい 説明は どれですか。',
      fig: { t: 'table', rows: [10 ** c, 10 ** b], groups: groupsFor(10 ** b) },
      choices: items.map((x) => x.t), answerIndex: items.findIndex((x) => x.ok),
      choiceDiag: items.map((x) => (x.ok ? null : { type: MISS.countMix, msg: '10こ・100こ・1000こを とりちがえて いるよ。位取り表で 0の 数を くらべよう。' })),
      hints: ['位取り表に 2つの 数を 書いて くらべよう。', `0の 数が 何こ ちがうかを 数えよう。`, `${b - c}けた ちがうと、10の ${b - c}回分（${k}）だね。`],
      explain: `正しい 説明は「${mk(k)}」だよ。`,
    };
  }
  const t = pick(STATIC_TRUE);
  const fs = shuffle(STATIC_FALSE.filter((f) => !(STATIC_TRUE.includes(f)))).slice(0, 2);
  const items = shuffle([{ t, ok: true }, ...fs.map((f) => ({ t: f, ok: false }))]);
  return {
    level, kind: 'choice', text: '正しい 説明は どれですか。',
    choices: items.map((x) => x.t), answerIndex: items.findIndex((x) => x.ok),
    choiceDiag: items.map((x) => (x.ok ? null : { type: MISS.other, msg: '位取り表に 数を 入れて、ほんとうに そうなるか たしかめよう。' })),
    hints: ['ちがうと 思う 説明から 先に たしかめよう。', '自分で 数を 1つ 決めて、位取り表に 入れて 考えよう。', '10倍・10分の1・位取り表の きまりを 思い出そう。'],
    explain: `正しい 説明は「${t}」だよ。`,
  };
}

/* ===================== 10倍・10分の1 ===================== */

function baiBase(): number {
  const x = pick([2, 3, 4, 5, 6, 7, 8, 9, 12, 25, 35, 48, 60, 75, 80, 36, 15, 64]);
  return x * 10 ** rnd(3, 9);
}
function diagBai(n: number, mult: number, ans: number, dir: 'up' | 'down') {
  return (v: number): Diag | null => {
    if (v === ans) return null;
    const rev = dir === 'up' ? n / mult : n * mult;
    if (v === rev) return { type: MISS.dirReverse, msg: dir === 'up' ? '位を 右へ ずらして しまったよ。10倍は 位が 左へ ずれるよ。' : '位を 左へ ずらして しまったよ。10分の1は 位が 右へ ずれるよ。' };
    if (v === ans * 10 || v * 10 === ans) return { type: MISS.zeroNumber, msg: '0の 数が 1つ ちがうよ。10倍は 0が 1つ、100倍は 2つ、1000倍は 3つ ふえるよ。' };
    return diagDigits(ans, v);
  };
}
const baiHints = (mult: number, dir: 'up' | 'down'): [string, string, string] => {
  const m = String(mult).length - 1;
  return dir === 'up'
    ? ['位取り表に 入れて、数字が どちらへ ずれるか 見よう。', `${mult}倍すると、数字は ${m}つ 左の 位に うつるよ。`, `右に あいた 位には 0を 入れて、0が ${m}こ ふえるよ。`]
    : ['位取り表に 入れて、数字が どちらへ ずれるか 見よう。', `${mult === 10 ? '10分の1' : `${mult}分の1`}に すると、数字は ${m}つ 右の 位に うつるよ。`, `0が ${m}こ へるよ。`];
};

function genBai(level: string): QProblem {
  if (level === 'bai-10') {
    const n = baiBase();
    const mult = pick([10, 100, 1000]);
    const ans = n * mult;
    return {
      level, kind: 'num', text: `${fmtJP(n)}を ${mult}倍 した 数は いくつですか。`,
      fig: { t: 'table', rows: [n], groups: groupsFor(ans) },
      after: { t: 'shift', from: n, to: ans, groups: groupsFor(ans) },
      answer: ans, diagnose: diagBai(n, mult, ans, 'up'), hints: baiHints(mult, 'up'),
      explain: `${mult}倍すると 数字が ${String(mult).length - 1}つ 左の 位に うつって、${fmtJP(ans)}（${ans}）に なるよ。`,
    };
  }
  if (level === 'bai-tenth') {
    const mult = pick([10, 100, 1000]);
    const ans = baiBase();
    const n = ans * mult;
    return {
      level, kind: 'num', text: `${fmtJP(n)}を ${mult === 10 ? '10分の1' : `${mult}分の1`}に した 数は いくつですか。`,
      fig: { t: 'table', rows: [n], groups: groupsFor(n) },
      after: { t: 'shift', from: n, to: ans, groups: groupsFor(n) },
      answer: ans, diagnose: diagBai(n, mult, ans, 'down'), hints: baiHints(mult, 'down'),
      explain: `${mult}分の1に すると 数字が ${String(mult).length - 1}つ 右の 位に うつって、${fmtJP(ans)}（${ans}）に なるよ。`,
    };
  }
  // bai-mix
  const t = rnd(1, 5);
  const mult = pick([10, 100, 1000]);
  const base = baiBase();
  const lab = mult === 10 ? '10分の1' : `${mult}分の1`;
  if (t === 1) {
    const n = base * mult;
    return {
      level, kind: 'num', text: `□を ${mult}倍 すると ${fmtJP(n)}に なります。□に 入る 数は いくつですか。`,
      fig: { t: 'table', rows: [n], groups: groupsFor(n) },
      answer: base, diagnose: diagBai(n, mult, base, 'down'),
      hints: ['□を 大きくした 結果が 見えて いるよ。もどす 向きを 考えよう。', `${mult}倍 すると 左へ ずれたから、もどすには 右へ ずらすよ。`, `0を ${String(mult).length - 1}こ へらして みよう。`],
      explain: `${mult}倍して ${fmtJP(n)}に なるのは、${fmtJP(base)}だね。`,
    };
  }
  if (t === 2) {
    const n = base;
    const ans = n * mult;
    return {
      level, kind: 'num', text: `□を ${lab}に すると ${fmtJP(n)}に なります。□に 入る 数は いくつですか。`,
      fig: { t: 'table', rows: [n], groups: groupsFor(ans) },
      answer: ans, diagnose: diagBai(n, mult, ans, 'up'),
      hints: ['□を 小さくした 結果が 見えて いるよ。もどす 向きを 考えよう。', `${lab}に すると 右へ ずれたから、もどすには 左へ ずらすよ。`, `0を ${String(mult).length - 1}こ ふやして みよう。`],
      explain: `${lab}に して ${fmtJP(n)}に なるのは、${fmtJP(ans)}だね。`,
    };
  }
  if (t === 3) {
    const small = base;
    const big = small * mult;
    return {
      level, kind: 'num', text: `${fmtJP(big)}は、${fmtJP(small)}の 何倍 ですか。`,
      fig: { t: 'table', rows: [small, big], groups: groupsFor(big) },
      answer: mult, unit: '倍', diagnose: (v) => diagCountMix(mult, v),
      hints: ['2つの 数を 位取り表に 書いて、数字が 何けた ずれたか 見よう。', `数字が 左へ ${String(mult).length - 1}つ ずれて いるよ。`, '1つ ずれる ごとに 10倍だね。'],
      explain: `${fmtJP(small)}の ${mult}倍が ${fmtJP(big)}だよ。`,
    };
  }
  if (t === 4) {
    const small = base;
    const big = small * mult;
    return {
      level, kind: 'num', text: `${fmtJP(small)}は、${fmtJP(big)}の 何分の1 ですか。□に 入る 数を 答えましょう。`,
      big: `□分の1`,
      fig: { t: 'table', rows: [big, small], groups: groupsFor(big) },
      answer: mult, diagnose: (v) => diagCountMix(mult, v),
      hints: ['2つの 数を 位取り表に 書いて、数字が 何けた ずれたか 見よう。', `数字が 右へ ${String(mult).length - 1}つ ずれて いるよ。`, '1つ ずれる ごとに 10分の1だね。'],
      explain: `${fmtJP(small)}は ${fmtJP(big)}の ${mult}分の1だよ。`,
    };
  }
  const a = pick([10, 100]);
  const b = pick([10, 100]);
  const n = base;
  const ans = a >= b ? n * (a / b) : n / (b / a);
  if (!Number.isInteger(ans) || ans === n) {
    const n2 = base;
    return {
      level, kind: 'num', text: `${fmtJP(n2)}を 100倍して、それを 10分の1に した 数は いくつですか。`,
      fig: { t: 'table', rows: [n2], groups: groupsFor(n2 * 100) },
      answer: n2 * 10, diagnose: (v) => diagDigits(n2 * 10, v),
      hints: ['順番に 1つずつ 考えよう。まず 100倍。', '100倍で 位が 2つ 左へ、10分の1で 1つ 右へ。', '合わせて 左へ 1つ ずれるよ。'],
      explain: `100倍して 10分の1に すると、合わせて 10倍だよ。${fmtJP(n2 * 10)}。`,
    };
  }
  return {
    level, kind: 'num', text: `${fmtJP(n)}を ${a}倍して、それを ${b === 10 ? '10分の1' : `${b}分の1`}に した 数は いくつですか。`,
    fig: { t: 'table', rows: [n], groups: groupsFor(Math.max(n, ans) * 10) },
    answer: ans, diagnose: (v) => diagDigits(ans, v),
    hints: ['順番に 1つずつ 考えよう。', `${a}倍で 位が ${String(a).length - 1}つ 左へ、${b === 10 ? '10分の1' : `${b}分の1`}で ${String(b).length - 1}つ 右へ。`, '左右の ずれを 合わせて 考えよう。'],
    explain: `${fmtJP(n)}を ${a}倍して ${b === 10 ? '10分の1' : `${b}分の1`}に すると ${fmtJP(ans)}だよ。`,
  };
}

function genBaiWord(level: string): QProblem {
  const t = rnd(1, 4);
  if (t === 1) {
    const x = pick([3, 5, 8, 12, 25]) * 10 ** pick([4, 5, 6]);
    const k = pick([10, 100]);
    const ans = x * k;
    return {
      level, kind: 'num', text: `ゆうたさんの 貯金は ${fmtJP(x)}円 です。お父さんの 貯金は、ゆうたさんの ${k}倍 です。お父さんの 貯金は 何円ですか。`,
      fig: { t: 'table', rows: [x], groups: groupsFor(ans) },
      after: { t: 'shift', from: x, to: ans, groups: groupsFor(ans) },
      answer: ans, unit: '円', diagnose: diagBai(x, k, ans, 'up'), hints: baiHints(k, 'up'),
      explain: `${k}倍すると 位が 左へ ずれて ${fmtJP(ans)}円だね。`,
    };
  }
  if (t === 2) {
    const p = pick([30, 40, 50, 60, 80, 120, 250, 500]) * 10 ** rnd(1, 3);
    const k = pick([100, 1000]);
    const ans = p * k;
    return {
      level, kind: 'num', text: `1こ ${p}円の おかしを ${k}こ 売りました。売り上げは 何円ですか。`,
      fig: { t: 'table', rows: [p], groups: groupsFor(ans) },
      after: { t: 'shift', from: p, to: ans, groups: groupsFor(ans) },
      answer: ans, unit: '円', diagnose: diagBai(p, k, ans, 'up'), hints: baiHints(k, 'up'),
      explain: `${p}円の ${k}倍で ${ans}円だね。`,
    };
  }
  if (t === 3) {
    const per = pick([3, 4, 5, 7, 8, 12, 25]) * 10 ** rnd(5, 8);
    const k = pick([10, 100]);
    const total = per * k;
    return {
      level, kind: 'num', text: `${fmtJP(total)}円を ${k}人で 同じ 金額ずつ 分けます。1人ぶんは 何円ですか。`,
      fig: { t: 'table', rows: [total], groups: groupsFor(total) },
      after: { t: 'shift', from: total, to: per, groups: groupsFor(total) },
      answer: per, unit: '円', diagnose: diagBai(total, k, per, 'down'), hints: baiHints(k, 'down'),
      explain: `${k}人で 分けると ${k === 10 ? '10分の1' : '100分の1'}。1人ぶんは ${fmtJP(per)}円だね。`,
    };
  }
  const small = pick([2, 3, 5, 6, 8, 9, 15, 24]) * 10 ** rnd(5, 7);
  const k = pick([10, 100]);
  const big = small * k;
  return {
    level, kind: 'num', text: `A市の 人口は ${fmtJP(big)}人 です。B町の 人口は、A市の ${k === 10 ? '10分の1' : '100分の1'}です。B町の 人口は 何人ですか。`,
    fig: { t: 'table', rows: [big], groups: groupsFor(big) },
    after: { t: 'shift', from: big, to: small, groups: groupsFor(big) },
    answer: small, unit: '人', diagnose: diagBai(big, k, small, 'down'), hints: baiHints(k, 'down'),
    explain: `${k === 10 ? '10分の1' : '100分の1'}に すると 位が 右へ ずれて ${fmtJP(small)}人だね。`,
  };
}

/* ===================== 数直線（読む・1目もり） ===================== */

/** 1目もりの 大きさ（1・2・5 × 10の何乗） */
export function pickTick(): number {
  return pick([1, 2, 5]) * 10 ** rnd(4, 11);
}

function diagLine(left: number, tick: number, j: number, right: number) {
  const ans = left + j * tick;
  return (v: number): Diag | null => {
    if (v === ans) return null;
    for (const t of [tick * 10, tick * 5, tick * 2, tick / 10, tick / 2, (right - left) / 5]) {
      if (t > 0 && Number.isInteger(t) && t !== tick && v === left + j * t) return { type: MISS.tickSize, msg: '1目もりの 大きさを まちがえて いるよ。左と 右の 数の ちがいを、目もりの 数（10）で わろう。' };
    }
    if (v === ans + tick || v === ans - tick) return { type: MISS.tickCount, msg: '目もりを 1つ かぞえまちがえて いるよ。左はしから 数えなおそう。' };
    return diagDigits(ans, v);
  };
}

function genSuuchoku(level: string): QProblem {
  const tick = pickTick();
  const left = rnd(1, 9) * tick * 10;
  const right = left + tick * 10;
  if (level === 'suuchoku-read') {
    const j = pick([1, 2, 3, 4, 6, 7, 8, 9]);
    const ans = left + j * tick;
    return {
      level, kind: 'num', text: `数直線の ↓の 目もりが あらわす 数は いくつですか。`,
      fig: { t: 'line', left, tick, labelAt: [0, 5, 10], arrow: j },
      answer: ans, diagnose: diagLine(left, tick, j, right),
      hints: ['左はしと 真ん中、右はしの 数を 見て、目もりの 数を かぞえよう。', `左の 数と 真ん中の 数の ちがいを 5で わると、1目もりの 大きさが わかるよ。`, `左はしから ${j}つ目の 目もりだよ。`],
      explain: `1目もりは ${fmtJP(tick)}。左はし ${fmtJP(left)}から ${j}目もり 進んで、${fmtJP(ans)}（${ans}）だね。`,
    };
  }
  // suuchoku-scale
  if (Math.random() < 0.5) {
    return {
      level, kind: 'num', text: `数直線の 左はしは ${fmtJP(left)}、右はしは ${fmtJP(right)}です。1目もりは いくつを あらわしますか。`,
      fig: { t: 'line', left, tick, labelAt: [0, 10] },
      answer: tick, diagnose: (v) => (v === tick ? null : v === (right - left) / 5 || v === (right - left) / 2 || v === right - left
        ? { type: MISS.tickSize, msg: '目もりの 数を まちがえて いないかな。左はしから 右はしまでの 目もりは 10こ だよ。' } : diagDigits(tick, v)),
      hints: ['左はしと 右はしの 数の ちがいを 求めよう。', '目もりの すきまは 10こ あるよ。ちがいを 10で わろう。', `ちがいは ${fmtJP(right - left)}だね。`],
      explain: `${fmtJP(right)} − ${fmtJP(left)} = ${fmtJP(right - left)}。10こに 分けるので、1目もりは ${fmtJP(tick)}（${tick}）だね。`,
    };
  }
  const j = pick([1, 2, 3, 4, 6, 7, 8, 9]);
  const ans = left + j * tick;
  return {
    level, kind: 'num', text: `数直線の 左はしは ${fmtJP(left)}、右はしは ${fmtJP(right)}です。↓の 目もりが あらわす 数は いくつですか。`,
    fig: { t: 'line', left, tick, labelAt: [0, 10], arrow: j },
    answer: ans, diagnose: diagLine(left, tick, j, right),
    hints: ['まず 1目もりの 大きさを 求めよう（目もりの 数は 10こ）。', `1目もりは ${fmtJP(right - left)}を 10で わった 数だよ。`, `左はしから ${j}つ目の 目もりだよ。`],
    explain: `1目もりは ${fmtJP(tick)}。${fmtJP(left)}から ${j}目もり 進んで ${fmtJP(ans)}（${ans}）だね。`,
  };
}

/* ===================== 数の大小 ===================== */

const SIGNS = ['＞', '＝', '＜'];
const signOf = (a: number, b: number) => (a > b ? '＞' : a < b ? '＜' : '＝');

function genKurabe(level: string): QProblem {
  let a: number, b: number;
  if (level === 'kurabe-sign') {
    // けた数が ちがう（先頭の数字だけ見ると まちがえる 組が 半分）
    const ld = rnd(7, 13);
    const sd = ld - rnd(1, 2);
    const mk = (len: number, first?: number) => {
      let s = String(first ?? rnd(1, 9));
      for (let i = 1; i < len; i++) s += Math.random() < 0.3 ? '0' : String(rnd(0, 9));
      return Number(s);
    };
    const trap = Math.random() < 0.5;
    b = mk(ld, trap ? rnd(1, 3) : undefined);
    a = mk(sd, trap ? rnd(5, 9) : undefined);
    if (Math.random() < 0.5) [a, b] = [b, a];
  } else {
    // けた数が 同じ。上から 何番目かで はじめて ちがう
    const len = rnd(7, 13);
    const common = rnd(1, Math.min(5, len - 2));
    let pre = String(rnd(1, 9));
    for (let i = 1; i < common; i++) pre += String(rnd(0, 9));
    let x = rnd(0, 9), y = rnd(0, 9);
    while (y === x) y = rnd(0, 9);
    const tail = (k: number) => { let s = ''; for (let i = 0; i < k; i++) s += Math.random() < 0.3 ? '0' : String(rnd(0, 9)); return s; };
    const rest = len - common - 1;
    a = Number(pre + x + tail(rest));
    b = Number(pre + y + tail(rest));
    if (Math.random() < 0.15) b = a;
  }
  if (a === b && level === 'kurabe-sign') b = a + 10 ** rnd(0, 3);
  const ans = signOf(a, b);
  const groups = groupsFor(a, b);
  const diffLen = String(a).length !== String(b).length;
  const choiceDiag = SIGNS.map((s): Diag | null => {
    if (s === ans) return null;
    if (s === '＝') return { type: MISS.sameThought, msg: '2つの 数は 同じでは ないよ。位取り表に 入れて、上の位から くらべよう。' };
    const firstRule = String(a)[0] !== String(b)[0] ? signOf(Number(String(a)[0]), Number(String(b)[0])) : null;
    if (diffLen && firstRule === s) return { type: MISS.leadingOnly, msg: '先頭の 数字だけで くらべて いないかな。まず けた数を くらべよう。けた数が 多い ほうが 大きいよ。' };
    if (diffLen) return { type: MISS.digitCount, msg: 'けた数を かぞえなおそう。けた数が 多い ほうが 大きい 数だよ。' };
    return { type: MISS.orderReverse, msg: '上の位から 順に くらべよう。はじめて 数字が ちがう 位で 大小が 決まるよ。' };
  });
  return {
    level, kind: 'choice',
    text: '2つの 数の 大小を、不等号で あらわしましょう。', big: `${a}　□　${b}`,
    fig: { t: 'table', rows: [a, b], groups },
    choices: SIGNS, answerIndex: SIGNS.indexOf(ans), choiceDiag,
    hints: ['2つの 数を 位取り表に 入れて、けた数を くらべよう。', 'けた数が 同じなら、上の位から 順に くらべるよ。', diffLen ? 'けた数が ちがうときは、けた数が 多い ほうが 大きいよ。' : 'はじめて 数字が ちがう 位に 注目しよう。'],
    explain: `${a} ${ans} ${b}。${diffLen ? 'けた数が ちがうので、けた数の 多い ほうが 大きいよ。' : '上の位から 順に くらべたんだね。'}`,
  };
}

/* ===================== 計算 ===================== */

const UNIT_SUFFIX: Record<string, number> = { 万: 4, 億: 8, 兆: 12 };

function genKeisanUnit(level: string): QProblem {
  const u = pick(['万', '億', '億', '兆']);
  const P = UNIT_SUFFIX[u]!;
  const add = Math.random() < 0.5;
  let a: number, b: number;
  if (u === '兆') { a = rnd(2, 99); b = rnd(1, 99); } else { a = rnd(2, 9999); b = rnd(1, 9999); }
  if (u !== '兆' && Math.random() < 0.6) { a = rnd(2, 99); b = rnd(1, 99); }
  if (!add && a <= b) [a, b] = [b + 1, a];
  const ans = add ? a + b : a - b;
  const A = a * 10 ** P, B = b * 10 ** P;
  return {
    level, kind: 'num', text: `${u}を 1つの まとまりと 見て 計算しましょう。`, big: `${a}${u} ${add ? '＋' : '−'} ${b}${u} ＝ □${u}`,
    fig: { t: 'table', rows: [A, B], groups: groupsFor(A, B, A + B) },
    answer: ans, unit: u,
    diagnose: (v) => (v === (add ? Math.abs(a - b) : a + b) ? { type: MISS.opMix, msg: add ? 'ひき算に なって いるよ。「合わせる」ときは たし算だよ。' : 'たし算に なって いるよ。「ちがい」を 求めるときは ひき算だよ。' } : null),
    hints: [`${u}が 何こ分かで 考えよう。`, `${a}こ ${add ? 'と' : 'から'} ${b}こ を ${add ? 'たす' : 'ひく'}と 考えるよ。`, `${a} ${add ? '＋' : '−'} ${b} の 計算を してから、あとに「${u}」を つけよう。`],
    explain: `${a}${u} ${add ? '＋' : '−'} ${b}${u} は、${a} ${add ? '＋' : '−'} ${b} ＝ ${ans} なので ${ans}${u} だよ。`,
  };
}

function genKeisanAddSub(level: string): QProblem {
  const t = rnd(1, 4);
  let text: string, ans: number, h: string, e: string, rows: number[];
  if (t === 1) {
    const a = rnd(2, 9), b = rnd(1000, Math.min(9999, a * 10000 - 1000));
    const A = a * 10 ** 12, B = b * 10 ** 8;
    ans = A - B;
    text = `${a}兆 − ${b}億`; rows = [A, B]; h = `${a}兆は ${a * 10000}億 と 同じだよ。`;
    e = `${a}兆は ${a * 10000}億。${a * 10000}億 − ${b}億 ＝ ${a * 10000 - b}億 なので ${fmtJP(ans)}。`;
  } else if (t === 2) {
    const a = rnd(1, 99), b = rnd(1, 9999);
    const A = a * 10 ** 8, B = b * 10 ** 4;
    ans = A + B;
    text = `${a}億 ＋ ${b}万`; rows = [A, B]; h = `${a}億は ${a * 10000}万 と 同じだよ。`;
    e = `${a}億 ＋ ${b}万 は ${fmtJP(ans)}。億と 万の まとまりを 位取り表に 書いても 同じだね。`;
  } else if (t === 3) {
    const a = rnd(1, 9), b = rnd(1, 9999), c = rnd(1, 9999);
    const A = a * 10 ** 12 + b * 10 ** 8, B = c * 10 ** 8;
    ans = A + B;
    text = `${a}兆${b}億 ＋ ${c}億`; rows = [A, B]; h = `億の まとまりどうしを 計算しよう（${b}億 ＋ ${c}億）。`;
    e = `${b}億 ＋ ${c}億 ＝ ${b + c}億。あわせて ${fmtJP(ans)}（${ans}）だね。`;
  } else {
    const a = rnd(2, 99), b = rnd(1, Math.min(9999, a * 10000 - 1));
    const A = a * 10 ** 8, B = b * 10 ** 4;
    ans = A - B;
    text = `${a}億 − ${b}万`; rows = [A, B]; h = `${a}億は ${a * 10000}万 と 同じだよ。`;
    e = `${a}億は ${a * 10000}万。${a * 10000}万 − ${b}万 ＝ ${a * 10000 - b}万 なので ${fmtJP(ans)}。`;
  }
  return {
    level, kind: 'num', text: '次の 計算の 答えを、数字で 書きましょう。', big: text, fig: { t: 'table', rows, groups: groupsFor(Math.max(...rows), ans) },
    answer: ans, diagnose: (v) => diagDigits(ans, v), scratch: true,
    hints: ['単位を そろえて 考えよう（億・万・兆）。', h, '計算が できたら、位取り表に 書いて 数字に しよう。'],
    explain: e,
  };
}

function genKeisanMul(level: string): QProblem {
  const u = pick(['万', '万', '億', '億', '兆']);
  const P = UNIT_SUFFIX[u]!;
  const a = u === '兆' ? rnd(1, 99) : rnd(2, 99);
  const b = rnd(2, 9);
  const base = a * 10 ** P;
  const ans = base * b;
  return {
    level, kind: 'num', text: '次の 計算の 答えを、数字で 書きましょう。', big: `${a}${u} × ${b}`,
    fig: { t: 'table', rows: [base], groups: groupsFor(ans) },
    answer: ans, diagnose: (v) => diagDigits(ans, v), scratch: true,
    hints: [`${a}${u}は ${a}が ${u}の まとまりと 同じだよ。`, `${a} × ${b} を 先に 計算して、あとに「${u}」を つけよう。`, `${a} × ${b} ＝ ${a * b} だね。「${u}」の あとは 0が ${P}こ だよ。`],
    explain: `${a} × ${b} ＝ ${a * b} だから、${a}${u} × ${b} ＝ ${fmtJP(ans)}（${ans}）だね。`,
  };
}

function genKeisanWord(level: string): QProblem {
  const t = rnd(1, 4);
  if (t === 1) {
    const x = rnd(3, 99), y = rnd(2, 99);
    const A = x * 10 ** 12 + rnd(1, 9) * 10 ** 11, B = y * 10 ** 11;
    return {
      level, kind: 'num', text: `A国の 予算は ${fmtJP(A)}円、B国の 予算は ${fmtJP(B)}円 です。合わせると 何円ですか。`,
      fig: { t: 'table', rows: [A, B], groups: groupsFor(A + B) },
      answer: A + B, unit: '円', diagnose: (v) => diagDigits(A + B, v), scratch: true,
      hints: ['「合わせる」ときの 式は たし算だよ。', '億の まとまりを 先に そろえて 計算しよう。', '位取り表で 位を そろえて 書くと かんたんだよ。'],
      explain: `${fmtJP(A)} ＋ ${fmtJP(B)} ＝ ${fmtJP(A + B)}。${A + B}円だね。`,
    };
  }
  if (t === 2) {
    const A = rnd(5, 99) * 10 ** 8 + rnd(1, 999) * 10 ** 4, B = rnd(1, 4) * 10 ** 8 + rnd(1, 999) * 10 ** 4;
    return {
      level, kind: 'num', text: `X市の 人口は ${fmtJP(A)}人、Y市の 人口は ${fmtJP(B)}人 です。X市の ほうが 何人 多いですか。`,
      fig: { t: 'table', rows: [A, B], groups: groupsFor(A) },
      answer: A - B, unit: '人', diagnose: (v) => (v === A + B ? { type: MISS.opMix, msg: '「ちがい」を 求めるときは ひき算だよ。' } : diagDigits(A - B, v)), scratch: true,
      hints: ['「何人 多い」ときの 式は ひき算だよ。', '大きい 人口から 小さい 人口を ひこう。', '位取り表で 位を そろえて 書くと かんたんだよ。'],
      explain: `${fmtJP(A)} − ${fmtJP(B)} ＝ ${fmtJP(A - B)}。${A - B}人だね。`,
    };
  }
  if (t === 3) {
    const x = rnd(12, 98), p = rnd(1, 3);
    const y = rnd(12, 98), q = rnd(1, 3);
    const price = x * 10 ** p, cnt = y * 10 ** q;
    return {
      level, kind: 'num', text: `1まい ${price}円の カードを ${cnt}まい 買います。代金は 何円ですか。`,
      fig: { t: 'table', rows: [null], groups: groupsFor(price * cnt) },
      answer: price * cnt, unit: '円', diagnose: (v) => diagDigits(price * cnt, v), scratch: true,
      hints: ['「1まいの ねだん × まい数」で 求めよう。', '0を のぞいた 数どうしを かけて、あとで 0を つけよう。', `${x} × ${y} の 答えに、0を ${p + q}こ つけるよ。`],
      explain: `${x} × ${y} ＝ ${x * y}。0を ${p + q}こ つけて ${price * cnt}円だね。`,
    };
  }
  const a = rnd(2, 99) * 10 ** rnd(4, 6), k = rnd(2, 9);
  return {
    level, kind: 'num', text: `P市の 人口は ${fmtJP(a)}人 です。Q市の 人口は、P市の ${k}倍 です。Q市の 人口は 何人ですか。`,
    fig: { t: 'table', rows: [a], groups: groupsFor(a * k) },
    answer: a * k, unit: '人', diagnose: (v) => diagDigits(a * k, v), scratch: true,
    hints: ['「○倍」は かけ算だよ。', '万（や 億）の まとまりを 先に 計算しよう。', `${k}倍に する 計算を して、位取り表に 書こう。`],
    explain: `${fmtJP(a)} × ${k} ＝ ${fmtJP(a * k)}。${a * k}人だね。`,
  };
}

/* ===================== 入口 ===================== */

export function generateQ(level: string): QProblem {
  switch (level) {
    case 'yomi-man': case 'yomi-oku': case 'yomi-chou': return genYomi(level);
    case 'yomi-word': return genYomiWord(level);
    case 'shikumi-place': return genShikumiPlace(level);
    case 'shikumi-sum': return genShikumiSum(level);
    case 'shikumi-collect': return genShikumiCollect(level);
    case 'shikumi-view': return genShikumiView(level);
    case 'shikumi-word': return genShikumiWord(level);
    case 'shikumi-explain': return genShikumiExplain(level);
    case 'suuchoku-read': case 'suuchoku-scale': return genSuuchoku(level);
    case 'bai-10': case 'bai-tenth': case 'bai-mix': return genBai(level);
    case 'bai-word': return genBaiWord(level);
    case 'kurabe-sign': case 'kurabe-sign2': return genKurabe(level);
    case 'keisan-unit': return genKeisanUnit(level);
    case 'keisan-addsub': return genKeisanAddSub(level);
    case 'keisan-mul': return genKeisanMul(level);
    case 'keisan-word': return genKeisanWord(level);
    default: throw new Error(`generateQ: ${level}`);
  }
}

export { groupDigits };
