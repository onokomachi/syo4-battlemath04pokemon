// このファイルは単元アプリ syo4-kakunoookisa の src/lib/errorHunter.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * エラーハンター（誤り例を 見つける・直す・理由を えらぶ）の 問題。
 * 角の 大きさで 定番の まちがい（誤概念）を、ともだちの 答えとして 見せる:
 *   ① 辺の 長さで 角の 大きさを くらべる／② 分度器の 内がわ・外がわの 読みちがい／
 *   ③ 0°の 線を 辺に あわせずに 読む／④ 180°より 大きい 角で 小さい ほうを 答える／
 *   ⑤ 向かい合う 角を 180°−○° と する／⑥ 三角じょうぎの 30° と 60° の とりちがえ／
 *   ⑦ 時計の 短針を 数字の ところに そろえて 計算する
 * 図は 座標から 作り、truth() で 図だけから 正しい 答えを 求めなおして 点検する（scripts/verify-problems.ts）。
 */
import { Fig, layoutTri, interiorAngles } from './figs';
import { sec, figCross, figMinus, figProtr, twoOpens, clockSmallAngle, unknownValueFromGeom, protrReading } from './figBuild';
import { dirOf, norm360 } from './angleGeom';
import { layoutProtr } from './figs';
import { pick, rnd, rnd5, shuffle, rotAny, two, triItem, clockFig } from './problems';

export type EHKey = 'length' | 'inout' | 'zero' | 'supp' | 'opp' | 'jougi' | 'clock';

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
  /** 検査用：図の 座標だけから 求めなおした 正しい 答え（num は 数、choice は 正解の ことば） */
  truth: () => number | string;
}

const CHARS = ['ゆうた', 'みさき', 'そうた', 'ひなた', 'あおい', 'けんと'];

