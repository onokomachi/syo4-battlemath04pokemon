#!/usr/bin/env node
/**
 * セーブの送りかた・記録の問題文の検査（services/portal.ts。2026-12-11）。
 *   node scripts/verify-save-sync.mjs
 *
 * 見るもの：
 *   1. セーブの形 v2（gzip＋base64）：bm_adventure_v1 も gz に入り keys は空（2026-12-29〜。クラス対戦は create2/join2 でレベルを直接わたす）／
 *      ほどくと 元どおり／v1・前の形（keys に bm_adventure_v1＋gz）も読める／古いサーバ向けに keys に残せる（keepAdventurePlain）／
 *      CompressionStream が無い端末は v1 で送る／ほどけない端末は null（セーブをこわさない）
 *   2. 道場の1問ごとの記録は きょうの分・最新50件だけに（mastery・review は そのまま）
 *   3. 区切り（checkpoint）で送る：2分あける・あいていなければ あいたとき1回・保険（plain）は5分・force は あけない・
 *      同じ中身は 送らない・失敗したら バックオフ（15秒〜）
 *   4. 記録の問題文：正解は「れんしゅう：」のはじめだけ・まちがい・とちゅうでやめたは 問題文つき・テストは そのまま
 *      （サーバのスタミナ集計 _sanmon_ev が 正解の label の「れんしゅう：」「ふくしゅう：」を見る）
 *   5. クラス対戦中は 記録の送信を ためる（holdLearningSync）：終わった・出た／画面を閉じた／通信の失敗／閉じて開きなおす の
 *      どれでも 1問も失わず、成功した送信の中で 同じ記録が 2回 出ない。長くても5分で送る
 *   6. 記録の送信は 最初の未送信の1問から 約30秒で まとめて1回（あとの答えで のびない）・短い指定は 早まる・
 *      画面を閉じるときは すぐ keepalive・失敗中は バックオフより 早く送らない
 */
import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);

// ---- 端末の入れ物 ----
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
  key: (i) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; },
};
const smem = new Map();
globalThis.sessionStorage = { getItem: (k) => smem.get(k) ?? null, setItem: (k, v) => { smem.set(k, String(v)); }, removeItem: (k) => { smem.delete(k); } };
globalThis.window = globalThis;
globalThis.location = { hash: '', search: '', href: 'https://x.test/', origin: 'https://x.test' };
globalThis.document = { addEventListener() {}, removeEventListener() {}, hidden: false };

// 時計・タイマー・通信を 手でうごかす
const realSetTimeout = globalThis.setTimeout;
let now = Date.now();   // コードの中の new Date()（きょうの0時）は 本物の時計。ずらすのは 数分だけ
Date.now = () => now;
const settle = () => new Promise((r) => realSetTimeout(r, 40));   // 圧縮（ストリーム）と 通信が おわるのを 待つ
const timers = [];
globalThis.setTimeout = (fn, ms) => { const t = { fn, at: now + ms }; timers.push(t); return t; };
globalThis.clearTimeout = (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); };
const runTimers = async () => { // いま来た時刻のタイマーを 動かす
  for (const t of [...timers]) if (t.at <= now) { timers.splice(timers.indexOf(t), 1); await t.fn(); }
  await settle();
};
const calls = [];
let failPut = false;
let failSync = false;
const sent = [];   // 成功した sync_events の event_id（サーバに 届いたもの）
globalThis.fetch = async (url, init) => {
  const fn = String(url).split('/rpc/')[1];
  const body = JSON.parse(init.body);
  calls.push({ fn, body, keepalive: init.keepalive === true });
  if (fn === 'sanmon_save_put') return { ok: !failPut, status: failPut ? 504 : 200, json: async () => !failPut };
  if (fn === 'sync_events') {
    if (failSync) return { ok: false, status: 504, text: async () => 'x', json: async () => ({}) };
    sent.push(...body.p_events.map((e) => e.event_id));
    return { ok: true, status: 200, text: async () => String(body.p_events.length), json: async () => body.p_events.length };
  }
  return { ok: true, status: 200, json: async () => ({}) };
};

