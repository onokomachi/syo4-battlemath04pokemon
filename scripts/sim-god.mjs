#!/usr/bin/env node
/**
 * ナンバリオン GOD の 強さの 見つもり（data/adventure/legendGod.ts の数を そのまま 使う。ゲームの 数は ここで きめない）。
 *   node scripts/sim-god.mjs
 *
 * 見つもりの かたち（HELL も おなじ きまりで くらべる）：
 *  - 手持ちは 3体・さいだいHPは 同じ（いちばん つよい 手持ちの 目やすとして 伝説クラス Lv60 の 1250）
 *  - 子どもは 「ふつうの 制限時間 N」の u 倍の 時間で こたえる（u＝0.2 ならば N の 5分の1。ばらつき あり）
 *  - まちがいは k こ（出る 問題の どこかに ランダムに）。まちがえても 時計の こうげきは 先に あたる
 *  - 回復なし（アビリティ「いやしのかぜ」なしの 見つもり）・とくせい・かくれスキルなし
 *  - 時間を すぎると 3びょうごとに 8％（伝説戦）・時計は 制限時間の 3分の1 ごと（制限時間の うちは 2回まで）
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
  esbuild.buildSync({ entryPoints: [path.join(root, entry)], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'error',
    define: { 'import.meta.env': '{}', 'import.meta': '{}' } });
  try { return req(out); } finally { fs.rmSync(out, { force: true }); }
};
const G = bundle('data/adventure/legendGod.ts', 'sim-god');
const H = bundle('data/adventure/legendHell.ts', 'sim-hell');

const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const norm = (r) => { let u = 0; while (!u) u = r(); const v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

const PARTY_HP = 1250;   // 伝説クラス Lv60
const OPP_ATK = 311;      // ナンバリオン Lv65
const SD = 0.3;

/** mode: 'god' | 'hell' */
function run(mode, u, misses, seed) {
  const r = rnd(seed);
  const hits = mode === 'god' ? G.GOD_MIN_HITS : H.HELL_MIN_HITS;
  const timeMult = mode === 'god' ? G.GOD_TIME_MULT : H.HELL_TIME_MULT;
  const div = mode === 'god' ? G.GOD_CLOCK_DIV : H.HELL_CLOCK_DIV;
  const oppAtk = mode === 'god' ? G.godAtk(OPP_ATK) : OPP_ATK;
  const total = hits + misses;
  const missAt = new Set();
  while (missAt.size < misses) missAt.add(Math.floor(r() * total));
  const hp = [PARTY_HP, PARTY_HP, PARTY_HP];
  let idx = 0, c = 0, q = 0;
  while (c < hits && q < 300) {
    const stage = mode === 'god' ? G.godStageOf(1 - c / hits) : 0;
    const X = (u / timeMult) * Math.exp(SD * norm(r));        // 制限時間に対する こたえる 時間
    const pre = Math.min(div - 1, Math.floor(div * X));
    let dmg = 0;
    for (let i = 0; i < pre; i++) dmg += mode === 'god' ? G.godClockDamage(PARTY_HP, stage) : Math.round(PARTY_HP * H.HELL_CLOCK_RATIO);
    if (X > 1) dmg += (Math.floor((X - 1) * (timeMult * 28) / 3) + 1) * Math.round(PARTY_HP * 0.08);  // N≈28びょう ざっくり
    const wrong = missAt.has(q);
    if (wrong) {
      dmg += mode === 'god'
        ? G.godMissDamage(oppAtk, 1, PARTY_HP, stage)
        : Math.max(3, Math.round(Math.max(oppAtk * 0.8 * H.HELL_MISS_MULT, PARTY_HP * H.HELL_MISS_MIN_RATIO)));
    }
    q++;
    hp[idx] -= dmg;
    while (hp[idx] <= 0) { idx++; if (idx >= 3) return false; }
    if (!wrong) c++;
  }
  return c >= hits;
}
const rate = (mode, u, k, N = 1500) => { let w = 0; for (let i = 0; i < N; i++) if (run(mode, u, k, i * 7919 + 13)) w++; return w / N; };

const out = { god: {}, hell: {} };
for (const mode of ['hell', 'god']) {
  console.log(`\n【${mode === 'god' ? 'ナンバリオン GOD（30もん・時間0.5倍）' : 'HELL（16もん・時間0.6倍）'}】勝てる 見こみ（行＝まちがい k こ／列＝こたえる はやさ u）`);
  const us = [0.15, 0.2, 0.25, 0.3, 0.4];
  console.log('  k＼u  ' + us.map((u) => String(u).padStart(6)).join(''));
  for (const k of [0, 1, 2, 3, 4, 5, 6]) {
    const row = us.map((u) => rate(mode, u, k));
    out[mode][k] = row;
    console.log(`  ${String(k).padStart(3)}   ` + row.map((x) => (x * 100).toFixed(0).padStart(5) + '%').join(''));
  }
}
// 合格の めやす（2026-12-21 まとめ役が 見なおし。u＝ふつうの制限時間に たいする こたえる はやさ。列は 0.15/0.2/0.25/0.3/0.4）
//  はやめの子（u=0.3）：まちがい 0こ → 9割いじょう／3こ → 4〜7割5分／5こ → 15％みまん。じっくり（u=0.4）・まちがい 0こ → 9割みまん。
//  どの ますも HELL より かちにくい（GOD ≦ HELL）。「まちがい3こまで・はやめ なら かてる」＝圧倒的だが 手が とどく。
const a = out.god;
const fail = [];
if (!(a[0][3] >= 0.9)) fail.push('u=0.3・まちがい0こで 9割に とどかない');
if (!(a[3][3] >= 0.4 && a[3][3] <= 0.75)) fail.push('u=0.3・まちがい3こが 40〜75％ の外');
if (!(a[5][3] < 0.15)) fail.push('u=0.3・まちがい5こが 15％ いじょう');
if (!(a[0][4] < 0.9)) fail.push('u=0.4・まちがい0こが 9割いじょう（かんたんすぎ）');
for (let kk = 0; kk <= 6; kk++) for (let c = 0; c < 5; c++) if (a[kk][c] > out.hell[kk][c] + 0.02) fail.push(`k=${kk}・列${c} で GOD が HELL より かちやすい`);
const hellRef = out.hell[3][2];
if (!(a[3][2] < hellRef)) fail.push('おなじ はやさ・まちがい3こで GOD が HELL より かちやすい');
console.log(fail.length ? '\n✗ ' + fail.join('\n✗ ') : '\n○ 見つもりが めやすに はいっている');
process.exit(fail.length ? 1 : 0);
