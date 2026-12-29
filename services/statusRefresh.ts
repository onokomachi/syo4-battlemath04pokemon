/**
 * services/statusRefresh.ts — スタミナと町（sanmon_status）を「いつ・どれだけ」読むか（2026-12-29。通信障害対策。docs/PORTAL.md）
 *
 * 読み方は 2つ。
 *  ・全部（full）：sanmon_status。スタミナ・町の条件（熟達・テスト・階段・日数）・ひらいた町。
 *    起動・名乗り・60秒以上はなれて もどった・道場／れんしゅう／テストの あと・地図を開いた とき。
 *  ・軽い（lite）：sanmon_status_lite。スタミナと町だけ（町の条件は 前の値のまま）。バトルの 始め・終わり。
 *
 * 子どもの操作は 待たせない：画面は 今の値で すぐ開き、返事が来たら 静かに 入れかえる。読めなかったら 前の値のまま。
 *
 * サーバは 2分より 新しい 保存を そのまま 返すことがある。そこで、単元の記録を 送ったかもしれない（道場・もどってきた・起動）ときから
 * 2分すぎた あと、まだ 確かめていなければ、次の読み（バトルの あとを ふくむ）は 全部にする（町が 前より おそく ひらかないように）。
 * サーバが 古い保存のまま返した（stale）ときは、20〜40秒後に 1回だけ 読みなおす。
 */
import type { SanmonStatus } from 'learning-app-kit/sanmon';

/** 読むきっかけ */
export type RefreshTrigger = 'start' | 'visible' | 'dojo' | 'study' | 'map' | 'battle' | 'stale';

/** 同じ読みを 続けて しない間かく（軽い読み・道場などの 重なり） */
export const STATUS_MIN_GAP_MS = 8_000;
/** 地図を開いたとき：前の 全部の読みから これより 短ければ 読まない（記録を 送ったあとは 読む） */
export const MAP_FULL_GAP_MS = 120_000;
/** サーバは 2分より 新しい保存を そのまま返すので、記録を送ってから これより後の 全部の読みで はじめて 確かめたことに する */
export const CONFIRM_MS = 125_000;
/** 地図を開いたとき：記録を送ってから まだ 確かめていない（町が ひらくかもしれない）ときの 間かく */
export const MAP_RECHECK_MS = 30_000;
/** 返事が これより おそければ あきらめる（つぎの読みが 止まらないように。画面は はじめから 待っていない） */
export const READ_LIMIT_MS = 20_000;
/** サーバが 古い保存のまま返したときの 読みなおし（1回だけ。いっせいに 読まないように ばらつかせる） */
export const STALE_RETRY_MIN_MS = 20_000;
export const STALE_RETRY_MAX_MS = 40_000;

export type ReadResult = { ok: true; status: SanmonStatus } | { ok: false };

export interface StatusRefresherDeps {
  /** サーバを読む（lite＝軽い読み。prev は 町の条件を 引きつぐ 前の値） */
  read: (lite: boolean, prev: SanmonStatus | null) => Promise<ReadResult>;
  /** 読めた値を 画面に入れる（失敗したときは 呼ばない＝前の値のまま） */
  apply: (status: SanmonStatus) => void;
  /** いまの値で 町が ぜんぶ ひらいているか（ひらいていれば 地図を開いても 読まない） */
  allTownsOpen: () => boolean;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
  random?: () => number;
}

