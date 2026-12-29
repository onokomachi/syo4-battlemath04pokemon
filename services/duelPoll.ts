/**
 * services/duelPoll.ts — クラス対戦の 部屋の「保険の読みなおし」（2026-12-29。通信障害対策。docs/DUEL.md）
 *
 * 状態が変わったときは 合図（Realtime の broadcast）で すぐ分かる。読みなおしは 合図が とどかなかったときの 保険なので、
 * **最後に 状態を受け取ってから**（state・answer・へやを作る・入る の 返事から）数える：
 * 合図が つながっていれば 10秒、つながらなければ 4秒（どちらも ±20%）。答えを送れば その返事で 状態が分かるので、そのぶん 読みなおしが へる。
 * サーバは state・answer の どちらでも「まだいるよ」（host_seen／guest_seen）を 新しくする（30秒 来ないと いなくなった あつかい）。
 * 通信が 失敗しつづけたら 間を のばす（最大20秒。±25%）。
 */
import { backoffDelay, jitter } from './netPolicy';

export const DUEL_POLL_MS = 4000;
export const DUEL_POLL_LIVE_MS = 10000;
export const DUEL_POLL_CAP_MS = 20000;
/** 読みなおしを たのんだ あと、次まで かならず あける時間（読んでいる最中で 見送られたときに 回りつづけない） */
const MIN_SPACING_MS = 2000;

export interface DuelPollOptions {
  refresh: () => Promise<void>;
  /** 最後に 状態を 受け取った時刻（ms） */
  stateAt: () => number;
  /** 合図が つながっているか */
  live: () => boolean;
  /** つづけて 失敗した回数 */
  fails: () => number;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
}

/** 読みなおしを 始める。返り値で 止める */
export function startDuelPoll(o: DuelPollOptions): () => void {
  const now = o.now ?? (() => Date.now());
  const setTimer = o.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = o.clearTimer ?? ((t: unknown) => clearTimeout(t as ReturnType<typeof setTimeout>));
  const base = () => (o.live() ? DUEL_POLL_LIVE_MS : DUEL_POLL_MS);
  let stopped = false;
  let timer: unknown;
  let spread = jitter(1000) / 1000;
  let notBefore = 0;
  let retryAt = 0;
  const dueAt = () => Math.max(o.stateAt() + base() * spread, notBefore, o.fails() > 0 ? retryAt : 0);
  const arm = () => { timer = setTimer(() => { void tick(); }, Math.max(0, dueAt() - now())); };
  const tick = async () => {
    if (stopped) return;
    if (dueAt() - now() > 20) { arm(); return; }   // 待っている間に 状態を受け取った：そこから 数えなおす
    await o.refresh();
    if (stopped) return;
    spread = jitter(1000) / 1000;
    notBefore = now() + MIN_SPACING_MS;
    retryAt = o.fails() > 0 ? now() + backoffDelay(o.fails(), base(), DUEL_POLL_CAP_MS) : 0;
    arm();
  };
  arm();
  return () => { stopped = true; clearTimer(timer); };
}
