// 作りものの進みぐあい（本物の子どもの記録は使わない）
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { HERE } from './lib.mjs';
const require = createRequire(import.meta.url);
export const REPO = process.env.CM_REPO || '/home/user/syo4-battlemath04pokemon';
const esbuild = require(path.join(REPO, 'node_modules', 'esbuild'));
// 並べて 録っても ぶつからないように、プロセスごとの 置き場に まとめる
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-tsdata-'));
esbuild.buildSync({ entryPoints: ['monsters', 'towns', 'legends'].map((n) => `${REPO}/data/adventure/${n}.ts`), bundle: true, format: 'cjs', platform: 'node', outdir: out, define: { 'import.meta.env': '{}' }, logLevel: 'error' });
fs.writeFileSync(path.join(out, 'package.json'), '{"type":"commonjs"}');
export const { MONSTER_DEX, MONSTERS_BY_UNIT } = require(path.join(out, 'monsters.js'));
export const { TOWNS } = require(path.join(out, 'towns.js'));
fs.rmSync(out, { recursive: true, force: true });

export const mon = (defId, level, i, extra = {}) => ({ uid: 'cm' + i, defId, level, exp: 0, caughtAt: 1, powerVer: 2, powers: [], ...extra });

export function makeSave(o = {}) {
  const owned = o.owned ?? [mon('mon-002', 18, 0), mon('mon-040', 17, 1), mon('mon-103', 17, 2)];
  const dexCaught = o.dexCaught ?? owned.map((m) => m.defId);
  return {
    started: true, playerName: 'ソラ', appearance: 'boy', townId: 'ketaba', party: owned.slice(0, 3).map((m) => m.uid), owned, dexCaught,
    seen: dexCaught, badges: [], defeatedNpcs: [], seenEvents: [], items: { ball: 12, greatball: 0 }, leagueRule: 2, ...o, owned, dexCaught: o.dexCaught ?? dexCaught,
  };
}
/** demo=true なら すべての町が開く 紹介用のモード。false は おためし（端末の台帳） */
export function storageFor(save, { demo = true, extra = {} } = {}) {
  return {
    ...(demo ? { sanmon_demo_v1: '1', sanmon_active_profile: 'demo' } : { sanmon_active_profile: 'trial' }),
    bm_adventure_v1: JSON.stringify(save),
    ...extra,
  };
}
export async function toAdventure(g) {
  await g.page.getByRole('button', { name: /ゲームスタート/ }).click();
  await g.page.getByRole('button', { name: /ぼうけんに でる/ }).click();
  await g.page.waitForFunction(() => !!window.__advState, null, { timeout: 60000 });
  await g.settle(2500);
}
