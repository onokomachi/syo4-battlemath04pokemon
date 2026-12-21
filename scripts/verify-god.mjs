#!/usr/bin/env node
/**
 * ナンバリオン GOD の 検査（data/adventure/legendGod.ts・store/adventureStore.ts・apps/registry.ts）。
 *   node scripts/verify-god.mjs
 *
 * 見るもの：
 *  1. 表（GOD_UNITS）が 町の単元 15こ ぜんぶを 1回ずつ 持ち、3だんかい（7・4・4）に 分かれている
 *  2. すべての 出し方（app・round・level）が apps/registry.ts に あり、40回ずつ 問題が 作れる・サブトピックが その単元のもの
 *  3. 「いちばん上のレベル」は 機械で きまる：kind 'top' は そのアプリの ラウンドの 並びの さいごの ラウンド・さいごの レベル／'error' は エラーハンター
 *  4. 問題の 並び：その段の ひとまわりに 単元が ぜんぶ 出る・同じ単元が つづかない・苦手な単元が 多め・3だんかい あわせて 15単元ぜんぶ
 *  5. 強さ：HP・こうげき・時間・時計・しるしの 倍率が HELL・ほかの 伝説より 上（どんな 手持ちでも）
 *  6. 日づけ（日本時間）の 区切り・セーブの かたち（古いセーブでも 読める・2体目を ふやさない・称号）
 */
import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } };
globalThis.window = globalThis;
const bundle = (entry, name) => {
  const out = path.join(os.tmpdir(), `sanmon-${name}-${process.pid}.cjs`);
  esbuild.buildSync({ entryPoints: [path.join(root, entry)], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'error', jsx: 'automatic',
    define: { 'import.meta.env': '{}', 'import.meta': '{}' }, loader: { '.png': 'empty', '.css': 'empty' } });
  try { return req(out); } finally { fs.rmSync(out, { force: true }); }
};

const G = bundle('data/adventure/legendGod.ts', 'god');
const H = bundle('data/adventure/legendHell.ts', 'god-hell');
const { APP_ROUNDS } = bundle('apps/registry.ts', 'god-registry');
const { TOWNS } = bundle('data/adventure/towns.ts', 'god-towns');
const M = bundle('data/adventure/monsters.ts', 'god-monsters');
const A = bundle('data/adventure/abilities.ts', 'god-abilities');
const R = bundle('data/adventure/ranks.ts', 'god-ranks');
const { difficultyMap } = bundle('constants.ts', 'god-constants');
const store = bundle('store/adventureStore.ts', 'god-store');

let fails = 0;
const ok = (c, m) => { if (!c) { console.log(`✗ ${m}`); fails++; } };

// ---- 1. 表 ----
const townUnits = TOWNS.map((t) => t.unit);
ok(G.GOD_UNITS.length === townUnits.length, `GOD_UNITS は 町の単元 ${townUnits.length}こ（いま ${G.GOD_UNITS.length}）`);
for (const u of townUnits) ok(G.GOD_UNITS.filter((x) => x.unit === u).length === 1, `単元「${u}」が 表に ちょうど 1回`);
const stageCount = [0, 1, 2].map((s) => G.GOD_UNITS.filter((u) => u.stage === s).length);
ok(stageCount.join(',') === '7,4,4', `3だんかいの 単元の数は 7,4,4（いま ${stageCount}）`);
ok(G.GOD_UNITS.every((u) => u.entries.length >= 2), 'どの単元も 出し方が 2つ いじょう（いちばん上＋エラーハンター）');
ok(G.GOD_STAGES.length === 3, '変身は 3だんかい');