const REASONS: Record<EHKey, string> = {
  length: '辺の 長さを 見て 大きさを きめて しまった。角の 大きさは 辺の ひらきぐあいだよ。',
  inout: '分度器の 内がわと 外がわの 目もりを とりちがえて 読んで しまった。',
  zero: '0°の 線を 辺に あわせずに、目もりを そのまま 読んで しまった。',
  supp: '180°より 大きい 角なのに、小さい ほうの 角の 大きさを 答えて しまった。',
  opp: '向かい合う 角は 同じ 大きさなのに、180° から ひいて しまった。',
  jougi: '三角じょうぎの 30° と 60° を とりちがえて しまった。',
  clock: '短針が 数字の ところに ある ものと して 考えて、30分の ずれを 見なかった。',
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

export function generateEH(): EHExample {
  const key = pick(['length', 'inout', 'zero', 'supp', 'opp', 'jougi', 'clock'] as EHKey[]);
  const correct = Math.random() < 0.25;
  switch (key) {
    case 'length': {
      const a = rnd5(30, 150);
      let b = rnd5(30, 150);
      while (Math.abs(a - b) < 20) b = rnd5(30, 150);
      const bigIsA = a > b;
      const lenBig = rnd(38, 52);
      const lenSmall = rnd(72, 86);
      const fig = two(a, b, bigIsA ? lenBig : lenSmall, bigIsA ? lenSmall : lenBig) as Extract<Fig, { t: 'two' }>;
      const trueName = bigIsA ? 'あ' : 'い';
      const wrongName = bigIsA ? 'い' : 'あ';
      const shown = correct ? trueName : wrongName;
      return base('length', {
        question: 'あと いの 角では、どちらが 大きいですか。', shownAnswer: `${shown}の 角`, isCorrect: shown === trueName,
        fix: { kind: 'choice', choices: ['あの 角', 'いの 角', 'どちらも 同じ'], answerIndex: bigIsA ? 0 : 1, prompt: '大きい ほうの 角を えらぼう' },
        explain: `角の 大きさは 辺の ひらきぐあいで 決まるよ。${trueName}の 角の ほうが 大きいね。`,
        fixHint: '辺の 長さは 気にしないで、2本の 辺の ひらきぐあいを くらべよう。', scratch: false, fig,
        truth: () => { const [x, y] = twoOpens(fig); return x > y ? 'あの 角' : 'いの 角'; },
      });
    }
    case 'inout': {
      let open = rnd5(20, 160);
      while (open === 90) open = rnd5(20, 160);
      const bs = Math.random() < 0.5 ? 'A' : 'B';
      const fig = figProtr(rotAny(), open, bs, [sec(0, 1, open, { unknown: true, r: 40 })]) as Extract<Fig, { t: 'protr' }>;
      const shown = correct ? open : 180 - open;
      return base('inout', {
        question: '分度器を あてて、あの 角の 大きさを はかりました。', shownAnswer: `${shown}°`, isCorrect: shown === open,
        fix: { kind: 'num', answer: open, prompt: '正しい 大きさを 入れよう' },
        explain: `0°の 線が のっている 辺の ところが 0。そこから 数えて ${open}° だよ。`,
        fixHint: '0°の 線が のっている 辺の ところに「0」が ある ほうの 目もりで 読もう。見当（90°より 大きいか 小さいか）も たしかめよう。', scratch: false, fig,
        truth: () => Math.round(protrReading(fig)!.reading),
      });
    }
    case 'zero': {
      let open = rnd5(30, 120);
      if (open === 90) open = 100;
      const off = pick([15, 20, 25, 30]);
      const from = rotAny();
      const al = figProtr(from, open, 'A', [sec(0, 1, open, { unknown: true, r: 40 })]) as Extract<Fig, { t: 'protr' }>;
      const fig: Extract<Fig, { t: 'protr' }> = correct ? al : { ...al, theta: norm360(from - off) };
      const shown = correct ? open : open + off;
      return base('zero', {
        question: '分度器を あてて、あの 角の 大きさを はかりました。（外がわの 目もりで 読みました）', shownAnswer: `${shown}°`, isCorrect: correct,
        fix: { kind: 'num', answer: open, prompt: '正しい 大きさを 入れよう' },
        explain: `0°の 線を 辺に あわせて はかるよ。正しくは ${open}° だよ。`,
        fixHint: '分度器の 0°の 線が 辺に のって いるかな。のって いない ときは、2本の 辺の 目もりの 差を 考えよう。', scratch: false, fig,
        truth: () => {
          const g = layoutProtr(fig);
          return Math.round(norm360(dirOf(g.o, g.ends[1]!) - dirOf(g.o, g.ends[0]!)));
        },
      });
    }
    case 'supp': {
      const y = pick([30, 40, 50, 60, 70, 110, 120, 130, 140, 150]);
      const fig = figMinus(y, rotAny(), Math.random() < 0.5);
      const shown = correct ? 360 - y : y;
      return base('supp', {
        question: '大きい ほうの 角 あは 何度ですか。（1回転は 360°）', shownAnswer: `${shown}°`, isCorrect: correct,
        fix: { kind: 'num', answer: 360 - y, prompt: '正しい 大きさを 入れよう' },
        explain: `360° − ${y}° ＝ ${360 - y}° だよ。大きい ほうの 角は 180°より 大きいね。`,
        fixHint: '1回転は 360°。小さい ほうの 角を ひいた のこりが、大きい ほうの 角だよ。', scratch: false, fig,
        truth: () => Math.round(unknownValueFromGeom(fig)),
      });
    }
    case 'opp': {
      let a = rnd5(30, 150);
      while (a === 90) a = rnd5(30, 150);
      const gi = rnd(0, 3);
      const ui = (gi + 2) % 4;
      const vals = [a, 180 - a, a, 180 - a];
      const labels: ('given' | 'unknown' | null)[] = [null, null, null, null];
      labels[gi] = 'given';
      labels[ui] = 'unknown';
      const fig = figCross(rotAny(), a, labels);
      const given = vals[gi]!;
      const shown = correct ? given : 180 - given;
      return base('opp', {
        question: '2本の 直線が 交わって います。あの 角は 何度ですか。', shownAnswer: `${shown}°`, isCorrect: correct,
        fix: { kind: 'num', answer: given, prompt: '正しい 大きさを 入れよう' },
        explain: `向かい合う 角は 同じ 大きさ。あは ${given}° だよ。`,
        fixHint: 'あと わかって いる 角は 向かい合って いるね。向かい合う 角の 大きさは どうなるかな。', scratch: false, fig,
        truth: () => Math.round(unknownValueFromGeom(fig)),
      });
    }
    case 'jougi': {
      const trueV = pick([30, 60]);
      const labels: (string | null)[] = [null, null, null];
      const idx = trueV === 60 ? 1 : 2;
      labels[idx] = 'あ';
      const item = triItem('A', labels);
      const fig: Fig = { t: 'tri', items: [item] };
      const shown = correct ? trueV : 90 - trueV;
      return base('jougi', {
        question: '三角じょうぎの あの 角は 何度ですか。', shownAnswer: `${shown}°`, isCorrect: correct,
        fix: { kind: 'num', answer: trueV, prompt: '正しい 大きさを 入れよう' },
        explain: `長い 辺の 向かいが 大きい 角。あは ${trueV}° だよ。`,
        fixHint: '30°・60°・90° の 三角じょうぎ。長い 辺の 向かい側ほど 大きい 角だよ。', scratch: false, fig,
        truth: () => Math.round(interiorAngles(layoutTri(fig as Extract<Fig, { t: 'tri' }>).items[0]!.pts)[idx]!),
      });
    }
    case 'clock': {
      const h = pick([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
      const fig = clockFig(h, 30, true);
      const ans = Math.abs((h % 12) * 30 + 15 - 180);
      const small = ans > 180 ? 360 - ans : ans;
      const naive = Math.abs((h % 12) * 30 - 180);
      const naiveSmall = naive > 180 ? 360 - naive : naive;
      const shown = correct ? small : naiveSmall;
      return base('clock', {
        question: `時計の はりが ${h}時30分を さして います。長針と 短針が つくる 角の うち 小さい ほうの あは 何度ですか。`, shownAnswer: `${shown}°`, isCorrect: correct,
        fix: { kind: 'num', answer: small, prompt: '正しい 大きさを 入れよう' },
        explain: `30分の とき、短針は 数字と 数字の まん中。1目もりは 30° だから、${small}° だよ。`,
        fixHint: '30分の とき、短針は 数字の ところから 半分 すすんで いるよ（15°）。', scratch: false, fig,
        truth: () => Math.round(clockSmallAngle(fig)),
      });
    }
  }
}


