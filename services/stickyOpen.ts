/**
 * services/stickyOpen.ts — いちど開いた町は 閉じない（2026-12-11 先生と決めた）
 *
 * 町が開く判定は kit の sanmonUnits（メーター 4つ）。練習で まちがえると 熟達が 0 に戻って メーターが下がり、
 * 開いていた町が また 閉じていた。先生の決め：「いちど開いた町・祠は、そのまま 開いている」。
 *
 *   ・サーバ：表 sanmon_town_open（kit の fetchSanmonStatus が opened_towns を読み、新しく開いた町を sanmon_town_open_mark であずける）
 *   ・端末：このファイルの localStorage（bm_ ではじまるので セーブに入り、端末を変えても 引きつがれる）
 *     サーバの SQL をまだ流していない・つながらない・読みこむ前でも、この子の端末では 開いたままになる。
 *
 * 子ども別（studentId つき）。ほかの子の 開いた町を この子に 使わない。おためし・体験・デモでは 記録しない
 * （おためし・体験は 端末の台帳 services/trialLedger.ts のまま。デモは すべて開く）。
 */
const KEY = 'bm_open_towns_v1';

interface Stored { studentId: string; towns: string[] }

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Stored>;
    if (typeof v?.studentId !== 'string' || !Array.isArray(v.towns)) return null;
    return { studentId: v.studentId, towns: v.towns.filter((t): t is string => typeof t === 'string') };
  } catch { return null; }
}

/** この子が いちど開いた町の key（端末の覚え。ほかの子の分は 返さない） */
export function loadOpenedTowns(studentId: string | null | undefined): string[] {
  if (!studentId) return [];
  const s = read();
  return s && s.studentId === studentId ? s.towns : [];
}

/**
 * 開いている町を 端末に足す（減らさない）。新しく足したら true。
 * 別の子の覚えが 残っていたら その子の分は すてて この子の分から はじめる。
 */
export function recordOpenedTowns(studentId: string, keys: readonly string[]): boolean {
  const have = loadOpenedTowns(studentId);
  const set = new Set(have);
  let added = false;
  for (const k of keys) if (!set.has(k)) { set.add(k); added = true; }
  if (!added) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify({ studentId, towns: [...set] } satisfies Stored));
    return true;
  } catch { return false; }
}

/** a と b の和（順番は a が先・重ならない）。どちらも無ければ undefined */
export function unionTowns(a: readonly string[] | undefined, b: readonly string[] | undefined): string[] | undefined {
  if (!a?.length && !b?.length) return undefined;
  return [...new Set([...(a ?? []), ...(b ?? [])])];
}
