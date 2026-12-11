#!/usr/bin/env node
/**
 * 「いちど開いた町は閉じない」の検査（services/stickyOpen.ts と kit の sanmonUnits・opened。2026-12-11）。
 *   node scripts/verify-sticky-open.mjs
 * 祠（shrineReady）は scripts/verify-shrine-mastery.mjs。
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
const out = path.join(os.tmpdir(), `sanmon-sticky-${process.pid}.cjs`);
esbuild.buildSync({ entryPoints: [path.join(root, 'services/stickyOpen.ts')], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'error' });
const so = req(out); fs.rmSync(out, { force: true });
const kit = req(path.join(root, 'node_modules/learning-app-kit/dist/sanmon/index.js'));

let fails = 0;
const ok = (c, m) => { if (!c) { console.log(`✗ ${m}`); fails++; } };

// 端末の覚え
ok(so.loadOpenedTowns('s1').length === 0 && so.loadOpenedTowns(null).length === 0, '覚えが無いときは 空');
ok(so.recordOpenedTowns('s1', ['rounding', 'fraction']) === true, 'はじめて足す → true');
ok(so.recordOpenedTowns('s1', ['rounding']) === false, '同じ町を足しても 変わらない（false・書かない）');
ok(so.recordOpenedTowns('s1', ['ratio']) === true && so.loadOpenedTowns('s1').join() === 'rounding,fraction,ratio', '足すだけ（減らさない）');
ok(so.loadOpenedTowns('s2').length === 0, 'ほかの子の覚えは 使わない');
so.recordOpenedTowns('s2', ['area']);
ok(so.loadOpenedTowns('s1').length === 0 && so.loadOpenedTowns('s2').join() === 'area', '別の子が使うと その子の分から はじめる（ほかの子の分は すてる）');
ok(JSON.parse(mem.get('bm_open_towns_v1')).studentId === 's2' && /^bm_/.test('bm_open_towns_v1'), 'キーは bm_ ではじまる（セーブに入る）');
mem.set('bm_open_towns_v1', 'こわれた'); ok(so.loadOpenedTowns('s2').length === 0, 'こわれた覚えは 空（落ちない）');
ok(so.unionTowns(undefined, undefined) === undefined && so.unionTowns(['a'], ['a', 'b']).join() === 'a,b', 'unionTowns');

// kit：opened が あれば 閉じない
const empty = { stamina: 0, earnedToday: 0, apps: {} };
const open = (st) => new Set(kit.sanmonUnits(st).filter((u) => u.open).map((u) => u.key));
ok(open(empty).size === 3, 'はじめから開いているのは アプリの無い3つだけ');
ok(open({ ...empty, opened: ['rounding'] }).has('rounding'), 'opened の町は メーターが 0 でも 開いている');
ok(!open({ ...empty, opened: [] }).has('rounding'), 'opened が 空なら これまでどおり');
ok(typeof kit.sanmonMeterOpenKeys === 'function', 'kit に sanmonMeterOpenKeys がある（kit 0.38.2〜）');

if (fails) { console.log(`\n${fails} 件 失敗`); process.exit(1); }
console.log('いちど開いた町は閉じない: すべて OK');
