#!/usr/bin/env node
/**
 * 道場の熟達（5問れんぞくノーミス）の数え方の検査（services/dojoMastery.ts）。
 *   node scripts/verify-dojo-mastery.mjs
 *
 * 見るもの：1問では満タンにならない／ほかの端末の数を種にしない／まちがいで0／
 * どんな順で解いても perfectStreak <= corrects <= attempts／前の版が保存した つじつまの合わない値／画面に出す数。
 */
import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
const out = path.join(os.tmpdir(), `sanmon-dojo-mastery-${process.pid}.cjs`);
esbuild.buildSync({ entryPoints: [path.join(root, 'services/dojoMastery.ts')], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'error' });
const m = (() => { try { return req(out); } finally { fs.rmSync(out, { force: true }); } })();

let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log(`✗ ${msg}`); fails++; } };

// 1. 1問では満タンにならない（5問れんぞくで はじめて 5）
let s;
for (let n = 1; n <= 5; n++) {
  s = m.bumpMastery(s, true);
  ok(s.perfectStreak === n && s.attempts === n && s.corrects === n, `${n}問ノーミスで れんぞく ${n}（いま ${s.perfectStreak}）`);
}
ok(m.bumpMastery(s, true).perfectStreak === 5, '6問めも 5 のまま（頭打ち）');
ok(m.bumpMastery(s, false).perfectStreak === 0, 'まちがいで 0');

// 2. どんな順で解いても perfectStreak <= corrects <= attempts（全 2^10 通り）
for (let bits = 0; bits < 1 << 10; bits++) {
  let st;
  for (let i = 0; i < 10; i++) {
    st = m.bumpMastery(st, !!((bits >> i) & 1));
    ok(st.perfectStreak <= st.corrects && st.corrects <= st.attempts, `つじつま: bits=${bits} i=${i} ${JSON.stringify(st)}`);
  }
}

// 3. 前の版が保存した つじつまの合わない値（attempts 1・perfectStreak 5）は、数えなおすときに小さくそろう
ok(m.saneStreak({ attempts: 1, corrects: 1, perfectStreak: 5 }) === 1, 'attempts 1・5 → 1');
ok(m.saneStreak({ attempts: 4, corrects: 4, perfectStreak: 5 }) === 4, 'attempts 4・5 → 4');
ok(m.saneStreak({ attempts: 30, corrects: 28, perfectStreak: 5 }) === 5, 'ほんものの 5 は そのまま');
ok(m.saneStreak(undefined) === 0 && m.saneStreak({ attempts: 3, corrects: 3 }) === 0, '無い・書いていない → 0');
const fixed = m.bumpMastery({ attempts: 1, corrects: 1, perfectStreak: 5 }, true);
ok(fixed.perfectStreak === 2 && fixed.attempts === 2, `前の版の保存から数えなおすと 2/2（いま ${JSON.stringify(fixed)}）`);

// 4. 画面に出す数（0〜1）
const row = (a, c, p) => ({ attempts: a, corrects: c, perfectStreak: p });
ok(m.shownStreak(undefined, undefined) === 0, 'なにも無ければ 0');
ok(m.shownStreak(row(1, 1, 1), undefined) === 0.2, '1問だけ → 1/5（満タンにならない）');
ok(m.shownStreak(row(1, 1, 5), undefined) === 0.2, '前の版の つじつまの合わない 5 でも 1/5');
ok(m.shownStreak(undefined, row(34, 32, 5)) === 1, 'ほかの端末で熟達ずみなら 満タン（まだ道場で解いていない）');
ok(m.shownStreak(undefined, row(1, 1, 5)) === 0.2, 'サーバの行が つじつまの合わない 5（attempts 1）なら 1/5');
ok(m.shownStreak(row(2, 2, 2), row(34, 32, 5)) === 1, 'ほかの端末で熟達ずみ・道場でまちがえていない → 満タン（サーバと同じ見方）');
ok(m.shownStreak(row(3, 2, 0), row(34, 32, 5)) === 0, '道場でまちがえた → 自分の分だけ（足場が戻る）');
ok(m.shownStreak(row(6, 5, 2), row(34, 32, 5)) === 0.4, '道場で一度まちがえていれば、自分の れんぞくだけ');

if (fails) { console.log(`\n${fails} 件 失敗`); process.exit(1); }
console.log('✓ 道場の熟達の数え方 OK');
