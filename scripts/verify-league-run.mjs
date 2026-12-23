#!/usr/bin/env node
/**
 * ナンバーリーグ 5連戦（data/adventure/leagueRun.ts・store）の 検査。 node scripts/verify-league-run.mjs
 * 前の きまりの セーブで 起動しても 持ち物が のこる／記録は 1回だけ 消える／連勝・とぎれ・町へ 出る・スロット・称号・祠／チャンピオンは 20問いじょう。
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
/** セーブを 入れてから 起動しなおす（モジュールを 読みなおす） */
const bundle = (entry, name) => {
  const out = path.join(os.tmpdir(), `sanmon-${name}-${process.pid}.cjs`);
  esbuild.buildSync({ entryPoints: [path.join(root, entry)], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'error', define: { 'import.meta.env': '{}', 'import.meta': '{}' } });
  return out;
};
const storeFile = bundle('store/adventureStore.ts', 'run-store');
const boot = (save) => { mem.clear(); if (save) mem.set('bm_adventure_v1', JSON.stringify(save)); delete req.cache[storeFile]; return req(storeFile); };
const R = req(bundle('data/adventure/leagueRun.ts', 'run-rule'));
const { TOWNS } = req(bundle('data/adventure/towns.ts', 'run-towns'));
const { ALL_LEGENDS, getLegend } = req(bundle('data/adventure/legends.ts', 'run-legends'));
const M = req(bundle('data/adventure/monsters.ts', 'run-monsters'));
let fails = 0;
const ok = (c, m) => { console.log(`${c ? '○' : '✗'} ${m}`); if (!c) fails++; };

const owned = [{ uid: 'a', defId: M.MONSTER_DEX[0].id, level: 42, exp: 3, caughtAt: 1 }, { uid: 'b', defId: M.MONSTER_DEX[5].id, level: 30, exp: 0, caughtAt: 1 }];
const old = (x = {}) => ({ started: true, playerName: 'あ', appearance: 'boy', townId: TOWNS[0].id, party: ['a', 'b'], owned, dexCaught: owned.map((o) => o.defId), seen: [], badges: TOWNS.map((t) => t.id),
  defeatedNpcs: [], seenEvents: [], items: { ball: 9 }, hp: 60, maxHp: 60, leagueProgress: 5, champion: true, evolved: [], legends: ALL_LEGENDS.filter((l) => l.id.startsWith('legend-')).map((l) => l.id), wildLegendRecognized: {}, masteryCoined: [], ...x });
const titles = (S) => S.earnedAdventureTitles(S.useAdventureStore.getState().save).map((t) => t.id);
const get = (S) => S.useAdventureStore.getState().save;
const NUM = getLegend('mythical-number');

let S = boot(old());
ok(get(S).owned.length === 2 && get(S).owned[0].level === 42 && get(S).items.ball === 9 && get(S).badges.length === TOWNS.length && get(S).started, '前の セーブで 起動：モンスター・レベル・バッジ・持ち物は のこる');
ok(!get(S).champion && get(S).leagueProgress === 0, 'チャンピオン・四天王の 記録は 消える');
ok(!titles(S).some((t) => ['adv_champion', 'adv_elite1', 'adv_elite4'].includes(t)), 'リーグの 称号も 消える');
ok(get(S).leagueOld?.champion === true && get(S).leagueOld.progress === 5, '前の 値は leagueOld に のこる');
ok(S.shrineState(get(S), NUM).ready, 'ひらいていた ナンバリオンの 祠は とじない');
S = boot(old({ legends: [] }));
ok(!S.shrineState(get(S), NUM).ready, 'ひらいて いなかった 祠は 5連戦に 勝つまで とじたまま');
ok(boot(null).useAdventureStore.getState().save.started === false, 'はじめての子も 起動できる');

S = boot(old());
const st = () => S.useAdventureStore.getState();
st().setTown('league');
for (let n = 1; n <= 4; n++) { st().startLeagueBattle(); st().winLeague(n); }
ok(get(S).leagueProgress === 4 && !get(S).champion && !get(S).leagueBattle, '4人 つづけて 勝っても まだ チャンピオンでは ない');
const saved = JSON.parse(mem.get('bm_adventure_v1'));
let S2 = boot(saved);
ok(get(S2).leagueProgress === 4, 'バトルの 外で とじて 起動しなおしても つづきから（2回目の 消しは ない）');
S = boot(saved);
st().startLeagueBattle(); st().breakLeague();
ok(get(S).leagueProgress === 0 && titles(S).includes('adv_elite4') && !titles(S).includes('adv_champion'), '負けると 1人目から・四天王突破の 称号は のこる');
for (let n = 1; n <= 5; n++) { st().startLeagueBattle(); st().winLeague(n); }
ok(get(S).champion && titles(S).includes('adv_champion'), '5人 つづけて 勝つと チャンピオン');
st().setTown(TOWNS[0].id);
ok(get(S).leagueProgress === 0 && get(S).champion, '町へ 出ると 連勝は 0・チャンピオンは のこる');
S = boot(JSON.parse(mem.get('bm_adventure_v1')));
ok(get(S).champion, '新しい きまりの チャンピオンは 起動しなおしても 消えない');
st().setTown('league'); st().winLeague(3); st().saveToSlot(0); st().breakLeague(); st().loadFromSlot(0);
ok(get(S).leagueProgress === 0, 'スロットから 連勝は もどせない');

ok(R.CHAMP_UNITS.length === 5 && R.CHAMP_UNITS.every((u) => M.BOSS_BY_UNIT[u]), 'チャンピオンは 5体（単元ボス）');
ok(new Set(R.CHAMP_UNITS.map((u) => M.BOSS_BY_UNIT[u].type)).size >= 4, 'タイプが ばらけている');
let min = 0;
for (const u of R.CHAMP_UNITS) { const b = M.BOSS_BY_UNIT[u]; const base = M.statsAtLevel(b, R.CHAMP_LEVEL).maxHp;
  for (const best of [8, 100, 400, 2000]) { const hp = R.champMaxHp(base, best, b.difficulty); let h = hp, n = 0; while (h > 0) { h -= Math.min(best * 20, R.champHitCap(hp)); n++; } if (n < R.CHAMP_MIN_HITS) fails++; if (best === 2000) min += n; } }
ok(min >= 20, `どんなに 強い 手持ちでも ${min}問いじょう 正解が いる`);
for (const f of fs.readdirSync(os.tmpdir())) if (f.startsWith('sanmon-run-') && f.includes(`-${process.pid}.`)) fs.rmSync(path.join(os.tmpdir(), f));
if (fails) { console.log(`\n${fails} こ 不合格`); process.exit(1); }
console.log('\n✓ ナンバーリーグ 5連戦');
