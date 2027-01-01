#!/usr/bin/env node
/**
 * 通信を へらした あとも 子どもの操作が 変わらないことの検査（2026-12-29）。 node scripts/verify-status-refresh.mjs
 *
 *   1. services/statusRefresh.ts（sanmon_status を いつ読むか）：
 *      返事が 5秒おくれる・失敗する・stale（古い保存のまま）を返す の どれでも、画面は 前の値で すぐ使えて、ひらいた町は 閉じない。
 *      地図は 2分以内は 読まない（記録を送ったあとは 読む）。条件を満たしてから 町が ひらくまでが のびない。
 *   2. services/duelPoll.ts（クラス対戦の 保険の読みなおし）：最後に 状態を受け取ってから 10秒（合図なしは 4秒）。
 *      サーバが「いなくなった」と みなす 30秒より みじかい。
 */
import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
const load = (entry) => {
  const out = path.join(os.tmpdir(), `sanmon-${path.basename(entry, '.ts')}-${process.pid}.cjs`);
  esbuild.buildSync({ entryPoints: [path.join(root, entry)], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'error' });
  const m = req(out);
  fs.rmSync(out, { force: true });
  return m;
};
const R = load('services/statusRefresh.ts');
const P = load('services/duelPoll.ts');

let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log(`✗ ${m}`); } };

/** 手で進める時計とタイマー */
function clock() {
  let t = 1_000_000;
  let timers = [];
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  return {
    now: () => t,
    setTimer: (fn, ms) => { const x = { fn, at: t + ms }; timers.push(x); return x; },
    clearTimer: (x) => { timers = timers.filter((y) => y !== x); },
    flush,
    async pass(ms) {
      const end = t + ms;
      await flush();
      for (;;) {
        const next = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        timers = timers.filter((x) => x !== next);
        t = next.at;
        next.fn();
        await flush();
      }
      t = end;
      await flush();
    },
  };
}

const SEC = 1000;
/**
 * にせのサーバ：open は いまの「ひらいている町の数」。mode で 返事の しかたを かえる。
 * saved は 保存（computedAt）。2分より 新しければ 条件が 変わっていても 保存を返す（本番の sanmon_status と 同じ）。
 */
function harness({ delay = 0 } = {}) {
  const c = clock();
  const server = { open: 1, stamina: 10, saved: null, fail: false, stale: false, delay };
  const reads = [];
  const screen = { status: null, history: [] };
  const read = (lite) => {
    reads.push({ lite, at: c.now() });
    const answer = () => {
      if (server.fail) return { ok: false };
      if (!lite && !server.stale && (!server.saved || c.now() - server.saved.at > 120 * SEC)) server.saved = { open: server.open, at: c.now() };
      const open = lite ? (screen.status?.open ?? server.saved?.open ?? 1) : (server.saved?.open ?? 1);
      return { ok: true, status: { open, stamina: server.stamina, ...(server.stale && !lite ? { stale: true } : {}) } };
    };
    return new Promise((resolve) => c.setTimer(() => resolve(answer()), server.delay));
  };
  const r = R.createStatusRefresher({
    read,
    apply: (s) => { screen.status = s; screen.history.push(s); },
    allTownsOpen: () => (screen.status?.open ?? 0) >= 4,
    now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer, random: () => 0.5,
  });
  const full = () => reads.filter((x) => !x.lite).length;
  const lite = () => reads.filter((x) => x.lite).length;
  return { c, server, reads, screen, r, full, lite };
}

/** 起動して 値が 入ったところまで 進める */
async function started(h) { h.r.progress(); void h.r.request('start'); await h.c.pass(h.server.delay + 1); }