const out = path.join(os.tmpdir(), `sanmon-portal-${process.pid}.cjs`);
esbuild.buildSync({
  entryPoints: [path.join(root, 'services/portal.ts')], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'error',
  define: { 'import.meta.env': '{"VITE_SUPABASE_URL":"https://x.test","VITE_SUPABASE_PUBLISHABLE_KEY":"k"}', 'import.meta': '{"env":{"VITE_SUPABASE_URL":"https://x.test","VITE_SUPABASE_PUBLISHABLE_KEY":"k"}}' },
});
const bundled = fs.readFileSync(out);
// 名乗ってから 読みこむ（とちゅうで 名乗ると セーブが 入れかわり、読みなおすまで 送らない＝saveProfile.ts の profileStale）
mem.set('lak_student_v1', JSON.stringify({ studentId: 'stu-1', joinCode: '4-2', number: 3 }));
const portal = req(out);
/** ページを 開きなおした ときの 新しい モジュール（ためた状態は 消え、端末の 記録と 送ったしるしは 残る） */
const reload = () => { delete req.cache[out]; fs.writeFileSync(out, bundled); const m = req(out); fs.rmSync(out, { force: true }); return m; };

let fails = 0;
const ok = (c, m) => { if (!c) { console.log(`✗ ${m}`); fails++; } };

// ---- 1. セーブの形 ----
const adventure = JSON.stringify({ owned: [{ uid: 'a', defId: 'm1', level: 12 }] });
const big = JSON.stringify(Array.from({ length: 400 }, (_, i) => ({ i, text: `ぼうけんの きろく ${i} ` + 'あ'.repeat(30) })));
const data = { bm_adventure_v1: adventure, fb_skill_mastery_v1: big, bm_srs_items: big, battleMathLearningRecords: big };
const v2 = await portal.packSave(123, data);
ok(v2.v === 2 && typeof v2.gz === 'string' && v2.gz.length > 0, 'packSave：v2（gz）で送る');
ok(Object.keys(v2.keys).length === 0, 'packSave：bm_adventure_v1 も gz に入る（keys は空）');
ok(JSON.stringify(v2).length < JSON.stringify({ savedAt: 123, keys: data }).length / 3, `packSave：小さくなる（${JSON.stringify(v2).length} < ${JSON.stringify({ keys: data }).length}）`);
const back = await portal.unpackSave(v2);
ok(back && Object.keys(data).every((k) => back[k] === data[k]) && Object.keys(back).length === Object.keys(data).length, 'unpackSave：ほどくと 元どおり');
{
  // 前の形（keys に bm_adventure_v1＋のこりは gz）で サーバに ある セーブも 読める
  const rest = await portal.packSave(1, { bm_srs_items: big });
  const prevForm = await portal.unpackSave({ keys: { bm_adventure_v1: adventure }, gz: rest.gz });
  ok(prevForm && prevForm.bm_adventure_v1 === adventure && prevForm.bm_srs_items === big, 'unpackSave：前の形（keys＋gz）も 読める');
}
const v1 = await portal.unpackSave({ keys: data });
ok(v1 && Object.keys(data).every((k) => v1[k] === data[k]), 'unpackSave：古い形（v1。gz なし）も 読める');
{
  const C = globalThis.CompressionStream; const D = globalThis.DecompressionStream;
  delete globalThis.DecompressionStream;
  ok((await portal.unpackSave(v2)) === null, 'unpackSave：ほどけない端末は null（セーブをこわさない）');
  ok(Object.keys((await portal.unpackSave({ keys: data })) ?? {}).length === 4, 'unpackSave：v1 は ほどけない端末でも 読める');
  globalThis.DecompressionStream = D;
  delete globalThis.CompressionStream;
  const old = await portal.packSave(5, data);
  ok(old.v === undefined && old.gz === undefined && Object.keys(old.keys).length === 4, 'packSave：CompressionStream が無い端末は v1（そのまま）で送る');
  globalThis.CompressionStream = C;
}
ok((await portal.unpackSave({ keys: {}, gz: 'ぜんぜん base64 ではない' })) === null, 'unpackSave：こわれた gz は null（落ちない）');

