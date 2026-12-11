/**
 * utils/shrineMastery.ts — 祠の「熟達」の条件（画面・通信・ストアに依存しない純粋関数）
 *
 * 伝説の祠は、そのタイプの単元ごとに「項目の半分が熟達（5問れんぞくノーミス）」を求める。
 * 熟達は2か所で数える。単元ごとに、どちらか一方を満たせば その単元の条件は満たしたことにする（2026-12-10 先生と決めた）。
 *   1. SANMON の中の熟達（端末の学習ログ。サブトピック＝モンスター1体。半分・最低2）
 *   2. 単元アプリ（＋スタミナ道場）の熟達（サーバの sanmon_status の apps[appId].mastered。kit の sanmonTownMastery が半分以上）
 * 2 は新しい通信を足さない（useSanmonPortal がもう読んでいる status を使う）。
 * 名乗っていないとき（status が無い）は 1 だけ。大きい数・折れ線グラフ・角も 単元アプリができた（2026-12-11）ので、2 でも満たせる（町は はじめから開いたまま）。
 */
import { CATALOGS } from 'learning-app-kit/catalog';
import { SANMON_UNITS, sanmonTownMastery, type SanmonStatus } from 'learning-app-kit/sanmon';

/** 熟達していてほしい割合（1 も 2 も同じ） */
export const SHRINE_MASTERY_RATIO = 0.5;

/** 単元アプリ側の熟達。ratio は kit の sanmonTownMastery（0〜1）、total は町の練習の項目の数 */
export interface AppMastery { ratio: number; total: number }
/** 単元名（MATH_CATEGORIES の name＝kit の SANMON_UNITS の name）→ 単元アプリ側の熟達 */
export type AppMasteryByUnit = Record<string, AppMastery>;

/**
 * サーバの status から、アプリのある単元ごとの熟達を出す。名乗っていない（status が無い）ときは空（＝今までどおり）。
 * 割合は kit の sanmonTownMastery をそのまま使う（町の解放・バトルのスタミナと同じ数え方）。total は「あと何項目」を出すためだけ。
 */
export function appMasteryByUnit(status: Pick<SanmonStatus, 'apps'> | null | undefined): AppMasteryByUnit {
  const out: AppMasteryByUnit = {};
  if (!status) return out;
  for (const u of SANMON_UNITS) {
    if (!u.appId) continue;
    const ratio = sanmonTownMastery(status, u.key);
    const c = CATALOGS[u.appId];
    if (ratio == null || !c) continue;
    const total = c.modules
      .filter((m) => !u.modules || u.modules.includes(m.module_id))
      .reduce((n, m) => n + m.skills.length, 0);
    if (total > 0) out[u.name] = { ratio, total };
  }
  return out;
}

export interface ShrineUnitMastery {
  /** その単元の熟達の条件を満たしたか */
  ok: boolean;
  /** 満たしていないときの「あと◯項目」の文（近いほうの道すじ）。満たしていれば null */
  message: string | null;
}

/**
 * 祠の1単元ぶんの熟達の判定。
 * @param unit 単元名（legend.units の1つ）
 * @param poolLength その単元のモンスター（サブトピック）の数
 * @param sanmonMastered SANMON の中で熟達したサブトピックの数
 * @param appMastery 単元アプリ側の熟達（名乗っているときだけ。無ければ SANMON の中だけで数える）
 */
export function shrineUnitMastery(
  unit: string,
  poolLength: number,
  sanmonMastered: number,
  appMastery?: AppMasteryByUnit | null,
): ShrineUnitMastery {
  const sanmonNeed = Math.max(2, Math.ceil(poolLength * SHRINE_MASTERY_RATIO));
  const sanmonLeft = Math.max(0, sanmonNeed - sanmonMastered);
  if (sanmonLeft === 0) return { ok: true, message: null };

  const app = appMastery?.[unit];
  if (app && app.total > 0) {
    if (app.ratio >= SHRINE_MASTERY_RATIO) return { ok: true, message: null };
    const have = Math.round(app.ratio * app.total);
    const appLeft = Math.max(1, Math.ceil(app.total * SHRINE_MASTERY_RATIO) - have);
    // 達成に近いほうを出す。アプリ側のほうが近いときは、どこでやればよいかが分かる文にする
    if (appLeft < sanmonLeft) {
      return { ok: false, message: `${unit}で アプリや スタミナ道場で あと${appLeft}項目 熟達する(5問れんぞく正解)` };
    }
  }
  return { ok: false, message: `${unit}で あと${sanmonLeft}項目 熟達する(5問れんぞく正解)` };
}
