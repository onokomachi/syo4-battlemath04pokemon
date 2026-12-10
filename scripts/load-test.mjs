#!/usr/bin/env node
/**
 * load-test.mjs — SANMON の負荷テスト（2026-12-10。通信障害対策。くわしくは docs/PORTAL.md「負荷テスト」）
 *
 * N人の子どもが SANMON で「ぼうけんのバトル・クラス対戦・記録の送信」をするのと同じ順番・間かくで、
 * **実際の関数（PostgREST の rpc）**を呼ぶ。毎分の 成功・失敗・かかった時間 を出す。
 *
 *   node scripts/load-test.mjs --dry --n 35                          # 空まわし：通信なし。仮想の時計で 回数の見こみだけ出す（すぐ終わる）
 *   node scripts/load-test.mjs --dry --n 140 --profile old           # 対策前のアプリの間かくで 数える
 *   node scripts/load-test.mjs --n 1 --minutes 0.25 --confirm-prod   # 1人・15秒だけ 本番に つなぐ（動作確認）
 *   node scripts/load-test.mjs --n 35 --minutes 8 --confirm-prod     # 本番 35人・8分（先生の了解のあと。夜に流す）
 *
 * ★本番のサーバに負荷をかける。**デモの学級（classes.is_demo）の子だけ**を使う。
 *   子の id は scripts/load-test.students.json（git に入れない。.gitignore ずみ）から読む。作りかたは docs/PORTAL.md の SQL。
 *   --confirm-prod が無いと、--dry 以外は 動かない。1人あたり 1 台の 仮想の端末（device_key は loadtest-…）。
 * ★デモの子は 31人。N が 31 をこえたら 同じ子を 何人かで 共有する（クラス対戦は 同じ子が同時に 2試合に ならないようにする）。
 *   同じ子の行（sanmon_pools_cache など）への書きこみが 少し多くなるので、DB には やや きびしい側の 見積もりになる。
 * 流したあとは scripts/load-test-cleanup.sql で テストの行を消す（デモの学級の 子の記録・セーブ・部屋だけ）。
 *
 * 子どもの動き（--profile で アプリの間かくを きりかえる。new＝この修正のあと／old＝修正のまえ）：
 *   ・はじめ：portal_app_config・app_open_for・sanmon_modes・sanmon_status・sanmon_save_get
 *   ・ぼうけんのバトル：sanmon_spend → status（old は modes も）→ 約8問（12〜25秒ごと）→ 記録は答えるたび sync_events（2秒まとめ）
 *   ・クラス対戦（ペア）：セーブ送り → sanmon_pduel_create／sanmon_duel_list → sanmon_pduel_join → 毎ターン sanmon_pduel_answer ＋ sanmon_duel_state の読みなおし
 *     （合図 Realtime は つながっている前提で、相手が答えたら 0.3秒後に 1回 読みなおす）
 *   ・セーブ送り：60秒ごと（old は 失敗しても同じ間かく。new は 30秒あけ・失敗は バックオフ）
 *   ・モードの読みなおし：old 2分ごと／new 2分ごと（ばらつき・失敗でのばす）
 *   ・画面にもどる（--visit-sec 秒に1回。既定 120秒。2026-12-10 の実測は 1人あたり app_config 0.5回/分）：app_open_for・status・modes・portal_app_config（new は 60秒以内なら status/modes を省く）
 * 出力：毎分の表（回数・失敗・p50/p95/max ミリ秒）と、最後に 関数ごとの表。--out DIR に JSON も書く。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- 引数
function parseArgs(argv) {
  const a = { n: 35, minutes: 8, profile: 'new', dry: false, confirm: false, saveKb: 100, duelShare: 0.5, visitSec: 120, seed: 1, kitCache: false, out: '', students: '', maxInflight: 400, timeoutMs: 15000, url: '', key: '' };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    const v = () => argv[++i];
    if (k === '--dry') a.dry = true;
    else if (k === '--confirm-prod') a.confirm = true;
    else if (k === '--kit-cache') a.kitCache = true;
    else if (k === '--n') a.n = Number(v());
    else if (k === '--minutes') a.minutes = Number(v());
    else if (k === '--profile') a.profile = v();
    else if (k === '--save-kb') a.saveKb = Number(v());
    else if (k === '--seed') a.seed = Number(v());
    else if (k === '--duel-share') a.duelShare = Number(v());
    else if (k === '--visit-sec') a.visitSec = Number(v());
    else if (k === '--out') a.out = v();
    else if (k === '--students') a.students = v();
    else if (k === '--max-inflight') a.maxInflight = Number(v());
    else if (k === '--timeout-ms') a.timeoutMs = Number(v());
    else if (k === '--url') a.url = v();
    else if (k === '--key') a.key = v();
    else if (k === '-h' || k === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]); process.exit(0); }
    else { console.error(`知らない引数: ${k}`); process.exit(2); }
  }
  if (!['new', 'old'].includes(a.profile)) { console.error('--profile は new か old'); process.exit(2); }
  if (!(a.n >= 1 && a.n <= 1000)) { console.error('--n は 1〜1000'); process.exit(2); }
  if (!(a.minutes > 0 && a.minutes <= 60)) { console.error('--minutes は 0〜60'); process.exit(2); }
  return a;
}
const args = parseArgs(process.argv);

// ---------------------------------------------------------------- アプリの間かく
const PROFILES = {
  old: {
    // 修正のまえ（2026-12-09 の本番アプリ）
    flushDebounceMs: 2000,
    saveIntervalMs: 60_000, saveMinGapMs: 0, saveBackoff: false,
    duelPollLiveMs: 5000, duelPollMs: 2000, lobbyPollLiveMs: 10_000,
    afterBattle: { status: true, modes: true },     // バトルのあと status と modes を読む
    spendRefresh: { status: true, modes: true },    // sanmon_spend のあと status と modes
    modesPollMs: 120_000, modesBackoff: false,
    visibleMinAwayMs: 0, statusMinGapMs: 0, modesMinGapMs: 0,
    syncBackoff: false,
  },
  new: {
    // この修正のあと
    flushDebounceMs: 2000,
    saveIntervalMs: 60_000, saveMinGapMs: 30_000, saveBackoff: true,
    duelPollLiveMs: 10_000, duelPollMs: 4000, lobbyPollLiveMs: 15_000,
    afterBattle: { status: true, modes: true },     // ただし 8秒／30秒以内に読んでいれば 省く（下の gap）
    spendRefresh: { status: true, modes: false },
    modesPollMs: 120_000, modesBackoff: true,
    visibleMinAwayMs: 60_000, statusMinGapMs: 8000, modesMinGapMs: 30_000,
    syncBackoff: true,
  },
};
const P = PROFILES[args.profile];

// ---------------------------------------------------------------- 時計（本物／仮想）
function makeClock(virtual) {
  if (!virtual) {
    return { now: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)), run: async (p) => p, virtual: false };
  }
  let t = 0; let seq = 0; const q = [];
  const sleep = (ms) => new Promise((resolve) => { q.push({ at: t + Math.max(0, ms), seq: seq++, resolve }); });
  const run = async (until) => {
    // いちばん近い 時計を 進めながら、各ステップのあとに 他の 非同期の処理が 終わるのを まつ
    const tick = () => new Promise((r) => setImmediate(r));
    for (;;) {
      await tick(); await tick();
      if (!q.length) break;
      q.sort((x, y) => x.at - y.at || x.seq - y.seq);
      const e = q.shift();
      if (e.at > until) { q.length = 0; break; }
      t = e.at; e.resolve();
    }
  };
  return { now: () => t, sleep, run, virtual: true };
}
const clock = makeClock(args.dry);

// ---------------------------------------------------------------- 乱数（--seed で同じ動きにする）
let rs = (args.seed >>> 0) || 1;
const rnd = () => { rs ^= rs << 13; rs >>>= 0; rs ^= rs >>> 17; rs ^= rs << 5; rs >>>= 0; return rs / 4294967296; };
const rint = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const jit = (ms, r = 0.2) => Math.round(ms * (1 - r + rnd() * 2 * r));
const backoff = (fails, base, cap) => jit(Math.min(cap, base * 2 ** Math.min(fails, 20)), 0.25);

// ---------------------------------------------------------------- 接続・子の id
function loadEnvLocal() {
  const out = {};
  try {
    for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch { /* なくてよい */ }
  return out;
}
const envLocal = loadEnvLocal();
const SUPABASE_URL = args.url || process.env.LT_SUPABASE_URL || process.env.VITE_SUPABASE_URL || envLocal.VITE_SUPABASE_URL || '';
const SUPABASE_KEY = args.key || process.env.LT_SUPABASE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || envLocal.VITE_SUPABASE_PUBLISHABLE_KEY || '';
const ORIGIN = 'https://syo4-battlemath04pokemon.vercel.app';