// ---- 2. 道場の記録 ----
{
  const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
  const mk = (n, ts) => Array.from({ length: n }, (_, i) => ({ id: `l${i}`, ts: ts - i, moduleId: 'm', skillId: 's', label: 'x', correct: true }));
  const dojo = { state: { logs: mk(200, t0.getTime() - 86_400_000), mastery: { s: { attempts: 9, corrects: 9, perfectStreak: 5 } }, review: { s: { box: 3 } } }, version: 0 };
  const slim = JSON.parse(portal.slimDojo('bm_dojo_gaisu', JSON.stringify(dojo)));
  ok(slim.state.logs.length === 50, `道場の記録は 最新50件（${slim.state.logs.length}）`);
  ok(JSON.stringify(slim.state.mastery) === JSON.stringify(dojo.state.mastery) && JSON.stringify(slim.state.review) === JSON.stringify(dojo.state.review), '道場：mastery・review は そのまま');
  const todayLogs = mk(80, now);
  const slim2 = JSON.parse(portal.slimDojo('bm_dojo_gaisu', JSON.stringify({ ...dojo, state: { ...dojo.state, logs: todayLogs } })));
  ok(slim2.state.logs.length === 80, 'きょうの分が 50件を こえるときは きょうの分を のこす（dojoTodaySkillCount の数が かわらない）');
  const small = JSON.stringify({ state: { logs: mk(10, now), mastery: {}, review: {} } });
  ok(portal.slimDojo('bm_dojo_gaisu', small) === small, '50件いかは そのまま');
  ok(portal.slimDojo('bm_dojo_learned_skills', 'x') === 'x' && portal.slimDojo('bm_adventure_v1', 'y') === 'y', '道場の記録いがいは さわらない');
  ok(portal.slimDojo('bm_dojo_gaisu', 'こわれた') === 'こわれた', 'こわれた道場の記録は そのまま（落ちない）');
}

// ---- 4. 記録の問題文 ----
mem.set('fb_problem_logs_v1', JSON.stringify([
  { id: 'p1', ts: 1, mode: 'practice', subTopic: '÷1けた', question: '{72} ÷ 3 = □', userAnswer: '24', correct: true },
  { id: 'p2', ts: 2, mode: 'practice', subTopic: '÷1けた', question: '{72} ÷ 3 = □', userAnswer: '23', correct: false },
  { id: 'p3', ts: 3, mode: 'review', subTopic: '÷1けた', question: '{9} ÷ 3 = □', userAnswer: '3', correct: true },
  { id: 'p4', ts: 4, mode: 'battle', subTopic: '÷1けた', question: '{8} ÷ 2 = □', userAnswer: '4', correct: true },
  { id: 'p5', ts: 5, mode: 'speed', subTopic: '÷1けた', question: '{8} ÷ 2 = □', userAnswer: '5', correct: false },
]));
mem.set('fb_test_records_v1', JSON.stringify([{ id: 't1', ts: 9, mode: 'ぜんぶ', setName: '1. 大きい数のしくみ', omoteScore: 50, omoteMax: 100, uraScore: 20, uraMax: 50, total: 70, totalMax: 150, steps: [] }]));
{
  const logs = portal.toLogs();
  const by = Object.fromEntries(logs.map((l) => [l.id, l]));
  ok(by.p1.label === 'れんしゅう：', `正解（れんしゅう）：はじめだけ「れんしゅう：」（${by.p1.label}）`);
  ok(by.p3.label === 'ふくしゅう：', `正解（ふくしゅう）：はじめだけ「ふくしゅう：」（${by.p3.label}）`);
  ok(by.p4.label === 'バトル：', '正解（バトル）：はじめだけ');
  ok(by.p2.label === 'れんしゅう：72 ÷ 3 = □', `まちがい：問題文つき（${by.p2.label}）`);
  ok(by.p5.label === 'デュエル：8 ÷ 2 = □', 'まちがい（デュエル）：問題文つき');
  const t = logs.find((l) => l.id.startsWith('test-'));
  ok(t && /^本番テスト（1\. 大きい数のしくみ ぜんぶ）70\/150点$/.test(t.label), `テストは そのまま（サーバが「（…」から 町を決める）。${t?.label}`);
  ok(by.p1.skillId === '÷1けた' && typeof by.p1.moduleId === 'string', 'skillId・moduleId は そのまま');
  // サーバのスタミナ集計の見かた：正解は label が 'れんしゅう：%' / 'ふくしゅう：%'
  ok(/^れんしゅう：/.test(by.p1.label) && /^ふくしゅう：/.test(by.p3.label), '正解の label が サーバの like「れんしゅう：%」「ふくしゅう：%」に 合う');
}