// ---- 返事が 5秒おくれる ----
{
  const h = harness();
  await started(h);
  ok(h.screen.status?.open === 1 && h.full() === 1, '起動で 全部の読み');
  h.server.delay = 5 * SEC;
  await h.c.pass(130 * SEC);
  h.server.open = 2;
  let returned = false;
  const before = h.screen.status;
  const p = h.r.request('map').then(() => { returned = true; });
  ok(h.screen.status === before && !returned, '遅い：地図を開く操作は 返事を待たずに 今の値のまま');
  await h.c.pass(1 * SEC);
  ok(h.screen.status.open === 1, '遅い：返事の前は 前の値');
  await h.c.pass(5 * SEC); await p;
  ok(h.screen.status.open === 2, '遅い：返事が 来たら 静かに 入れかわる');
}
// ---- 返事が 来ない（ずっと）：あきらめて、つぎの読みは 動く ----
{
  const h = harness();
  await started(h);
  h.server.delay = 10_000 * SEC;
  await h.c.pass(20 * SEC);
  void h.r.request('battle', { force: true });
  await h.c.pass(R.READ_LIMIT_MS + 1);
  h.server.delay = 0; h.server.stamina = 7;
  void h.r.request('battle', { force: true });
  await h.c.pass(10);
  ok(h.screen.status.stamina === 7 && h.screen.status.open === 1, '返事が来ない読みが あっても つぎの読みは 動く');
}
// ---- 失敗する ----
{
  const h = harness();
  await started(h);
  h.server.open = 3; await h.c.pass(130 * SEC);
  void h.r.request('dojo'); await h.c.pass(1);
  ok(h.screen.status.open === 3, '町が 3つ');
  h.server.fail = true;
  const n = h.screen.history.length;
  for (const t of ['battle', 'battle', 'map', 'visible', 'study', 'dojo']) { h.r.progress(); void h.r.request(t); await h.c.pass(10 * SEC); }
  ok(h.screen.history.length === n && h.screen.status.open === 3, '失敗：前の値のまま（ひらいた町を 閉じない）');
  const before = h.reads.length;
  await h.c.pass(600 * SEC);
  ok(h.reads.length === before, '失敗：かってに 読みなおさない（つぎの きっかけまで）');
}
// ---- stale（サーバが いそがしくて 古い保存を返した） ----
{
  const h = harness();
  await started(h);
  await h.c.pass(130 * SEC);
  h.server.stale = true;
  void h.r.request('dojo'); await h.c.pass(1);
  const n = h.full();
  ok(h.screen.status.open === 1, 'stale：画面は そのまま 使える');
  await h.c.pass(19 * SEC);
  ok(h.full() === n, 'stale：20秒より前は 読みなおさない');
  await h.c.pass(22 * SEC);
  ok(h.full() === n + 1, 'stale：20〜40秒後に 1回だけ 読みなおす');
  await h.c.pass(600 * SEC);
  ok(h.full() === n + 1, 'stale：それでも stale なら つぎの きっかけまで 待つ');
  h.server.stale = false; h.server.open = 2;
  void h.r.request('battle'); await h.c.pass(1);
  ok(h.screen.status.open === 2, 'stale のあと：つぎの バトルの読みで 全部を 読みなおして 追いつく');
}
// ---- 地図の間かく ----
{
  const h = harness();
  await started(h);
  await h.c.pass(300 * SEC);
  void h.r.request('battle'); await h.c.pass(1);   // 起動の 2分後の 確かめ（全部）
  const n = h.full();
  await h.c.pass(60 * SEC);
  void h.r.request('map'); await h.c.pass(1);
  ok(h.full() === n, '地図：前の 全部の読みから 2分以内は 読まない');
  await h.c.pass(61 * SEC);
  void h.r.request('map'); await h.c.pass(1);
  ok(h.full() === n + 1, '地図：2分たてば 読む');
  h.r.progress(); await h.c.pass(5 * SEC);
  void h.r.request('map'); await h.c.pass(1);
  ok(h.full() === n + 2, '地図：単元の記録を 送ったあとは 2分以内でも 読む');
  await h.c.pass(31 * SEC);
  void h.r.request('map'); await h.c.pass(1);
  ok(h.full() === n + 3, '地図：まだ 確かめていないあいだは 30秒で もう一度 読める');
  // ぜんぶ ひらいていれば、記録が ふえていなければ 読まない
  h.server.open = 4; await h.c.pass(200 * SEC); void h.r.request('dojo'); await h.c.pass(1);
  const m = h.full();
  await h.c.pass(600 * SEC);
  void h.r.request('map'); await h.c.pass(1);
  ok(h.full() === m, '地図：町が ぜんぶ ひらいていれば 読まない');
}
// ---- バトルの読みは 軽い・つづけて読まない ----
{
  const h = harness();
  await started(h);
  await h.c.pass(10 * SEC);
  for (let i = 0; i < 5; i++) { void h.r.request('battle'); await h.c.pass(1 * SEC); }
  ok(h.lite() === 1 && h.full() === 1, `バトルの前後は 軽い読み・8秒は あける（lite ${h.lite()} / full ${h.full()}）`);
}
// ---- 条件を 満たしてから ひらくまで ----
for (const [name, only] of [['バトルだけ', 'battle'], ['地図だけ', 'map']]) {
  // どのタイミングで満たしても、それから 125秒より あとの 最初の きっかけで ひらく
  let worst = 0;
  for (let gap = 0; gap <= 119; gap += 7) {
    const h = harness();
    await started(h);
    await h.c.pass(300 * SEC);
    void h.r.request('dojo'); await h.c.pass(1);        // サーバの保存が 新しくなる
    h.server.saved = { open: 1, at: h.c.now() };
    await h.c.pass(gap * SEC);
    h.server.open = 2; const metAt = h.c.now();          // 条件を 満たした
    h.r.progress(); void h.r.request('dojo'); await h.c.pass(1);
    let t = 0;
    while (h.screen.status.open !== 2 && t < 600) { await h.c.pass(5 * SEC); t += 5; void h.r.request(only); await h.c.pass(1); }
    worst = Math.max(worst, (h.c.now() - metAt) / SEC);
  }
  ok(worst <= R.CONFIRM_MS / SEC + 6, `${name}：条件を満たしてから ひらくまで 最長 ${worst}秒`);
  console.log(`条件を満たしてから ひらくまで（5秒ごとに ${name}）：最長 ${worst.toFixed(0)}秒`);
}
// ---- 名乗りが 変わったら 前の子の値を すてる ----
{
  const h = harness();
  h.server.delay = 5 * SEC;
  h.r.progress(); void h.r.request('start');
  await h.c.pass(1 * SEC);
  h.r.reset();
  await h.c.pass(10 * SEC);
  ok(h.screen.status === null, '名乗りが 変わったあとに 来た 返事は すてる');
}

