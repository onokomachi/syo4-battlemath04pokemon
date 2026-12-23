#!/usr/bin/env node
/**
 * ナンバーリーグでは 伝説・幻を つかえない（2026-12-23）の 検査。 node scripts/verify-league-ban.mjs
 * 伝説・幻は ぜんぶ 止まる／ほかの モンスターは 1体も 止まらない／リーグの バトルだけ／止めるのは スタミナより 前。
 */
import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
const bundle = (entry, name) => {
  const out = path.join(os.tmpdir(), `sanmon-${name}-${process.pid}.cjs`);
  esbuild.buildSync({ entryPoints: [path.join(root, entry)], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'error', define: { 'import.meta.env': '{}', 'import.meta': '{}' } });
  try { return req(out); } finally { fs.rmSync(out, { force: true }); }
};
const L = bundle('data/adventure/league.ts', 'ban-league');
const M = bundle('data/adventure/monsters.ts', 'ban-monsters');
let fails = 0;
const ok = (c, m) => { if (!c) { console.log(`✗ ${m}`); fails++; } };

ok(M.LEGEND_DEX.length >= 9, '伝説・幻の 名簿が 読める');
for (const m of M.LEGEND_DEX) ok(L.bannedInLeague(m.id), `${m.name} が 止まらない`);
for (const m of [...M.MONSTER_DEX, ...M.BOSS_DEX]) ok(!L.bannedInLeague(m.id), `${m.name} まで 止まる`);
for (const k of ['elite', 'champion']) ok(L.isLeagueBattle(k), `${k} は リーグ`);
for (const k of ['wild', 'trainer', 'master', 'legend', 'legend-wild', 'team', 'ambush']) ok(!L.isLeagueBattle(k), `${k} は リーグでは ない`);
ok(L.leagueBanLines([], true) === null, '伝説が いなければ いどめる');
ok(/いれかえて/.test(L.leagueBanLines(['x'], true).join('')) && /草むら/.test(L.leagueBanLines(['x'], false).join('')), 'つぎに することを 言う');
const src = fs.readFileSync(path.join(root, 'components/adventure/AdventureMode.tsx'), 'utf8');
const body = src.slice(src.indexOf('const startBattle = useCallback'));
ok(body.indexOf('isLeagueBattle(raw.kind)') > 0 && body.indexOf('isLeagueBattle(raw.kind)') < body.indexOf('onRequestBattle(townKey'), 'スタミナを つかう前に 止める');
if (fails) { console.log(`\n${fails} こ 不合格`); process.exit(1); }
console.log(`✓ ナンバーリーグ：伝説・幻 ${M.LEGEND_DEX.length}体は つかえない・ほか ${M.MONSTER_DEX.length + M.BOSS_DEX.length}体は つかえる`);