if (!args.dry) {
  if (!args.confirm) { console.error('本番に つなぐので --confirm-prod が いります（--dry なら 通信なし）'); process.exit(2); }
  if (!SUPABASE_URL || !SUPABASE_KEY) { console.error('VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY（.env.local か 環境変数 LT_SUPABASE_URL・LT_SUPABASE_KEY）が ありません'); process.exit(2); }
}

function loadStudents() {
  // 空まわしは 見積もりのため、人数ぶんの ちがう ふりの id を作る（本番のデモの子は 31人。実際の実行では 共有になる）
  if (args.dry) return Array.from({ length: Math.max(31, args.n) }, (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`);
  const f = args.students || path.join(root, 'scripts/load-test.students.json');
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { console.error(`${f} が 読めません（作りかた：docs/PORTAL.md の「負荷テスト」の SQL）`); process.exit(2); }
  if (j.class !== 'demo' || !Array.isArray(j.ids) || !j.ids.length || !j.ids.every((x) => /^[0-9a-f-]{36}$/.test(x))) {
    console.error('students.json は {"class":"demo","ids":[…uuid…]} の形（デモの学級の子だけ）'); process.exit(2);
  }
  return j.ids;
}
const STUDENTS = loadStudents();

// ---------------------------------------------------------------- 通信と集計
const stats = { minutes: new Map(), byFn: new Map() };
let inflight = 0;
const waiters = [];
async function acquire() { if (inflight < args.maxInflight) { inflight++; return; } await new Promise((r) => waiters.push(r)); inflight++; }
function release() { inflight--; const w = waiters.shift(); if (w) w(); }

function record(fn, ok, status, ms, t0) {
  const m = Math.floor((t0 - startAt) / 60000);
  let b = stats.minutes.get(m);
  if (!b) { b = { n: 0, ok: 0, fail: 0, s504: 0, s5xx: 0, timeout: 0, other: 0, lat: [] }; stats.minutes.set(m, b); }
  b.n++; b.lat.push(ms);
  if (ok) b.ok++; else {
    b.fail++;
    if (status === 504) b.s504++; else if (status >= 500) b.s5xx++; else if (status === 0) b.timeout++; else b.other++;
  }
  let f = stats.byFn.get(fn);
  if (!f) { f = { n: 0, fail: 0, lat: [] }; stats.byFn.set(fn, f); }
  f.n++; f.lat.push(ms); if (!ok) f.fail++;
}

/** rpc：失敗（HTTP 4xx/5xx・時間切れ）も 数える。サーバが「だめ」と返す業務上の拒否（スタミナ不足など）は ok:false の JSON ではなく 本文で返るので 成功あつかい */
async function rpc(fn, body) {
  const t0 = clock.now();
  if (args.dry) {
    await clock.sleep(5 + rnd() * 25);
    record(fn, true, 200, clock.now() - t0, t0);
    return { ok: true, data: fakeData(fn, body) };
  }
  await acquire();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), args.timeoutMs);
  const w0 = performance.now();
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: ctrl.signal,
    });
    const text = await res.text();
    const ms = Math.round(performance.now() - w0);
    // 400（raise exception）は サーバが働いた上での拒否（へやが閉じた・スタミナ不足など）。5xx と 時間切れだけを失敗に数える
    const ok = res.ok || (res.status >= 400 && res.status < 500);
    record(fn, ok, res.status, ms, t0);
    let data = null; try { data = JSON.parse(text); } catch { /* 空 */ }
    return { ok: res.ok, rejected: !res.ok && ok, status: res.status, data, message: !res.ok ? (data?.message ?? text.slice(0, 100)) : null };
  } catch {
    record(fn, false, 0, Math.round(performance.now() - w0), t0);
    return { ok: false, status: 0, data: null, message: 'timeout/network' };
  } finally { clearTimeout(timer); release(); }
}

// 空まわし用の ふりの 返事
const fakeRooms = [];
function fakeData(fn, body) {
  switch (fn) {
    case 'sanmon_status': return { stamina: 50, towns: {}, earned_today: 0, apps: {} };
    case 'sanmon_modes': return {};
    case 'sanmon_spend': return { ok: true, stamina: 40, town: 0 };
    case 'sanmon_duel_list': return { lobby: 'sanmon-lobby-x', mine: null, rooms: fakeRooms.map((r) => ({ id: r.id, host_number: 1, party_size: 3 })) };
    case 'sanmon_pduel_create': { const r = { id: `d-${fakeRooms.length}-${Math.floor(rnd() * 1e6)}`, host: body.p_student_id, t: Date.now() }; fakeRooms.push(r); return { id: r.id, status: 'waiting', round: 0, role: 'host' }; }
    case 'sanmon_pduel_join': { const i = fakeRooms.findIndex((r) => r.id === body.p_duel_id); if (i >= 0) fakeRooms.splice(i, 1); return { id: body.p_duel_id, status: 'playing', round: 1, role: 'guest', my_answered: false }; }
    default: return {};
  }
}

// ---------------------------------------------------------------- 仮想の子ども
const MONS = ['boss-001', 'boss-002', 'boss-003', 'boss-004', 'boss-005', 'boss-006', 'boss-007', 'boss-008', 'boss-009', 'boss-010', 'boss-011', 'boss-012'];
const SUBTOPICS = ['大きい数のいろいろな見方', 'グラフのくふう', '商に0がたつわり算', '三角じょうぎの角', '小数のひき算(空位に注意)', '□に入る数字は'];
const runId = Math.floor(Date.now() / 1000).toString(36);
const uidsOf = (sid) => Array.from({ length: 5 }, (_, i) => `lt-${sid.slice(0, 8)}-${i}`);

function seedSave(sid) {
  const owned = uidsOf(sid).map((uid, i) => ({ uid, defId: MONS[i % MONS.length], level: 8 + i }));
  const keys = { bm_adventure_v1: JSON.stringify({ owned }) };
  // 本物の保存の大きさに ちかづける（ぜんぶ ダミーの文字）
  const pad = Math.max(0, Math.round(args.saveKb * 1000 - JSON.stringify(keys).length));
  keys.bm_loadtest_pad = 'x'.repeat(pad);
  return { savedAt: Date.now(), keys };
}

const duelBusy = new Set();       // クラス対戦に 出ている 子（同じ子が 同時に 2試合に ならない）
const waitingRooms = [];          // { id, hostSid }
const live = new Set();
let startAt = 0; let endAt = 0;
const lastAt = () => clock.now();

async function kid(idx, sid) {
  const dev = `loadtest-${runId}-${idx}`;
  let evN = 0; let queue = []; let flushTimer = null; let syncFails = 0;
  let saveFails = 0; let saveNextAt = 0; let lastStatusAt = -1e9; let lastModesAt = -1e9; let hiddenAt = 0;
  const alive = () => clock.now() < endAt;
  const sleep = async (ms) => { if (alive()) await clock.sleep(Math.min(ms, Math.max(0, endAt - clock.now()))); };

  const doStatus = async (force = false) => { if (force || clock.now() - lastStatusAt >= P.statusMinGapMs) { lastStatusAt = clock.now(); await rpc('sanmon_status', { p_student_id: sid }); } };
  const doModes = async (force = false) => { if (force || clock.now() - lastModesAt >= P.modesMinGapMs) { lastModesAt = clock.now(); await rpc('sanmon_modes', { p_student_id: sid }); } };

  const flush = async () => {
    flushTimer = null;
    const batch = queue; queue = [];
    if (!batch.length) return;
    const r = await rpc('sync_events', { p_device_key: dev, p_app_id: 'sanmon', p_student_id: sid, p_events: batch });
    if (!r.ok && !r.rejected) { queue = batch.concat(queue); syncFails++; scheduleFlush(P.syncBackoff ? backoff(syncFails - 1, 5000, 120_000) : 2000); } else syncFails = 0;
  };
  const scheduleFlush = (ms) => {
    if (flushTimer || !alive()) return;
    flushTimer = true;
    void clock.sleep(jit(ms)).then(() => { if (alive()) return flush(); flushTimer = null; });
  };
  const answerEvent = (label) => {
    evN++;
    queue.push({ event_id: `lt-${runId}-${idx}-${evN}`, skill_id: SUBTOPICS[evN % SUBTOPICS.length], module_id: 'div1', label, correct: rnd() < 0.7, mistakes: rnd() < 0.3 ? 1 : 0, abandoned: false, ts: Date.now() });
    scheduleFlush(P.flushDebounceMs);
  };

  // セーブ送り（60秒ごと）
  const saveLoop = async () => {
    await sleep(jit(30_000, 0.5));
    while (alive()) {
      if (clock.now() >= saveNextAt) {
        const r = await rpc('sanmon_save_put', { p_student_id: sid, p_data: seedSave(sid) });
        if (r.ok) { saveFails = 0; saveNextAt = clock.now() + (P.saveMinGapMs ? jit(P.saveMinGapMs) : 0); }
        else { saveFails++; if (P.saveBackoff) saveNextAt = clock.now() + backoff(saveFails - 1, 15_000, 600_000); }
      }
      await sleep(jit(P.saveIntervalMs));
    }
  };
  // モードの読みなおし
  const modesLoop = async () => {
    let fails = 0;
    await sleep(jit(P.modesPollMs));
    while (alive()) {
      const r = await rpc('sanmon_modes', { p_student_id: sid });
      lastModesAt = clock.now();
      if (r.ok) fails = 0; else fails++;
      await sleep(P.modesBackoff && fails ? backoff(fails, P.modesPollMs, 300_000) : jit(P.modesPollMs));
    }
  };
  // 画面にもどる（3〜5分に1回）
  const visLoop = async () => {
    while (alive()) {
      await sleep(rint(Math.round(args.visitSec * 750), Math.round(args.visitSec * 1250)));
      if (!alive()) return;
      hiddenAt = clock.now() - rint(20_000, 120_000);
      const away = clock.now() - hiddenAt;
      await rpc('app_open_for', { p_student_id: sid, p_origin: ORIGIN });
      if (!args.kitCache) await rpc('portal_app_config', { p_origin: ORIGIN });
      if (away >= P.visibleMinAwayMs) { await doStatus(); await doModes(); }
    }
  };

  // ぼうけんのバトル 1回
  const battle = async () => {
    const sp = await rpc('sanmon_spend', { p_student_id: sid, p_event_id: `lt-battle-${runId}-${idx}-${evN}-${Math.floor(rnd() * 1e9)}`, p_amount: 5, p_reason: 'wild@div1' });
    if (P.spendRefresh.status) await doStatus(true);
    if (P.spendRefresh.modes) await doModes(true);
    const problems = rint(6, 10);
    for (let i = 0; i < problems && alive(); i++) { await sleep(rint(12_000, 25_000)); answerEvent(`バトル：負荷テスト${i}`); }
    await sleep(rint(2000, 4000));
    if (P.afterBattle.status) await doStatus();
    if (P.afterBattle.modes) await doModes();
    return sp;
  };

  // クラス対戦 1試合
  const duel = async () => {
    if (duelBusy.has(sid)) return false;
    duelBusy.add(sid);
    let active = false;
    try {
      const uids = uidsOf(sid).slice(0, 3);
      // へやの一覧を 見ながら 10〜40秒 まよう（保険の読みなおしの間かくで list）。入れる へやが あれば 入る
      let room = null;
      const dwellEnd = clock.now() + rint(10_000, 40_000);
      do {
        const lobby = await rpc('sanmon_duel_list', { p_student_id: sid });
        if (args.dry) { const f = fakeRooms.find((r) => r.host !== sid); room = f ? { id: f.id } : null; }
        else room = (lobby.data?.rooms ?? []).find((r) => r.party_size === 3 && !r.id.startsWith('x')) ?? null;
        if (room) break;
        if (clock.now() < dwellEnd) await sleep(jit(P.lobbyPollLiveMs));
      } while (alive() && clock.now() < dwellEnd);
      let view; let duelId;
      if (room) {
        await rpc('sanmon_save_put', { p_student_id: sid, p_data: seedSave(sid) });
        const j = await rpc('sanmon_pduel_join', { p_student_id: sid, p_duel_id: room.id, p_uids: uids });
        if (!j.ok) return true;
        view = j.data; duelId = room.id;
      } else {
        await rpc('sanmon_save_put', { p_student_id: sid, p_data: seedSave(sid) });
        const c = await rpc('sanmon_pduel_create', { p_student_id: sid, p_uids: uids, p_size: 3 });
        if (!c.ok) return true;
        view = c.data; duelId = view?.id;
        if (!duelId) return true;
        // 相手が入るまで 保険の間かくで 読みなおす（合図で 気づく前提）
        const until = clock.now() + 45_000;
        while (alive() && clock.now() < until && view.status === 'waiting') {
          await sleep(jit(P.duelPollLiveMs));
          const st = await rpc('sanmon_duel_state', { p_student_id: sid, p_duel_id: duelId });
          if (!st.ok) continue;
          view = args.dry ? (fakeRooms.some((r) => r.id === duelId) ? view : { ...view, status: 'playing', round: 1 }) : st.data;
        }
        if (view.status === 'waiting') {
          await rpc('sanmon_duel_leave', { p_student_id: sid, p_duel_id: duelId });
          if (args.dry) { const i = fakeRooms.findIndex((r) => r.id === duelId); if (i >= 0) fakeRooms.splice(i, 1); }
          return true;
        }
      }
      // 試合：対戦中は 保険の読みなおしが ずっと 動く。それとは別に、相手が答えたとき（合図）に 1回 読みなおす
      active = true;
      void (async () => {
        while (active && alive()) {
          await sleep(jit(P.duelPollLiveMs));
          if (active && alive()) await rpc('sanmon_duel_state', { p_student_id: sid, p_duel_id: duelId });
        }
      })();
      const rounds = rint(5, 8);
      let round = 1;
      for (let r = 1; r <= rounds && alive(); r++) {
        await sleep(3000 + rint(1000, 3000));                       // カウントダウン
        await sleep(rint(3000, 10_000));                            // 考える
        await rpc('sanmon_pduel_answer', { p_student_id: sid, p_duel_id: duelId, p_round: round, p_correct: rnd() < 0.7, p_ms: rint(3000, 10_000) });
        answerEvent('デュエル：負荷テスト');
        await sleep(rint(1500, 8000));                              // 相手が答える（合図 → 0.3秒後に 読みなおし）
        await sleep(300);
        await rpc('sanmon_duel_state', { p_student_id: sid, p_duel_id: duelId });
        round++;
      }
      active = false;
      await doStatus(true);
      return true;
    } finally { active = false; duelBusy.delete(sid); }
  };

  // ---- はじまり
  await sleep(rint(0, Math.min(30_000, Math.round(args.minutes * 60_000 * 0.3))));   // 教室で 少しずつ 開く
  await rpc('portal_app_config', { p_origin: ORIGIN });
  await rpc('app_open_for', { p_student_id: sid, p_origin: ORIGIN });
  await Promise.all([doModes(true), doStatus(true)]);
  await rpc('sanmon_save_get', { p_student_id: sid });
  void saveLoop(); void modesLoop(); void visLoop();
  // ---- あとは ぼうけん と クラス対戦 を くりかえす（3回に1回が クラス対戦）
  let k = 0;
  while (alive()) {
    if (rnd() < args.duelShare) { const did = await duel(); if (!did) await battle(); } else await battle();
    k++;
    await sleep(rint(3000, 8000));
  }
  if (flushTimer) await flush();
  live.delete(idx);
}

// ---------------------------------------------------------------- 実行
const pct = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]); };
const pad = (s, n) => String(s).padStart(n);

function printMinute(m, b) {
  console.log(`${pad(m + 1, 3)}分  通信 ${pad(b.n, 5)}  成功 ${pad(b.ok, 5)}  失敗 ${pad(b.fail, 4)} (504:${b.s504} 5xx:${b.s5xx} 時間切れ:${b.timeout} 他:${b.other})  p50 ${pad(pct(b.lat, 0.5), 5)}ms  p95 ${pad(pct(b.lat, 0.95), 6)}ms  max ${pad(pct(b.lat, 1), 6)}ms`);
}

async function main() {
  const durMs = args.minutes * 60_000;
  console.log(`負荷テスト ${args.dry ? '【空まわし・通信なし・仮想の時計】' : '【本番につなぐ】'} n=${args.n} minutes=${args.minutes} profile=${args.profile} 子(デモ)=${STUDENTS.length}人${args.n > STUDENTS.length ? '（共有あり）' : ''}`);
  if (!args.dry) console.log(`接続先: ${new URL(SUPABASE_URL).host}`);
  // セーブを入れておく（対戦に モンスターが いるため）。デモの子は ふだん セーブを 持たない
  const used = [...new Set(Array.from({ length: args.n }, (_, i) => STUDENTS[i % STUDENTS.length]))];
  startAt = clock.now();
  if (!args.dry) { for (const sid of used) { const r = await rpc('sanmon_save_put', { p_student_id: sid, p_data: seedSave(sid) }); if (!r.ok) { console.error(`セーブを入れられません（${r.status} ${r.message}）。止めます`); process.exit(1); } } }
  startAt = clock.now(); endAt = startAt + durMs;
  const kids = [];
  for (let i = 0; i < args.n; i++) { live.add(i); kids.push(kid(i, STUDENTS[i % STUDENTS.length])); }
  // 毎分 出す
  let printed = 0;
  const reporter = (async () => {
    while (clock.now() < endAt + 5000) {
      await clock.sleep(60_000 > durMs ? Math.max(1000, durMs) : 60_000);
      const done = Math.floor((clock.now() - startAt) / 60000);
      for (; printed < done; printed++) { const b = stats.minutes.get(printed); if (b) printMinute(printed, b); }
      if (60_000 > durMs) break;
    }
  })();
  if (args.dry) await clock.run(endAt + 120_000);
  await Promise.all(kids);
  await reporter;
  const lastMin = Math.floor(Math.max(0, clock.now() - startAt - 1) / 60000);
  for (let m = printed; m <= lastMin; m++) { const b = stats.minutes.get(m); if (b) printMinute(m, b); }

  // 関数ごと
  console.log('\n関数ごと（回数・1分あたり・失敗・p50/p95/max ms）');
  const mins = Math.max(durMs / 60000, 1e-9);
  const rows = [...stats.byFn.entries()].sort((a, b) => b[1].n - a[1].n);
  let total = 0;
  const summary = { args: { n: args.n, minutes: args.minutes, profile: args.profile, dry: args.dry, students: STUDENTS.length }, byFn: {}, minutes: [] };
  for (const [fn, f] of rows) {
    total += f.n;
    console.log(`  ${fn.padEnd(22)} ${pad(f.n, 6)}回  ${pad((f.n / mins).toFixed(1), 7)}/分  失敗 ${pad(f.fail, 4)}  p50 ${pad(pct(f.lat, 0.5), 5)}  p95 ${pad(pct(f.lat, 0.95), 6)}  max ${pad(pct(f.lat, 1), 6)}`);
    summary.byFn[fn] = { n: f.n, perMin: +(f.n / mins).toFixed(2), fail: f.fail, p50: pct(f.lat, 0.5), p95: pct(f.lat, 0.95), max: pct(f.lat, 1) };
  }
  console.log(`  合計 ${total}回  ${(total / mins).toFixed(0)}/分  （1人あたり ${(total / mins / args.n).toFixed(2)}/分）`);
  summary.total = total; summary.perMin = +(total / mins).toFixed(1); summary.perKidPerMin = +(total / mins / args.n).toFixed(2);
  for (const [m, b] of [...stats.minutes.entries()].sort((a, b) => a[0] - b[0])) summary.minutes.push({ minute: m + 1, n: b.n, ok: b.ok, fail: b.fail, s504: b.s504, s5xx: b.s5xx, timeout: b.timeout, p50: pct(b.lat, 0.5), p95: pct(b.lat, 0.95), max: pct(b.lat, 1) });
  if (args.out) {
    fs.mkdirSync(args.out, { recursive: true });
    const f = path.join(args.out, `load-test-${args.dry ? 'dry-' : ''}${args.profile}-n${args.n}-${runId}.json`);
    fs.writeFileSync(f, JSON.stringify(summary, null, 2));
    console.log(`\n結果: ${f}`);
  }
  if (!args.dry) console.log('\n流したあとは scripts/load-test-cleanup.sql で テストの行を消す（device_key が loadtest- ではじまる記録・デモの子のセーブ・部屋）');
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