// ---- 2・3. 出し方 ----
let made = 0;
for (const u of G.GOD_UNITS) {
  const subs = (M.MONSTERS_BY_UNIT[u.unit] ?? []).map((m) => m.subtopic);
  ok(subs.length > 0, `${u.unit}: モンスターが いない`);
  for (const e of u.entries) {
    const tag = `${u.unit} ${e.app}/${e.round}${e.level ? '/' + e.level : ''}`;
    const rounds = APP_ROUNDS[e.app];
    const def = rounds?.[e.round];
    if (!def) { ok(false, `${tag}: registry に 無い`); continue; }
    ok(subs.includes(e.sub), `${tag}: サブトピック「${e.sub}」が その単元に 無い`);
    ok((difficultyMap[e.sub] ?? 0) >= 3, `${tag}: サブトピック「${e.sub}」の むずかしさが 3 みまん`);
    const levels = e.level ? [e.level] : def.levels;
    if (e.level) ok(def.levels.includes(e.level), `${tag}: レベルが ラウンドに 無い（${def.levels}）`);
    for (const l of levels) for (let i = 0; i < 40; i++) {
      try { if (!def.make(l)) throw new Error('空'); made++; } catch (err) { ok(false, `${tag}/${l}: 問題が 作れない ${err.message}`); break; }
    }
    // 機械で きまる「いちばん上」
    const keys = Object.keys(rounds);
    const nonError = keys.filter((k) => k !== 'error');
    if (e.kind === 'top') {
      const last = nonError[nonError.length - 1];
      ok(e.round === last, `${tag}: 'top' は そのアプリの さいごの ラウンド（${last}）`);
      ok(e.level === def.levels[def.levels.length - 1], `${tag}: 'top' は ラウンドの さいごの レベル（${def.levels[def.levels.length - 1]}）`);
    }
    if (e.kind === 'error') ok(e.round === 'error', `${tag}: 'error' は エラーハンターの ラウンド`);
    if (e.kind === 'extra') ok(!(e.round === 'error') && u.entries.some((x) => x !== e), `${tag}: 'extra' の つかいかた`);
  }
  // 単元に 'extra' が あるのは エラーハンターが 無いアプリ か、同じアプリを 2単元で 使うとき（hissan）だけ
  for (const e of u.entries.filter((x) => x.kind === 'extra')) {
    const hasError = !!APP_ROUNDS[e.app]?.error;
    ok(!hasError || e.app === 'hissan', `${u.unit}: 'extra' は エラーハンターの 無いアプリ（か hissan）だけ`);
  }
}
console.log(`  15単元の 出し方 ${G.GOD_UNITS.reduce((n, u) => n + u.entries.length, 0)}こ から 問題が ${made} 問 作れた`);