// ---- 3. 送りかた ----
mem.set('lak_student_v1', JSON.stringify({ studentId: 'stu-1', joinCode: '4-2', number: 3 }));
const puts = () => calls.filter((c) => c.fn === 'sanmon_save_put');
const setSave = (n) => mem.set('bm_adventure_v1', JSON.stringify({ owned: [], n }));
const MIN = 60_000;
setSave(1);
await portal.pushSave({ force: true });
ok(puts().length === 1, 'force：すぐ送る');
ok(puts()[0].body.p_data.v === 2 && puts()[0].body.p_data.gz, '送ったのは v2');
// 区切り：1分後（2分たっていない）→ 送らず、あいたとき1回
setSave(2); now += 1 * MIN;
portal.requestSaveCheckpoint();
await settle();
ok(puts().length === 1, '区切り：前の成功から 2分たっていなければ すぐは送らない');
ok(timers.length === 1, '区切り：捨てずに あいたときに 1回だけ送る（タイマー1つ）');
portal.requestSaveCheckpoint(); portal.requestSaveCheckpoint();
ok(timers.length === 1, '区切りを何度 呼んでも タイマーは 1つ');
// 保険（plain）：1分後は 送らない
await portal.pushSave();
ok(puts().length === 1, '保険（plain）：5分たつまでは 送らない');
// 2分以上たつ → タイマーが送る
now += 2 * MIN;
await runTimers();
ok(puts().length === 2, `あいたとき：タイマーが 1回送る（${puts().length}）`);
// 同じ中身は 送らない
now += 3 * MIN;
portal.requestSaveCheckpoint();
await settle();
await runTimers();
ok(puts().length === 2, '中身が同じなら 送らない');
// 保険：成功から 5分たって 変わっていれば 送る
setSave(3); now += 1 * MIN; // 前の成功から 約 4分
await portal.pushSave();
ok(puts().length === 2, '保険：4分では まだ');
now += 3 * MIN;
await portal.pushSave();
ok(puts().length === 3, '保険：5分たてば 送る');
// force は あけない
setSave(4);
await portal.pushSave({ force: true });
ok(puts().length === 4, 'force：あけない');
// 失敗 → バックオフ
failPut = true; setSave(5); now += 3 * MIN;
portal.requestSaveCheckpoint(); await settle();
const afterFail = puts().length;
ok(afterFail === 5, '区切り：あいていれば 送る（失敗する）');
setSave(6); now += 2_000;
portal.requestSaveCheckpoint(); await settle();
ok(puts().length === afterFail, '失敗のあと：すぐは 送りなおさない（バックオフ 15秒〜）');
await portal.pushSave({ force: true });
ok(puts().length === afterFail, '失敗中は force も 5秒に1回まで');
failPut = false; now += 30 * 1000 + 1;
for (const t of [...timers]) timers.splice(timers.indexOf(t), 1);
portal.requestSaveCheckpoint(); await runTimers(); await settle();
ok(puts().length >= afterFail + 1, '時間がたてば また送れる');

