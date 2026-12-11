// このファイルは単元アプリ syo4-ookiikazunosikumi の src/lib/errorHunter.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * エラーハンター（誤り例を 見つける・直す・理由を えらぶ）の 問題。
 * 大きい数で 定番の 系統的な まちがい（誤概念）を、ともだちの 答えとして 見せる:
 *   ① 空位の 0 ぬかし／② 4けた区切りの ずれ／③ 10こ・100こ・1000この とりちがえ／
 *   ④ 1目もりの 大きさの とりちがえ／⑤ 位を ずらす 向きが 逆／⑥ 先頭の 数字だけで くらべる／
 *   ⑦ 先頭に 0を おく／⑧ 0の 数の かぞえ まちがい／⑨ 部分積の 位を ずらさない
 */
import { Fig, groupsFor, pick, rnd, shuffle, randGroups, wrongReadings } from './problems';
import { fmtJP, toKanjiReading, unitName, MAX_N } from './jpnum';
import { maxNumber, minNumber } from './problemsSpecial';

export type EHKey = 'zero' | 'group' | 'count' | 'tick' | 'dir' | 'lead' | 'cardzero' | 'zeros' | 'shift';

export interface EHExample {
  key: EHKey;
  character: string;
  question: string;
  shownAnswer: string;
  isCorrect: boolean;
  fix:
    | { kind: 'num'; answer: number; prompt: string }
    | { kind: 'choice'; choices: string[]; answerIndex: number; prompt: string };
  reasonOptions: string[];
  correctReasonIndex: number;
  explain: string;
  fixHint: string;
  fig?: Fig;
  scratch: boolean;
}

const CHARS = ['ゆうた', 'みさき', 'そうた', 'ひなた', 'あおい', 'けんと'];

const REASONS: Record<EHKey, string> = {
  zero: '読まない 位にも 0を 書かなければ ならないのに、0を ぬかして しまった。',
  group: '右から 4けたごとに 区切らず、3けたごとに 区切って 読んでしまった。',
  count: '10こ・100こ・1000この どれかを 数えまちがえて、0の 数が ちがって しまった。',
  tick: '1目もりの 大きさを まちがえて 読んで しまった。',
  dir: '位を ずらす 向きが ぎゃくに なって しまった。',
  lead: '先頭の 数字だけを 見て くらべ、けた数を 見なかった。',
  cardzero: 'いちばん 左（先頭）に 0を おいて しまった。',
  zeros: '0の 数を かぞえまちがえて しまった。',
  shift: '部分積を 1つずつ 左に ずらさずに、たして しまった。',
};

function reasonsFor(key: EHKey): { options: string[]; correct: number } {
  const others = shuffle((Object.keys(REASONS) as EHKey[]).filter((k) => k !== key)).slice(0, 2).map((k) => REASONS[k]);
  const options = shuffle([REASONS[key], ...others]);
  return { options, correct: options.indexOf(REASONS[key]) };
}

const base = (key: EHKey, p: Omit<EHExample, 'key' | 'character' | 'reasonOptions' | 'correctReasonIndex'>): EHExample => {
  const r = reasonsFor(key);
  return { key, character: pick(CHARS), reasonOptions: r.options, correctReasonIndex: r.correct, ...p };
};

function withZero(): number {
  for (let g = 0; g < 100; g++) {
    const n = randGroups(pick([2, 3]));
    if (String(n).slice(1).includes('0')) return n;
  }
  return 30520000;
}