// ---- 4. 並び ----
const rng = (() => { let s = 12345; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
const unitOfSub = (sub) => G.GOD_UNITS.find((u) => u.entries.some((e) => e.sub === sub))?.unit;
const seen = new Set();
for (const stage of [0, 1, 2]) {
  const us = G.godUnitsOfStage(stage);
  const acc = Object.fromEntries(G.GOD_UNITS.map((u) => [u.unit, 0.9]));
  const weakName = us[us.length - 1].unit;
  acc[weakName] = 0.1;
  const deck = G.makeGodDeck(stage, acc, 3, rng);
  const weakN = G.godWeakUnits(stage, acc).length;
  const cycle = us.length + weakN;
  ok(deck.length === cycle * 3, `段${stage + 1}: 3まわりで ${cycle * 3} 問（いま ${deck.length}）`);
  const first = new Set(deck.slice(0, cycle).map((p) => unitOfSub(p.subTopic)));
  ok(us.every((u) => first.has(u.unit)), `段${stage + 1}: ひとまわり目に その段の 単元が ぜんぶ 出る`);
  for (const p of deck) seen.add(unitOfSub(p.subTopic));
  const counts = Object.fromEntries(us.map((u) => [u.unit, deck.filter((p) => unitOfSub(p.subTopic) === u.unit).length]));
  ok(counts[weakName] > Math.min(...Object.values(counts).filter((_, i) => us[i].unit !== weakName)), `段${stage + 1}: 苦手な単元（${weakName}）が 少し 多い（${counts[weakName]}）`);
  let run = 0;
  for (let i = 1; i < deck.length; i++) if (unitOfSub(deck[i].subTopic) === unitOfSub(deck[i - 1].subTopic)) run++;
  ok(run === 0, `段${stage + 1}: 同じ単元が つづく ところが ${run}か所`);
  for (const p of deck) {
    ok(p.type === 'guided' && p.data.guidedKind === 'app-round' && !!APP_ROUNDS[p.data.app]?.[p.data.round] && p.subTopic && p.data.question, `段${stage + 1}: 問題の かたちが おかしい`);
  }
  // いちばん上と エラーハンターが 交ごに 出る
  const u0 = us[0];
  const kinds = deck.filter((p) => unitOfSub(p.subTopic) === u0.unit).map((p) => p.data.round);
  ok(new Set(kinds).size >= 2, `段${stage + 1}: 「${u0.unit}」は 2しゅるいの 出し方が まじる`);
}
ok(seen.size === townUnits.length, `3だんかい あわせて ${townUnits.length}単元ぜんぶ 出る（いま ${seen.size}）`);
// 戦いの 最小：30もん 正解（ぜんぶ 当てた とき）の 中で、各段の 正解の数 ＞ その段の 単元の数
const hitsInStage = [Math.ceil(G.GOD_MIN_HITS * (1 - G.GOD_STAGE_AT_HP[0])), Math.ceil(G.GOD_MIN_HITS * (G.GOD_STAGE_AT_HP[0] - G.GOD_STAGE_AT_HP[1])), Math.ceil(G.GOD_MIN_HITS * G.GOD_STAGE_AT_HP[1])];
hitsInStage.forEach((n, i) => ok(n >= stageCount[i], `段${i + 1}: さいしょから 当て続けても ${n} 回 ＞ 単元 ${stageCount[i]}こ（ぜんぶの 単元が 1回は 出る）`));
ok(G.godStageOf(1) === 0 && G.godStageOf(0.51) === 0 && G.godStageOf(0.5) === 1 && G.godStageOf(0.26) === 1 && G.godStageOf(0.25) === 2 && G.godStageOf(0.01) === 2, '変身の しきい（50％・25％）');

// ---- 5. 強さ ----
const legends = M.ALL_MONSTERS.filter((m) => m.rarity);
const god = legends.find((m) => m.id === G.GOD_LEGEND_ID);
ok(!!god, 'GOD の ナンバリオンが 図鑑に いる');
const LV = 65;
const base = M.statsAtLevel(god, LV);
for (const best of [8, 100, 300, 600, 1000, 1500, 3000]) {
  const godHp = G.godMaxHp(base.maxHp, best, god.difficulty);
  for (const l of legends) {
    const st = M.statsAtLevel(l, LV);
    const tough = 1 - Math.min(0.25, (l.difficulty - 1) * 0.05);
    const hellHp = Math.max(st.maxHp, Math.round(best * 1.35 * tough * H.HELL_MIN_HITS));
    ok(godHp > hellHp, `GOD の HP（${godHp}）＞ ${l.id} の HELL の HP（${hellHp}）［手持ちの こうげき ${best}］`);
  }
}
const godAtk = G.godAtk(base.atk);
for (const l of legends) {
  const st = M.statsAtLevel(l, LV);
  ok(godAtk > st.atk, `GOD の こうげき（${godAtk}）＞ ${l.id}（${st.atk}）`);
  // まちがえたときの ダメージ（手持ち HP 1250）：GOD ＞ HELL
  const hell = Math.max(3, Math.round(Math.max(st.atk * 0.8 * H.HELL_MISS_MULT, 1250 * H.HELL_MISS_MIN_RATIO)));
  ok(G.godMissDamage(godAtk, 1, 1250, 0) > hell, `まちがいの ダメージ GOD（段1 ${G.godMissDamage(godAtk, 1, 1250, 0)}）＞ ${l.id} の HELL（${hell}）`);
}
ok(G.GOD_TIME_MULT < H.HELL_TIME_MULT, `時間：GOD ${G.GOD_TIME_MULT} ＜ HELL ${H.HELL_TIME_MULT}`);
ok(G.GOD_MIN_HITS >= 30 && G.GOD_MIN_HITS > H.HELL_MIN_HITS, `正解の数：GOD ${G.GOD_MIN_HITS} ＞ HELL ${H.HELL_MIN_HITS}`);
ok(G.GOD_MARK_MULT > H.HELL_MARK_MULT, `しるしの倍率：GOD ${G.GOD_MARK_MULT} ＞ HELL ${H.HELL_MARK_MULT}`);
ok(G.GOD_CLOCK_RATIO[2] > H.HELL_CLOCK_RATIO, '時計の 1回の 重さ：3だんめは HELL より 重い（間かくは 半分ごと＝はやさだけの 勝負に しない。2026-12-21）');
ok(G.GOD_CLOCK_RATIO[0] < G.GOD_CLOCK_RATIO[1] && G.GOD_CLOCK_RATIO[1] < G.GOD_CLOCK_RATIO[2], '時計の こうげきは 段ごとに 強くなる');
ok(G.GOD_MISS_MIN_RATIO[0] > H.HELL_MISS_MIN_RATIO && G.GOD_MISS_MIN_RATIO[0] < G.GOD_MISS_MIN_RATIO[1] && G.GOD_MISS_MIN_RATIO[1] < G.GOD_MISS_MIN_RATIO[2], 'まちがいの ダメージは HELL より 重く、段ごとに 強くなる');
// 時計：GOD の 段ごとの 1びょうあたりの 圧（N＝ふつうの制限時間を 1 として）
const pressure = (ratio, mult, div) => ratio / (mult / div);
const hellP = pressure(H.HELL_CLOCK_RATIO, H.HELL_TIME_MULT, H.HELL_CLOCK_DIV);
console.log(`  時計の 圧（N あたり）：HELL ${hellP.toFixed(2)}／GOD ${G.GOD_CLOCK_RATIO.map((r) => pressure(r, G.GOD_TIME_MULT, G.GOD_CLOCK_DIV).toFixed(2)).join('・')}`);
ok(pressure(G.GOD_CLOCK_RATIO[2], G.GOD_TIME_MULT, G.GOD_CLOCK_DIV) > hellP, '3だんめの 時計の 圧が HELL より 強い');
// しるし：GOD が あれば GOD だけ（かさねない）
ok(Math.abs(A.abilityHpMult({ god: true, hell: true }) - G.GOD_MARK_MULT) < 1e-9, 'GOD と HELL の しるしは かさならない（HP）');
ok(Math.abs(A.abilityAtkMult({ god: true }) - G.GOD_MARK_MULT) < 1e-9, '✦GOD の こうげき 1.2倍');
ok(Math.abs(A.abilityAtkMult({ hell: true }) - H.HELL_MARK_MULT) < 1e-9, '🔥HELL は 今までどおり 1.1倍');

// ---- 6. 日づけ・セーブ ----
ok(G.jstDay(Date.UTC(2026, 11, 21, 14, 59, 59)) === '2026-12-21', '日本時間 23:59 は その日');
ok(G.jstDay(Date.UTC(2026, 11, 21, 15, 0, 0)) === '2026-12-22', '日本時間 0:00 で 日づけが かわる');
const t0 = Date.UTC(2026, 11, 21, 3, 0, 0);
ok(G.godLockedToday({ godTryDate: G.jstDay(t0) }, t0) && !G.godLockedToday({ godTryDate: G.jstDay(t0) }, t0 + 24 * 3600 * 1000) && !G.godLockedToday({}, t0), 'きょうは もう いどめない（あした また）');

const st = store.useAdventureStore;
st.getState().startGame?.('てすと', 'boy');
const s0 = st.getState().save;
ok(s0.godTryDate === undefined, '古いセーブ（godTryDate なし）でも 読める');
st.getState().markGodTry('2026-12-21');
ok(st.getState().save.godTryDate === '2026-12-21', 'markGodTry');
const n0 = st.getState().save.owned.length;
const mon = st.getState().catchMonster(G.GOD_LEGEND_ID, 65, {});
st.getState().addLegend(G.GOD_LEGEND_ID);
ok(st.getState().markGod(G.GOD_LEGEND_ID) && st.getState().save.owned.filter((o) => o.defId === G.GOD_LEGEND_ID && o.god).length === 1, 'markGod：いる ナンバリオンに ✦GOD');
ok(st.getState().save.owned.length === n0 + 1, '2体目は ふやさない');
ok(store.monsterMaxHp(st.getState().save.owned.find((o) => o.god)) > M.statsAtLevel(god, 65).maxHp, '✦GOD は さいだいHPが ふえる');
ok(!st.getState().markGod('nothing'), 'いない モンスターには つけられない');
const mon2 = st.getState().catchMonster(G.GOD_LEGEND_ID, 65, { god: true, hell: true });
ok(mon2.god === true && mon2.hell !== true, 'catchMonster：GOD が あれば HELL は つけない');
ok(store.adventureStats(st.getState().save).god === 2, '称号の 数え方：✦GOD の なかま');
ok(store.earnedAdventureTitles(st.getState().save).some((t) => t.id === G.GOD_TITLE_ID), '称号「ナンバーランドの神」');
ok(R.ADVENTURE_TITLES.some((t) => t.id === G.GOD_TITLE_ID && t.name === 'ナンバーランドの神'), '称号の 名前');
ok(!store.earnedAdventureTitles({ ...s0 }).some((t) => t.id === G.GOD_TITLE_ID), 'GOD に かつ前は 称号なし');
void mon;

console.log(fails ? `\n✗ ${fails} 件` : '\n○ ナンバリオン GOD の 検査 ぜんぶ 通った');
process.exit(fails ? 1 : 0);