// ---- 2. 対戦の 保険の読みなおし ----
async function poll({ live, answerEvery = 0, total = 300 * SEC, fail = false }) {
  const c = clock();
  let stateAt = c.now();
  let fails = 0;
  const reads = [];
  const seen = [c.now()];   // サーバが「まだいる」を 受け取った時刻（state・answer）
  const stop = P.startDuelPoll({
    refresh: async () => { reads.push(c.now()); seen.push(c.now()); if (fail) fails += 1; else stateAt = c.now(); },
    stateAt: () => stateAt, live: () => live, fails: () => fails,
    now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer,
  });
  for (let t = 0; t < total; t += SEC) {
    await c.pass(SEC);
    if (answerEvery && (t + SEC) % answerEvery === 0) { stateAt = c.now(); seen.push(c.now()); }
  }
  stop();
  const n = reads.length;
  await c.pass(60 * SEC);
  const gaps = seen.slice(1).map((x, i) => x - seen[i]);
  return { n, stopped: reads.length === n, maxGap: Math.max(...gaps) };
}
for (let i = 0; i < 20; i++) {
  const a = await poll({ live: true });
  ok(a.n >= 24 && a.n <= 38 && a.maxGap < 13 * SEC && a.stopped, `合図あり：10秒ごと（5分で ${a.n}回・最長 ${a.maxGap}ms）`);
  const b = await poll({ live: false });
  ok(b.n >= 60 && b.n <= 95 && b.maxGap < 8 * SEC, `合図なし：4秒ごと（5分で ${b.n}回）`);
  // 読みなおしの 間は 10秒±20%＝いちばん 短くて ちょうど 8秒。8秒ごとだと 同じ時刻に かさなり たまに 落ちるので 7秒ごとで 見る
  const d = await poll({ live: true, answerEvery: 7 * SEC });
  ok(d.n === 0 && d.maxGap <= 8 * SEC, `状態を 7秒ごとに 受け取っていれば 読みなおさない（${d.n}回）`);
  const e = await poll({ live: true, fail: true });
  ok(e.n <= 20 && e.n >= 8 && e.maxGap < 26 * SEC, `失敗：間を のばす（5分で ${e.n}回・最長 ${e.maxGap}ms）`);
}
ok(P.DUEL_POLL_LIVE_MS * 1.2 < 30 * SEC && P.DUEL_POLL_CAP_MS * 1.25 < 30 * SEC, 'どの間かくも サーバの 30秒（いなくなった あつかい）より みじかい');

if (bad) { console.log(`\n${bad} 件 失敗`); process.exit(1); }
console.log('読みなおしの タイミング（町・対戦）: すべて OK');