export function createStatusRefresher(deps: StatusRefresherDeps) {
  const now = deps.now ?? (() => Date.now());
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((t: unknown) => clearTimeout(t as ReturnType<typeof setTimeout>));
  const random = deps.random ?? Math.random;

  let status: SanmonStatus | null = null;
  /** 成功した読み・全部の読み・古くない全部の読み を 始めた時刻（0＝まだ） */
  let readAt = 0;
  let fullAt = 0;
  let confirmedAt = 0;
  /** 単元の記録が サーバに 届いたかもしれない いちばん新しい時刻 */
  let progressAt = 0;
  let gen = 0;
  let chain: Promise<void> = Promise.resolve();
  let staleTimer: unknown = null;

  const stopStaleTimer = () => { if (staleTimer != null) { clearTimer(staleTimer); staleTimer = null; } };

  /** 読む。READ_LIMIT_MS で 返らなければ 失敗あつかい（おくれて来た返事は 使わない） */
  const readWithLimit = (lite: boolean) => new Promise<ReadResult>((resolve) => {
    const limit = setTimer(() => resolve({ ok: false }), READ_LIMIT_MS);
    const done = (r: ReadResult) => { clearTimer(limit); resolve(r); };
    deps.read(lite, status).then(done, () => done({ ok: false }));
  });

  /** いま 読むなら どちらか（null＝読まない） */
  function plan(trigger: RefreshTrigger, force: boolean): 'full' | 'lite' | null {
    const t = now();
    if (!status) return 'full';
    const unconfirmed = progressAt > 0 && confirmedAt < progressAt + CONFIRM_MS;
    const due = unconfirmed && t >= progressAt + CONFIRM_MS;
    if (trigger === 'battle') {
      if (due && t - fullAt >= STALE_RETRY_MIN_MS) return 'full';
      return force || t - readAt >= STATUS_MIN_GAP_MS ? 'lite' : null;
    }
    if (trigger === 'map') {
      if (progressAt > fullAt || due) return 'full';
      return !deps.allTownsOpen() && t - fullAt >= (unconfirmed ? MAP_RECHECK_MS : MAP_FULL_GAP_MS) ? 'full' : null;
    }
    if (trigger === 'stale') return 'full';
    // start・visible・dojo・study：全部。ただし 直前に 読んだ あとで 記録が ふえていなければ 読まない
    return force || progressAt > fullAt || t - fullAt >= STATUS_MIN_GAP_MS ? 'full' : null;
  }

  async function run(trigger: RefreshTrigger, force: boolean, askedAt: number, myGen: number): Promise<void> {
    if (myGen !== gen) return;
    const kind = plan(trigger, force);
    if (!kind) return;
    // 待っている間に、この求めより あとで 始まった 読みが もう 済んでいれば 読まない
    if (status && (kind === 'full' ? fullAt : readAt) > askedAt) return;
    const startedAt = now();
    const r = await readWithLimit(kind === 'lite');
    if (myGen !== gen || !r.ok) return;   // 読めなかった・名乗りが変わった：前の値のまま
    status = r.status;
    readAt = startedAt;
    const stale = (r.status as SanmonStatus & { stale?: boolean }).stale === true;
    if (kind === 'full') {
      fullAt = startedAt;
      if (!stale) { confirmedAt = startedAt; stopStaleTimer(); }
      else if (trigger !== 'stale' && staleTimer == null) {
        const wait = STALE_RETRY_MIN_MS + random() * (STALE_RETRY_MAX_MS - STALE_RETRY_MIN_MS);
        staleTimer = setTimer(() => { staleTimer = null; void request('stale'); }, wait);
      }
    }
    deps.apply(r.status);
  }

  /** 読みを たのむ（重なったら 順番に。読まなくてよければ 何もしない）。画面は これを 待たない */
  function request(trigger: RefreshTrigger, opts: { force?: boolean } = {}): Promise<void> {
    const askedAt = now();
    const myGen = gen;
    chain = chain.then(() => run(trigger, !!opts.force, askedAt, myGen)).catch(() => {});
    return chain;
  }

  return {
    request,
    /** 単元の記録が サーバに 届いたかもしれない（道場の送信が 終わった・ほかの画面から もどった・起動した） */
    progress(): void { progressAt = now(); },
    /** 名乗りが 変わった：前の子の値を すてる */
    reset(): void {
      gen += 1;
      status = null;
      readAt = 0; fullAt = 0; confirmedAt = 0; progressAt = 0;
      chain = Promise.resolve();
      stopStaleTimer();
    },
    dispose(): void { gen += 1; stopStaleTimer(); },
  };
}
