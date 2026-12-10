#!/usr/bin/env node
/**
 * 通信の間かくのきまり（services/netPolicy.ts）の検査。 node scripts/check-net-policy.mjs
 * ばらつき・バックオフの上限・ゲートの動き。数のきまりは docs/PORTAL.md「通信の間かくのきまり」。
 */
import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(os.tmpdir(), `sanmon-netpolicy-${process.pid}.cjs`);
esbuild.buildSync({ entryPoints: [path.join(root, 'services/netPolicy.ts')], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'error' });
const { jitter, backoffDelay, makeGate } = createRequire(import.meta.url)(out);
fs.rmSync(out, { force: true });

let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.error('NG', m); } };

// jitter：±20% の中、0 と 1 の端も
ok(jitter(1000, 0.2, () => 0) === 800, 'jitter 下限 800');
ok(jitter(1000, 0.2, () => 1) === 1200, 'jitter 上限 1200');
ok(jitter(0) === 0, 'jitter(0)=0');
// backoff：base → 2倍 … cap。ばらつき ±25%。cap をこえない（+25% まで）
for (let f = 0; f < 30; f++) {
  const lo = backoffDelay(f, 5000, 120000, () => 0), hi = backoffDelay(f, 5000, 120000, () => 1);
  const raw = Math.min(120000, 5000 * 2 ** f);
  ok(lo === Math.round(raw * 0.75) && hi === Math.round(raw * 1.25), `backoff f=${f} ${lo}-${hi}`);
}
ok(backoffDelay(-3, 5000, 120000, () => 0.5) === 5000, 'fails<0 は base');
// 本物の乱数でも 範囲の中
for (let i = 0; i < 2000; i++) {
  const d = backoffDelay(i % 12, 15000, 600000);
  const raw = Math.min(600000, 15000 * 2 ** (i % 12));
  ok(d >= raw * 0.75 - 1 && d <= raw * 1.25 + 1, `backoff random ${d}`);
}
// gate
let t = 0;
const g = makeGate(30000, () => t);
ok(g.try() === true, 'gate 初回');
t = 29999; ok(g.try() === false, 'gate 30秒まえ');
t = 30000; ok(g.try() === true, 'gate 30秒');
g.reset(); ok(g.try() === true, 'gate reset');

if (bad) { console.error(`${bad} 件 ng`); process.exit(1); }
console.log('check-net-policy: ok');