export function generateEH(): EHExample {
  const key = pick(['zero', 'group', 'count', 'tick', 'dir', 'lead', 'cardzero', 'zeros', 'shift'] as EHKey[]);
  const correct = Math.random() < 0.25;
  switch (key) {
    case 'zero': {
      const n = withZero();
      const s = String(n);
      const idx = [...s].map((c, i) => (c === '0' && i > 0 ? i : -1)).filter((i) => i >= 0);
      const at = pick(idx);
      const shown = correct ? n : Number(s.slice(0, at) + s.slice(at + 1));
      return base('zero', {
        question: `「${toKanjiReading(n)}」を 数字で 書きましょう。`, shownAnswer: String(shown), isCorrect: correct || shown === n,
        fix: { kind: 'num', answer: n, prompt: '正しい 数字を 書こう' },
        explain: `「${toKanjiReading(n)}」は ${n}。読まない 位にも 0を 書くよ。`,
        fixHint: '「兆」「億」「万」の まとまりを 4けたずつ 位取り表に 書いて みよう。読まない 位には 0を 書くよ。', scratch: false,
        fig: { t: 'table', rows: [null], groups: groupsFor(n) },
      });
    }
    case 'group': {
      const n = randGroups(pick([2, 3]));
      const wr = wrongReadings(n).find((w) => w.diag.type === '4けた区切りのずれ') ?? wrongReadings(n)[0]!;
      const shownText = correct ? toKanjiReading(n) : toKanjiReading(wr.value);
      const choices = shuffle([toKanjiReading(n), ...wrongReadings(n).map((w) => toKanjiReading(w.value))].filter((x, i, a) => a.indexOf(x) === i)).slice(0, 3);
      if (!choices.includes(toKanjiReading(n))) choices[0] = toKanjiReading(n);
      const fc = shuffle(choices);
      return base('group', {
        question: `${n} は どう 読みますか。`, shownAnswer: shownText, isCorrect: correct,
        fix: { kind: 'choice', choices: fc, answerIndex: fc.indexOf(toKanjiReading(n)), prompt: '正しい 読み方を えらぼう' },
        explain: `${n} は 右から 4けたごとに 区切って「${toKanjiReading(n)}」と 読むよ。`,
        fixHint: '右から 4けたごとに 区切って、「万」「億」「兆」を つけて 読もう。', scratch: false,
        fig: { t: 'table', rows: [n], groups: groupsFor(n) },
      });
    }
    case 'count': {
      const c = pick([5, 6, 7, 8, 9]);
      const m = rnd(2, 99);
      const n = m * 10 ** c;
      const shown = correct ? m : pick([m * 10, m * 100, m % 10 === 0 ? m / 10 : m * 10]);
      return base('count', {
        question: `${fmtJP(n)}は、${unitName(c)}を 何こ 集めた 数ですか。`, shownAnswer: `${shown}こ`, isCorrect: shown === m,
        fix: { kind: 'num', answer: m, prompt: '正しい こ数を 書こう' },
        explain: `${fmtJP(n)}は ${unitName(c)}を ${m}こ 集めた 数だよ。`,
        fixHint: `${unitName(c)}の 位から 左の 数字が「何こ」だよ。位取り表で たしかめよう。`, scratch: false,
        fig: { t: 'table', rows: [n], groups: groupsFor(n), mark: c },
      });
    }
    case 'tick': {
      const tick = pick([1, 2, 5]) * 10 ** rnd(4, 10);
      const left = rnd(1, 9) * tick * 10;
      const right = left + tick * 10;
      const j = pick([1, 2, 3, 4, 6, 7, 8, 9]);
      const ans = left + j * tick;
      const wrongTick = (right - left) / 5;
      const wrongVal = left + j * wrongTick;
      const shown = correct ? ans : wrongVal;
      return base('tick', {
        question: `数直線の 左はしは ${fmtJP(left)}、右はしは ${fmtJP(right)}です。↓の 数は いくつですか。`, shownAnswer: String(shown), isCorrect: shown === ans,
        fix: { kind: 'num', answer: ans, prompt: '正しい 数を 書こう' },
        explain: `1目もりは ${fmtJP(tick)}。${fmtJP(left)}から ${j}目もり 進んで ${ans} だね。`,
        fixHint: '左はしと 右はしの ちがいを、目もりの 数（10）で わって、1目もりを 求めよう。',
        fig: { t: 'line', left, tick, labelAt: [0, 10], arrow: j }, scratch: false,
      });
    }
    case 'dir': {
      const up = Math.random() < 0.5;
      const mult = pick([10, 100]);
      const small = pick([3, 4, 5, 7, 8, 12, 25]) * 10 ** rnd(4, 8);
      const big = small * mult;
      const lab = mult === 10 ? '10分の1' : `${mult}分の1`;
      if (up) {
        const shown = correct ? big : small / mult >= 1 && Number.isInteger(small / mult) ? small / mult : big / 10;
        return base('dir', {
          question: `${fmtJP(small)}を ${mult}倍 した 数は いくつですか。`, shownAnswer: String(shown), isCorrect: shown === big,
          fix: { kind: 'num', answer: big, prompt: '正しい 数を 書こう' },
          explain: `${mult}倍すると 数字が 左へ ずれて ${big} だよ。`,
          fixHint: '位取り表で、数字が 左へ 何けた ずれるか 考えよう。', scratch: false,
          fig: { t: 'table', rows: [small], groups: groupsFor(big) },
        });
      }
      const shown = correct ? small : big;
      return base('dir', {
        question: `${fmtJP(big)}を ${lab}に した 数は いくつですか。`, shownAnswer: String(shown), isCorrect: shown === small,
        fix: { kind: 'num', answer: small, prompt: '正しい 数を 書こう' },
        explain: `${lab}に すると 数字が 右へ ずれて ${small} だよ。`,
        fixHint: '位取り表で、数字が 右へ 何けた ずれるか 考えよう。', scratch: false,
        fig: { t: 'table', rows: [big], groups: groupsFor(big) },
      });
    }
    case 'lead': {
      const ld = rnd(7, 12);
      const mk = (len: number, first: number) => { let s = String(first); for (let i = 1; i < len; i++) s += String(rnd(0, 9)); return Number(s); };
      const bigger = mk(ld, rnd(1, 3));
      const smaller = mk(ld - 1, rnd(5, 9));
      const [a, b] = Math.random() < 0.5 ? [bigger, smaller] : [smaller, bigger];
      const ans = a > b ? '＞' : '＜';
      const shown = correct ? ans : (ans === '＞' ? '＜' : '＞');
      return base('lead', {
        question: `${a} と ${b} を くらべます。${a} □ ${b}`, shownAnswer: shown, isCorrect: shown === ans,
        fix: { kind: 'choice', choices: ['＞', '＜'], answerIndex: ans === '＞' ? 0 : 1, prompt: '正しい 不等号を えらぼう' },
        explain: `けた数が ちがうので、けた数が 多い ほうが 大きいよ。${a} ${ans} ${b}。`,
        fixHint: '先頭の 数字だけでは 決められないよ。まず けた数を くらべよう。', scratch: false,
        fig: { t: 'table', rows: [a, b], groups: groupsFor(a, b) },
      });
    }
    case 'cardzero': {
      const n = pick([8, 9, 10]);
      const cards = shuffle([0, ...shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, n - 1)]);
      const ans = minNumber(cards);
      const asc = [...cards].sort((x, y) => x - y).join('');
      const shown = correct ? String(ans) : asc;
      return base('cardzero', {
        question: `${n}まいの カード（${[...cards].sort((x, y) => x - y).join('・')}）を 1回ずつ つかって、いちばん 小さい ${n}けたの 数を つくりましょう。`,
        shownAnswer: shown, isCorrect: shown === String(ans),
        fix: { kind: 'num', answer: ans, prompt: '正しい 数を 書こう' },
        explain: `いちばん 左に 0は おけないので、0以外で いちばん 小さい 数字を 先頭に して ${ans} だよ。`,
        fixHint: '0は いちばん 左に おけないよ。0は 左から 2つ目に おこう。', scratch: false,
      });
    }
    case 'zeros': {
      const P = pick([8, 12, 4]);
      const u = P === 8 ? '億' : P === 12 ? '兆' : '万';
      const a = rnd(2, 9), b = rnd(2, 9);
      const ans = a * b * 10 ** P;
      const wrongZ = Math.random() < 0.5 ? ans / 10 : ans * 10;
      const shown = correct ? ans : wrongZ;
      return base('zeros', {
        question: `${a}${u} × ${b} の 答えを、数字で 書きましょう。`, shownAnswer: String(shown), isCorrect: shown === ans,
        fix: { kind: 'num', answer: ans, prompt: '正しい 数を 書こう' },
        explain: `${a} × ${b} ＝ ${a * b}。そのあとに「${u}」の 0を ${P}こ つけて ${ans} だよ。`,
        fixHint: `先に ${a} × ${b} を 計算して、「${u}」の 0の 数（${P}こ）を つけよう。`, scratch: true,
        fig: { t: 'table', rows: [a * 10 ** P], groups: groupsFor(ans) },
      });
    }
    case 'shift': {
      const a = rnd(102, 989);
      const d = [rnd(1, 9), rnd(1, 9), rnd(1, 9)];
      const b = d[2]! * 100 + d[1]! * 10 + d[0]!;
      const ans = a * b;
      const wrong = a * (d[0]! + d[1]! + d[2]!);
      const shown = correct || wrong === ans ? ans : wrong;
      return base('shift', {
        question: `${a} × ${b} の 筆算です。${a}×${d[0]}＝${a * d[0]}、${a}×${d[1]}＝${a * d[1]}、${a}×${d[2]}＝${a * d[2]}。これを たして 答えを 出しました。`,
        shownAnswer: String(shown), isCorrect: shown === ans,
        fix: { kind: 'num', answer: ans, prompt: '正しい 答えを 書こう' },
        explain: `十の位の 答えは 1つ、百の位の 答えは 2つ 左へ ずらして たすよ。${a} × ${b} ＝ ${ans}。`,
        fixHint: '十の位の かけ算の 答えは 1つ 左に、百の位の かけ算の 答えは 2つ 左に ずらして たそう。', scratch: true,
      });
    }
  }
}

/** 検証用：MAX_N を こえない */
export const EH_MAX = MAX_N;
export { maxNumber };