// ---- 古いサーバ（sanmon_pduel_create2 が無い）：bm_adventure_v1 を keys に残して 送りなおす ----
{
  failPut = false; now += 20 * MIN;
  const before = puts().length;
  await portal.pushSave({ force: true });
  const n1 = puts().length;
  portal.keepAdventurePlain();
  await portal.pushSave({ force: true });
  ok(puts().length === n1 + 1 && n1 >= before, '古いサーバ向け：中身が同じでも 形をかえて 送りなおす');
  const last = puts().at(-1).body.p_data;
  ok(last.keys.bm_adventure_v1 === mem.get('bm_adventure_v1') && last.gz, '古いサーバ向け：keys に bm_adventure_v1 が ふつうの文字列で入る');
}

// ---- 5. クラス対戦中は 記録の送信を ためる ----
{
  for (const t of [...timers]) timers.splice(timers.indexOf(t), 1);
  const SEC = 1000;
  const logs = [];
  let seq = 0;
  const add = (p = portal) => {
    seq += 1; now += SEC;
    logs.unshift({ id: `h${seq}`, ts: now, mode: 'speed', subTopic: '÷1けた', question: '{8} ÷ 2 = □', userAnswer: '4', correct: true });
    mem.set('fb_problem_logs_v1', JSON.stringify(logs));
    p.syncLearningToPortal();
    return `h${seq}`;
  };
  const syncs = () => calls.filter((c) => c.fn === 'sync_events').length;
  const pass = async (ms) => { now += ms; await runTimers(); await settle(); };
  const got = (ids) => ids.every((i) => sent.includes(i));
  mem.delete('fb_test_records_v1'); mem.set('fb_problem_logs_v1', '[]'); mem.delete('lak_sent_ts_sanmon'); sent.length = 0;

  // 終わったとき
  let release = portal.holdLearningSync();
  const a = [add(), add(), add()];
  await pass(30 * SEC);
  ok(syncs() === 0, '対戦中は 送らない');
  release(); release();
  await pass(3 * SEC);
  ok(syncs() === 1 && got(a), `対戦が 終わったら まとめて1回で送る（${syncs()}回）`);

  // 画面を閉じる・かくれる（wait=0）
  release = portal.holdLearningSync();
  const b = [add(), add()];
  portal.syncLearningToPortal(0);
  await pass(0);
  ok(got(b), '画面を閉じる・かくれるときは ためていても すぐ送る');
  release();

  // 長くても5分
  release = portal.holdLearningSync();
  const c = [add()];
  await pass(4 * 60 * SEC);
  ok(!got(c), '4分では まだ送らない');
  await pass(61 * SEC); await pass(2 * SEC);
  ok(got(c), '対戦が 長くても 5分で送る');
  release();

  // 出たとき（途中で部屋を出る＝release）に 通信が失敗 → バックオフで 送り直して 失わない
  release = portal.holdLearningSync();
  const d = [add(), add()];
  failSync = true;
  release();
  await pass(3 * SEC);
  ok(!got(d), '通信の失敗：まだ 届いていない');
  const n = syncs();
  await pass(1 * SEC);
  ok(syncs() === n, '失敗のあと すぐは 送りなおさない（バックオフ）');
  failSync = false;
  await pass(20 * SEC);
  ok(got(d), '通信が もどれば 送り直して 届く');

  // 送り直しの間に 次の対戦が 始まっても、やり直しは 止まらない
  failSync = true;
  const e = [add()];
  await pass(37 * SEC);   // まとめ送り（約30秒）が 失敗するまで
  release = portal.holdLearningSync();
  failSync = false;
  await pass(60 * SEC);
  ok(got(e), '失敗の やり直しは ためている間も 進む');
  release();

  // ためたまま ページを閉じた（送れなかった）→ 開きなおすと 送る
  portal.holdLearningSync();
  const f = [add(), add()];
  failSync = true;
  portal.syncLearningToPortal(0);   // 閉じるときの送信は 失敗
  await pass(0);
  for (const t of [...timers]) timers.splice(timers.indexOf(t), 1);   // ページが なくなる
  failSync = false;
  const again = reload();
  again.syncLearningToPortal(500);
  await pass(5 * SEC);
  ok(got(f), '閉じて 開きなおしても 失わない（端末の記録から 送る）');

  // 「待つ」送り（れんしゅう・テストの あと）
  const g = [add(again)];
  await again.syncLearningNow();
  ok(got(g), 'syncLearningNow：待つと 届いている');
  for (const t of [...timers]) timers.splice(timers.indexOf(t), 1);

  const all = [...a, ...b, ...c, ...d, ...e, ...f, ...g];
  ok(got(all) && new Set(sent).size === sent.length, `ぜんぶで ${all.length} 問：もれ0・二重0（届いた ${sent.length}）`);

  // ---- 6. まとめ送りの 待ち時間 ----
  const p = reload();
  failSync = false;
  const ask = () => add(p);
  const step = (ms) => pass(ms);

  // 最初の1問から 約30秒。あとの答えで のびない
  let n0 = syncs();
  const h = [];
  for (let i = 0; i < 4; i++) { h.push(ask()); await step(5 * SEC); }
  ok(syncs() === n0, '約20秒では まだ送らない');
  for (let i = 0; i < 4; i++) { h.push(ask()); await step(4 * SEC); }
  ok(syncs() === n0 + 1 && got(h.slice(0, 4)), `最初の1問から 約30秒で まとめて1回（${syncs() - n0}回）`);
  await step(37 * SEC);
  ok(got(h), '残りも 次のまとめで 届く');

  // 短い指定（500ms）は 早まる
  const i1 = [ask()];
  p.syncLearningToPortal(500);
  await step(1 * SEC);
  ok(got(i1), '500ms の指定は すぐ送る');

  // 画面を閉じる・かくれる：すぐ keepalive
  const j = [ask()];
  p.syncLearningToPortal(0);
  await step(0);
  ok(got(j) && calls.filter((c) => c.fn === 'sync_events').at(-1).keepalive, '閉じるときは すぐ keepalive で送る');

  // 予約ずみの送信は 対戦が 始まると ためる
  const k = [ask()];
  let release6 = p.holdLearningSync();
  await step(40 * SEC);
  ok(!got(k), '対戦の前に 予約した分も ためる');
  release6();
  await step(3 * SEC);
  ok(got(k), '対戦が終われば 送る');

  // 失敗中は、短い指定でも バックオフより 早く送らない
  failSync = true;
  const m = [ask()];
  n0 = syncs();
  for (let i = 0; i < 80 && syncs() === n0; i++) await step(500);
  ok(syncs() === n0 + 1, 'まとめ送りが 1回 失敗した');
  failSync = false;
  m.push(ask());
  p.syncLearningToPortal(500);
  await step(2 * SEC);
  ok(syncs() === n0 + 1, '失敗のあと：新しい答え・500ms の指定でも バックオフより 早く送らない');
  await step(10 * SEC);
  ok(got(m) && new Set(sent).size === sent.length, 'バックオフのあとに まとめて届く（二重0）');
}

if (fails) { console.log(`\n${fails} 件 失敗`); process.exit(1); }
console.log('セーブの送りかた・記録の問題文: すべて OK');
