// ナンバーリーグでは 伝説・幻を つかえない の 通し確かめ（Playwright。開発サーバ: npx vite --port 4222 --strictPort --host 127.0.0.1）
//   node scripts/e2e-league-ban.mjs   → docs/shots/league-ban-*.png
const { chromium } = await import('playwright').catch(() => import('/opt/node22/lib/node_modules/playwright/index.mjs'));
import fs from 'node:fs';
const BASE = process.env.URL || 'http://127.0.0.1:4222/';
const SHOTS = new globalThis.URL('../docs/shots/', import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });
const b = await chromium.launch({ args: ['--no-sandbox', '--no-proxy-server', '--proxy-bypass-list=<-loopback>'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });
const p = await b.newPage({ viewport: { width: 1180, height: 820 } });
let fails = 0;
p.on('pageerror', e => { console.log('PAGEERR', e.message); fails++; });
const ok = (c, m) => { console.log((c ? '  ○ ' : '  × ') + m); if (!c) fails++; };
const shot = n => p.screenshot({ path: `${SHOTS}league-ban-${n}.png` });
const wait = ms => p.waitForTimeout(ms);
const text = () => p.evaluate(() => document.body.innerText);
const st = () => p.evaluate(() => window.__advState());
const tap = async () => { const t = p.getByText(/タップで(つぎへ|とじる)/).first(); if (await t.count()) await t.click({ force: true }).catch(() => {}); };
const until = async (cond, tries = 40, ms = 400, act = tap) => { for (let i = 0; i < tries; i++) { if (await cond()) return true; await act(); await wait(ms); } return false; };
const inBattle = () => p.evaluate(() => !!(window.__advBattleState && window.__advBattleState()));
const note = async () => (await p.getByTestId('league-ban-note').count()) > 0;

await p.addInitScript(() => { localStorage.setItem('sanmon_demo_v1', '1'); });
await p.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.getByText('ゲームスタート').first().click({ timeout: 60000 }); await wait(2500);
await p.getByText('ぼうけんに でる').first().click(); await wait(4000);
for (let i = 0; i < 40; i++) { if (await p.getByText('これで けってい').count()) break; await p.mouse.click(590, 720); await wait(400); }
await p.getByRole('button', { name: 'あ', exact: true }).click(); await p.getByText('これで けってい').click(); await wait(1200);
await p.getByText('これで けってい').click(); await wait(1800);
for (let k = 0; k < 40; k++) {
  if (await p.getByText('この子に きめた').count()) await p.getByText('この子に きめた').click(); else await p.mouse.click(590, 720);
  await wait(600);
  if (await p.getByText('ちかくを しらべる').count()) break;
}
// 伝説を 先頭（手持ち1体）に して リーグへ
const starter = (await st()).owned[0].uid;
await p.evaluate(() => { window.__advBadges(14); window.__advGive('mythical-number', 60); });
await wait(500);
const legend = (await st()).owned.at(-1).uid;
await p.evaluate(u => window.__advLead(u), legend); await wait(400);
await p.evaluate(() => window.__advTown('league')); await wait(3000);
await until(async () => !(await p.getByText(/タップで(つぎへ|とじる)/).count()), 30);
const go = async () => {
  const n = (await st()).npcs.find(x => x.kind === 'elite');
  await p.evaluate(([x, z]) => window.__advTeleport(x, z), [n.x, n.z + 2.5]); await wait(900);
  if (process.env.DEBUG) await shot('debug');
  await p.getByText('はなす', { exact: true }).first().click({ force: true, timeout: 8000 }); await wait(700);
};
console.log('1. 伝説が 手持ちに いる → いどめない');
await go();
ok(await until(async () => /てもちから はずしてね/.test(await text()), 60, 150), 'わけを ことばで 言う');
await shot('1-message');
ok(await until(note, 30), 'てもちの画面が ひらく（🚫 の おび）');
ok(await p.getByTestId('league-ban-party').count() === 1, '手持ちの 伝説に 🚫');
ok(!(await inBattle()), 'バトルは はじまらない');
await shot('2-party');
await p.setViewportSize({ width: 390, height: 740 }); await wait(500); await shot('2-party-phone');
await p.setViewportSize({ width: 1180, height: 820 }); await wait(500);
console.log('2. ほかの なかまに いれかえる → いどめる');
await p.evaluate(u => window.__advLead(u), starter); await wait(400);
ok(await p.getByTestId('league-ban-party').count() === 0, '手持ちの 🚫 が きえる');
await p.evaluate(() => window.__advOverlay('none')); await wait(500);
await go();
ok(await until(inBattle, 40), '四天王との バトルが はじまる');
await wait(1200); await shot('3-battle');
await b.close();
console.log(fails ? `\n${fails} こ 不合格` : '\nぜんぶ 合格'); process.exit(fails ? 1 : 0);
