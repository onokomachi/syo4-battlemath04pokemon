/**
 * services/dueState.ts — 「わすれかけ」の いまの状態（画面どうしで共有する小さな置き場）
 *
 * 読むのは kit（learning-app-kit/sync の useDueSkills → loadDueSkills）だけ。ここは新しい通信を作らない。
 *  - 名乗っている子だけ。名乗っていない・体験・おためし・デモは 空（通信 0 件・何も出ない）。
 *  - サーバの期限（kit）を優先する。端末の SRS（spacedRepetitionService）は 名乗っていない子と、
 *    名乗っていても 読めなくて 覚えも無いときの 苦手ボーナスだけ（isWeakKind）。
 *  - きょう 答えた項目は「おもいだした」として すぐ消す（サーバの次の日は 記録の送信で進む。日本時間の日付ごとに端末へ覚える）。
 */
import { useSyncExternalStore } from 'react';
import { getStudent, jstDay, type DueResult, type DueKind } from 'learning-app-kit/sync';
import { buildView, parseCleared, serializeCleared, EMPTY_VIEW, type ForgettingView } from './forgettingCore';
import { isWeakSubtopic } from './spacedRepetitionService';

const CLEARED_KEY = 'sanmon_due_cleared_v1_';

interface State {
  /** サーバの期限（kit の結果）。読めていない・名乗っていないときは null */
  result: DueResult | null;
  studentId: string | null;
  cleared: ReadonlyMap<string, DueKind>;
  view: ForgettingView;
}

let state: State = { result: null, studentId: null, cleared: new Map(), view: EMPTY_VIEW };
const listeners = new Set<() => void>();
const emit = () => { for (const l of listeners) l(); };
const today = () => jstDay(Date.now());

function loadCleared(studentId: string): Map<string, DueKind> {
  try { return parseCleared(localStorage.getItem(CLEARED_KEY + studentId), today()); } catch { return new Map(); }
}
function saveCleared(studentId: string, cleared: ReadonlyMap<string, DueKind>): void {
  try { localStorage.setItem(CLEARED_KEY + studentId, serializeCleared(cleared, today())); } catch { /* 覚えられなくても動く */ }
}

/** kit の読み取り結果を置く（DueBridge が呼ぶ）。studentId が無ければ すべて空 */
export function setDueResult(studentId: string | null, result: DueResult | null): void {
  if (!studentId || !result) {
    if (state.studentId === null && state.result === null) return;
    state = { result: null, studentId: null, cleared: new Map(), view: EMPTY_VIEW };
    emit();
    return;
  }
  const cleared = state.studentId === studentId ? state.cleared : loadCleared(studentId);
  state = { result, studentId, cleared, view: buildView(result.due, cleared) };
  emit();
}

/** 答えた（正解でも まちがいでも サーバの次の日が進む）項目を「おもいだした」にする。期限が来ていない項目は 何もしない */
export function markStudied(subTopic: string): void {
  const { result, studentId, cleared } = state;
  if (!studentId || !result) return;
  const kind = state.view.kindOf.get(subTopic);
  if (!kind) return;
  const next = new Map(cleared);
  next.set(subTopic, kind);
  saveCleared(studentId, next);
  state = { ...state, cleared: next, view: buildView(result.due, next) };
  emit();
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => state;

/** 画面で使う：いまの わすれかけ（きょう おもいだした分は のぞく）と、おもいだした分 */
export function useForgetting(): { view: ForgettingView; cleared: ReadonlyMap<string, DueKind>; named: boolean } {
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  return { view: s.view, cleared: s.cleared, named: !!s.studentId };
}

/** 名乗っていて、サーバの期限が 1度でも読めている（覚えを含む。at > 0）か。まだ読めていない・読めない（覚えも無い）ときは 端末の SRS に もどす */
function serverReadable(): boolean {
  const r = state.result;
  return !!state.studentId && !!r && r.at > 0;
}

/**
 * 苦手ボーナス（WEAK_BONUS）の対象か。名乗っていて 読めているときは サーバの期限（わすれかけ・にがて）だけ。
 * 名乗っていない・読めないときは 端末の SRS（これまでどおり）。おもいだした分も、その活動が おわるまでは 対象のまま
 * （バトルは おわりに まとめて数えるので、答えた瞬間に外さない）。
 */
export function weakKindNow(subTopic: string, skipCleared = false): DueKind | null {
  if (getStudent() && serverReadable()) {
    // skipCleared：れんしゅうを はじめるとき、きょう もう おもいだした項目は 対象にしない（2回目以降の ボーナスにしない）
    if (skipCleared && state.cleared.has(subTopic)) return null;
    const raw = state.result!.due.find((d) => d.app_id === 'sanmon' && d.skill_id === subTopic);
    return raw ? raw.kind : null;
  }
  return isWeakSubtopic(subTopic) ? 'weak' : null;
}
export const isWeakNow = (subTopic: string): boolean => weakKindNow(subTopic) !== null;
