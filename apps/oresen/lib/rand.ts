// このファイルは単元アプリ syo4-oresenngurafutohyou の src/lib/rand.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/** 乱数・小数の 数え方の 共通ぶひん（純粋。Math.random だけを つかう） */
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
/** 0.1 きざみの 数の 足し引きで 出る 誤差を 消す */
export const fix = (x: number): number => Math.round(x * 1000) / 1000;
/** 画面・問題文に 出す 数（36.5 のように 小数は そのまま） */
export const fmt = (x: number): string => String(fix(x));
export const numEq = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
