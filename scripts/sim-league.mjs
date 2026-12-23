#!/usr/bin/env node
/**
 * ナンバーリーグの チャンピオン戦の 見つもり（5体・20問・時間0.6倍・時計の こうげき）。 node scripts/sim-league.mjs
 * かたちは sim-god.mjs と 同じ：手持ち3体・こたえる はやさ u（ふつうの 制限時間に 対する わりあい）・まちがい k こ。
 * 四天王4戦で へった HP の のこり（start）でも くらべる。回復・アビリティは なし。
 */
import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
const bundle = (entry, name) => { const out = path.join(os.tmpdir(), `sanmon-${name}-${process.pid}.cjs`);
  esbuild.buildSync({ entryPoints: [path.join(root, entry)], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'error', define: { 'import.meta.env': '{}', 'import.meta': '{}' } });
  try { return req(out); } finally { fs.rmSync(out, { force: true }); } };
const R = bundle('data/adventure/leagueRun.ts', 'sl-run');
const H = bundle('data/adventure/legendHell.ts', 'sl-hell');
const M = bundle('data/adventure/monsters.ts', 'sl-mon');
const T = bundle('data/adventure/battleTimer.ts', 'sl-timer');
const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const norm = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const bosses = R.CHAMP_UNITS.map((u) => M.BOSS_BY_UNIT[u]);
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
/** ふつうの モンスターの 手持ち（伝説は つかえない）の さいだいHP */
const partyHp = (lv) => Math.round(avg(M.MONSTER_DEX.map((m) => M.statsAtLevel(m, lv).maxHp)));
function run(lv, u, misses, start, seed) {
  const r = rnd(seed); const max = partyHp(lv); const hits = bosses.length * R.CHAMP_MIN_HITS; const total = hits + misses;
  const missAt = new Set(); while (missAt.size < misses) missAt.add(Math.floor(r() * total));
  const hp = [max, max, max].map((h) => h * start); let idx = 0, c = 0;
  for (let q = 0; c < hits && q < 200; q++) {
    const atk = M.statsAtLevel(bosses[Math.min(4, Math.floor(c / R.CHAMP_MIN_HITS))], R.CHAMP_LEVEL).atk;
    const X = (u / H.HELL_TIME_MULT) * Math.exp(0.3 * norm(r));
    let dmg = Math.min(H.HELL_CLOCK_DIV - 1, Math.floor(H.HELL_CLOCK_DIV * X)) * Math.round(max * H.HELL_CLOCK_RATIO);
    if (X > 1) dmg += (Math.floor((X - 1) * H.HELL_TIME_MULT * 28 / T.TIME_ATTACK_EVERY_SEC) + 1) * Math.round(max * T.TIME_ATTACK_RATIO);
    const wrong = missAt.has(q);
    if (wrong) dmg += Math.max(atk * 0.8 * H.HELL_MISS_MULT, max * H.HELL_MISS_MIN_RATIO);
    hp[idx] -= dmg; while (hp[idx] <= 0) { idx++; if (idx >= 3) return false; }
    if (!wrong) c++;
  }
  return c >= hits;
}
const rate = (lv, u, k, start, N = 1500) => { let w = 0; for (let i = 0; i < N; i++) if (run(lv, u, k, start, i * 7919 + 13)) w++; return w / N; };
const us = [0.15, 0.2, 0.25, 0.3, 0.4]; const res = {};
for (const [lv, start] of [[60, 1], [60, 0.6], [45, 1], [30, 1]]) {
  console.log(`\n【手持ち Lv${lv}（HP ${partyHp(lv)}）・HPの のこり ${start * 100}%】 行＝まちがい／列＝はやさ ${us.join(' ')}`);
  for (let k = 0; k <= 6; k++) { const row = us.map((u) => rate(lv, u, k, start)); res[`${lv}|${start}|${k}`] = row; console.log(`  ${k}  ` + row.map((x) => `${(x * 100).toFixed(0)}%`.padStart(6)).join('')); }
}
const f = [];
const at = (lv, s, k, i) => res[`${lv}|${s}|${k}`][i];
if (!(at(60, 1, 0, 2) >= 0.9)) f.push('Lv60・はやめ・まちがい0で 9割に とどかない（勝てない）');
if (!(at(60, 1, 6, 2) < 0.2)) f.push('Lv60・まちがい6でも 2割いじょう 勝てる（かんたんすぎ）');
if (!(at(60, 0.6, 3, 2) < at(60, 1, 3, 2) || at(60, 1, 3, 2) === 0)) f.push('四天王で へった HP が 効いていない');
if (!(at(30, 1, 3, 2) < 0.3)) f.push('Lv30・まちがい3で 3割いじょう');
console.log(f.length ? '\n✗ ' + f.join('\n✗ ') : '\n○ めやすの 中'); process.exit(f.length ? 1 : 0);
