/**
 * services/dojoMastery.ts — 道場の「熟達（5問れんぞくノーミス）」の数え方（画面・通信に依存しない純粋関数）
 *
 * 決まり（2026-12-10）：
 *  - **端末の記録（bm_dojo_*）の れんぞくノーミスは、その端末で解いた分だけで数える。** ほかの端末（単元アプリ）の数を種にしない。
 *    種にすると「attempts 1・perfect_streak 5」のような つじつまの合わない行がサーバに入り、
 *    サーバの熟達の判定（perfect_streak >= 5。PRISM・SOL・町の解放・スタミナ）が1問で通ってしまう。
 *  - 熟達は 端末をまたいで「どれかの端末の行が 5」で決まる（サーバの max）。道場は自分の行を増やすだけでよい。
 *  - 画面に出す れんぞくは、サーバと同じ見方（自分の分と、ほかの端末の分の大きいほう）。ただし自分の端末で一度でもまちがえていれば自分の分だけ
 *    （まちがえた項目に「熟達」の足場なしを出さない）。つじつまの合わない値は どちらも小さくそろえる。
 * kit の effectivePerfectStreak と同じ式（kit を上げたら そちらに置きかえてよい）。
 */
export const MASTERY_STREAK = 5;

export interface MasteryRec { attempts: number; corrects: number; perfectStreak?: number }

/** れんぞくノーミスは、正解した数・解いた数を超えない（超える値はつじつまが合わないので小さくそろえる） */
export function saneStreak(m: MasteryRec | undefined | null): number {
  if (!m) return 0;
  const raw = Number(m.perfectStreak ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.max(0, Math.min(Math.floor(raw), MASTERY_STREAK, Number(m.corrects) || 0, Number(m.attempts) || 0));
}

/** 1問ぶん数える。ほかの端末の数は入れない（0 から）。つねに perfectStreak <= corrects <= attempts */
export function bumpMastery(prev: MasteryRec | undefined, correct: boolean): Required<MasteryRec> {
  const p = prev ?? { attempts: 0, corrects: 0, perfectStreak: 0 };
  const attempts = p.attempts + 1;
  const corrects = p.corrects + (correct ? 1 : 0);
  return {
    attempts,
    corrects,
    perfectStreak: correct ? Math.min(saneStreak(p) + 1, MASTERY_STREAK) : 0,
  };
}

/**
 * 画面（足場の出し分け・バー）に出す れんぞくノーミス（0〜1）。
 * @param own  この端末の道場の記録（まだ解いていなければ undefined）
 * @param seed サーバの記録（my_skill_state。端末をまとめた値）。読めていなければ undefined
 */
export function shownStreak(own: MasteryRec | undefined, seed: MasteryRec | undefined): number {
  const mine = saneStreak(own);
  const other = saneStreak(seed);
  const missedHere = !!own && own.corrects < own.attempts;
  const n = missedHere ? mine : Math.max(mine, other);
  return Math.min(n / MASTERY_STREAK, 1);
}
