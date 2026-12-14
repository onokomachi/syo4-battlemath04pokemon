/**
 * services/forgettingCore.ts — 「わすれかけ」の数え方（画面・通信・localStorage に依存しない純粋な関数）
 *
 * 期限が来た項目は サーバ（my_skill_state）の次の日 から kit（learning-app-kit/sync の loadDueSkills）が出す。
 * SANMON の記録は app_id「sanmon」・skill_id＝サブトピック名（＝モンスター1体）なので、モンスターにそのまま結びつく。
 *  - kind 'forgetting'：熟達していたのに 期限が来た（🍂 わすれかけ）
 *  - kind 'weak'     ：熟達まだで 期限が来た（💪 にがて）
 * 端末の SRS（spacedRepetitionService）は 名乗っていない子だけ（ここでは扱わない）。
 */
import { dueForApps, type DueItem, type DueKind } from 'learning-app-kit/sync';

/** SANMON の記録の app_id（kit の SANMON_APP_ID と同じ。純粋にするため ここにも書く） */
export const SANMON_DUE_APP = 'sanmon';

export interface ForgettingView {
  /** 期限が来たサブトピック（おもいだした分は のぞく）。期限超過が大きい順 */
  items: DueItem[];
  /** サブトピック → 種類 */
  kindOf: ReadonlyMap<string, DueKind>;
  forgetting: DueItem[];
  weak: DueItem[];
}

export const EMPTY_VIEW: ForgettingView = { items: [], kindOf: new Map(), forgetting: [], weak: [] };

/** サーバの期限（kit の DueItem[]）から、SANMON のサブトピックだけを取り出す。cleared＝きょう もう答えた項目（サーバの次の日が進んだはずなので のぞく） */
export function buildView(due: readonly DueItem[], cleared: ReadonlyMap<string, DueKind> | ReadonlySet<string>): ForgettingView {
  const done = (s: string) => (cleared instanceof Map ? cleared.has(s) : (cleared as ReadonlySet<string>).has(s));
  const items = dueForApps(due, [SANMON_DUE_APP]).filter((d) => !done(d.skill_id));
  if (items.length === 0) return EMPTY_VIEW;
  const kindOf = new Map<string, DueKind>();
  for (const d of items) if (!kindOf.has(d.skill_id)) kindOf.set(d.skill_id, d.kind);
  return {
    items, kindOf,
    forgetting: items.filter((d) => d.kind === 'forgetting'),
    weak: items.filter((d) => d.kind === 'weak'),
  };
}

/** 単元（町）ごとの わすれかけの数（kind: 'forgetting' だけ）。unitOf はサブトピック → 単元名 */
export function forgettingByUnit(view: ForgettingView, unitOf: (subtopic: string) => string | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of view.forgetting) {
    const u = unitOf(d.skill_id);
    if (u) out[u] = (out[u] ?? 0) + 1;
  }
  return out;
}

/* ---------- きょう おもいだした（答えた）項目の覚え：日本時間の日付ごと ---------- */

export interface ClearedDay { day: string; subs: Record<string, DueKind> }

export function parseCleared(raw: string | null | undefined, today: string): Map<string, DueKind> {
  const out = new Map<string, DueKind>();
  if (!raw) return out;
  try {
    const j = JSON.parse(raw) as Partial<ClearedDay>;
    if (!j || j.day !== today || !j.subs || typeof j.subs !== 'object') return out;
    for (const [k, v] of Object.entries(j.subs)) if (v === 'forgetting' || v === 'weak') out.set(k, v);
  } catch { /* こわれた覚えは捨てる */ }
  return out;
}

export function serializeCleared(cleared: ReadonlyMap<string, DueKind>, today: string): string {
  return JSON.stringify({ day: today, subs: Object.fromEntries(cleared) } satisfies ClearedDay);
}

/* ---------- きょうの 3つ ---------- */

export interface TodayCard {
  /** 'a'（わすれかけ・にがて・きょうの目標）／'b'（つぎの目標）／'c'（小さな目標） */
  slot: 'a' | 'b' | 'c';
  icon: string;
  title: string;
  sub: string;
  done: boolean;
  /** 押したとき行く画面 */
  go: 'review_mode' | 'practice_mode' | 'adventure';
}

export interface DailyQuestLike { id: string; title: string; target: number }

/** ① わすれかけ → にがて → きょうの目標（クエスト）の順。ぜんぶ おわったときは ✓ */
export function cardA(input: {
  view: ForgettingView;
  cleared: ReadonlyMap<string, DueKind>;
  dailyQuests: readonly DailyQuestLike[];
  dailyProgress: Record<string, number>;
  dailyDone: ReadonlySet<string>;
}): TodayCard {
  const { view, cleared, dailyQuests, dailyProgress, dailyDone } = input;
  const clearedOf = (k: DueKind) => [...cleared.values()].filter((v) => v === k).length;
  if (view.forgetting.length > 0) {
    return { slot: 'a', icon: '🍂', title: 'わすれかけを おもいだそう', sub: `${view.forgetting.length} こうもく`, done: false, go: 'review_mode' };
  }
  if (clearedOf('forgetting') > 0 && view.weak.length === 0) {
    return { slot: 'a', icon: '🍂', title: 'わすれかけを おもいだした！', sub: `${clearedOf('forgetting')} こうもく`, done: true, go: 'review_mode' };
  }
  if (view.weak.length > 0) {
    return { slot: 'a', icon: '💪', title: 'にがてを もういちど', sub: `${view.weak.length} こうもく`, done: false, go: 'review_mode' };
  }
  if (clearedOf('weak') > 0) {
    return { slot: 'a', icon: '💪', title: 'にがてを もういちど やれた！', sub: `${clearedOf('weak')} こうもく`, done: true, go: 'review_mode' };
  }
  // きょうの学習の目標（デイリークエスト。5問 → 15問 → 30問）
  const q = dailyQuests.find((d) => !dailyDone.has(d.id));
  if (q) {
    const n = Math.min(dailyProgress[q.id] ?? 0, q.target);
    return { slot: 'a', icon: '📅', title: `きょうの ${q.title}`, sub: `${n} / ${q.target}`, done: false, go: 'practice_mode' };
  }
  return { slot: 'a', icon: '📅', title: 'きょうの もくひょう ぜんぶ たっせい！', sub: '', done: true, go: 'practice_mode' };
}
