// ナンバリオン GOD の 通し確かめ（Playwright。開発サーバ: npx vite --port 4221 --strictPort --host 127.0.0.1）
//   node scripts/e2e-god.mjs   → docs/shots/god-*.png
// 開発ビルドの 口（__advShrineBattle・__advAnswer・__advForceOppHp など）を つかう。
// playwright は リポジトリの 依存には 入れていない（この環境では グローバル）
const { chromium } = await import('playwright').catch(() => import('/opt/node22/lib/node_modules/playwright/index.mjs'));
import fs from 'node:fs';
const BASE = process.env.URL || 'http://127.0.0.1:4221/';
const SHOTS = new globalThis.URL('../docs/shots/', import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });
const exe = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--no-proxy-server', '--proxy-bypass-list=<-loopback>'] });
const p = await b.newPage({ viewport: { width: 1180, height: 820 } });
let fails = 0;
p.on('pageerror', e => { console.log('PAGEERR', e.message); fails++; });
const ok = (c, m) => { console.log((c ? '  ○ ' : '  × ') + m); if (!c) fails++; };
const shot = async n => p.screenshot({ path: `${SHOTS}god-${n}.png` });
const bs = async () => p.evaluate(() => window.__advBattleState && window.__advBattleState());
const wait = ms => p.waitForTimeout(ms);
const tap = async () => { const t = p.getByText(/タップで(つぎへ|とじる)/).first(); if (await t.count()) await t.click({ force: true }).catch(() => {}); };
const text = async () => p.evaluate(() => document.body.innerText);
const until = async (cond, tries = 40, ms = 400, act = tap) => { for (let i = 0; i < tries; i++) { if (await cond()) return true; await act(); await wait(ms); } return false; };

// ---- はじめの おんぶ（デモモード＝ぜんぶの 町が ひらいている。ほかの 子の セーブには さわらない 別の ブラウザ）----
await p.addInitScript(() => { localStorage.setItem('sanmon_demo_v1', '1'); });
await p.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 120000 });
await wait(6000);
await p.getByText('ゲームスタート').first().click(); await wait(2500);
await p.getByText('ぼうけんに でる').first().click(); await wait(4000);
for (let i = 0; i < 40; i++) { if (await p.getByText('これで けってい').count()) break; await p.mouse.click(590, 720); await wait(400); }
await p.getByRole('button', { name: 'あ', exact: true }).click(); await p.getByText('これで けってい').click(); await wait(1200);
await p.getByText('これで けってい').click(); await wait(1800);
for (let k = 0; k < 40; k++) {
  if (await p.getByText('この子に きめた').count()) await p.getByText('この子に きめた').click(); else await p.mouse.click(590, 720);
  await wait(600);
  if (await p.getByText('ちかくを しらべる').count()) break;
}
// つよい なかま（Lv100）を 先頭に
await p.evaluate(() => { window.__advGive(window.__advState().owned[0].defId, 100); });
await wait(400);
await p.evaluate(() => { const o = window.__advState().owned; window.__advLead(o[o.length - 1].uid); });
await wait(400);

// ================= 1. GOD の たたかい（3だんかいの へんしん・時計） =================
console.log('1. GOD の たたかい');
await p.evaluate(() => { delete window.__advBattleState; });
await p.evaluate(() => window.__advShrineBattle('mythical-number'));
await until(async () => (await bs())?.phase === 'intro', 30, 500, async () => {});
let s = await bs();
ok(s.god === true && s.hell === false, 'god=true・hell=false');
ok(s.godStage === 0, 'だんかい 1 から はじまる');
const maxHp = s.oppMaxHp;
console.log('    あいての HP', maxHp);
await wait(1500);
await shot('1-intro-ipad');
await until(async () => (await bs())?.phase === 'command');
await p.getByText('たたかう').first().click(); await wait(2500);
s = await bs();
ok(s.phase === 'question', 'もんだいが でる');
await shot('2-question-stage1-ipad');
const hp0 = s.hps[0];
await until(async () => (await bs()).hps[0] < hp0, 40, 500, async () => {});
s = await bs();
ok(s.hps[0] < hp0, `時計で こうげきが くる（HP ${hp0} → ${s.hps[0]}）`);
await shot('3-clock-ipad');

// だんかい 2 へ
await p.evaluate(m => window.__advForceOppHp(Math.floor(m * 0.45)), maxHp);
await wait(200);
await p.evaluate(() => window.__advAnswer(true)); await wait(1200);
await p.evaluate(() => window.__advProceed()); await wait(800);
s = await bs();
ok(s.godStage === 1, 'HP 半分で だんかい 2 に へんしん');
await shot('4-stage2-change-ipad');
await until(async () => (await bs())?.phase === 'command');
await p.getByText('たたかう').first().click(); await wait(2000);
await shot('5-question-stage2-ipad');

// だんかい 3 へ
await p.evaluate(m => window.__advForceOppHp(Math.floor(m * 0.2)), maxHp);
await wait(200);
await p.evaluate(() => window.__advAnswer(true)); await wait(1200);
await p.evaluate(() => window.__advProceed()); await wait(800);
s = await bs();
ok(s.godStage === 2, 'HP 4分の1で だんかい 3 に へんしん');
await shot('6-stage3-change-ipad');
await until(async () => (await bs())?.phase === 'command');
await p.getByText('たたかう').first().click(); await wait(2000);
await shot('7-question-stage3-ipad');

// スマホ縦
await p.setViewportSize({ width: 390, height: 740 });
await wait(800);
await shot('8-question-stage3-phone');
await p.setViewportSize({ width: 1180, height: 820 });
await wait(500);

// ================= 2. まけ → きょうは もう =================
console.log('2. まけ');
await p.evaluate(() => window.__advForceDown());
await until(async () => (await text()).includes('きょうは もう'), 60, 350);
ok((await text()).includes('きょうは もう'), 'まけたら「きょうは もう ちょうせん できない」');
await wait(300);
await shot('9-lose-ipad');
await until(async () => !(await p.getByText(/タップで(つぎへ|とじる)/).count()), 12, 500);
const tryDate = await p.evaluate(() => { const k = Object.keys(localStorage).find(k => k.startsWith('bm_adventure')); return k ? JSON.parse(localStorage.getItem(k)).godTryDate ?? JSON.parse(localStorage.getItem(k)).state?.save?.godTryDate : null; });
ok(!!tryDate, `その日の 日づけが セーブに のこる（${tryDate}）`);

// ================= 3. 祠：きょうは もう =================
console.log('3. 祠：きょうは もう');
await p.evaluate(() => window.__advAddLegend('mythical-number'));
await wait(300);
await p.evaluate(() => window.__advTown('tokino'));
await wait(2500);
await p.evaluate(() => window.__advTeleport(14.4, -12.4));
await wait(1200);
const talk = async () => { await p.getByText('はなす').first().click({ force: true }).catch(() => {}); };
await until(async () => (await text()).includes('とざされている'), 12, 700, talk);
await until(async () => (await text()).includes('きょうは もう'), 20, 500);
ok((await text()).includes('きょうは もう'), '祠でも「きょうは もう ちょうせん できない」');
await shot('10-shrine-locked-ipad');
await p.setViewportSize({ width: 390, height: 740 }); await wait(600);
await shot('11-shrine-locked-phone');
await p.setViewportSize({ width: 1180, height: 820 }); await wait(500);
await until(async () => !(await p.getByText(/タップで(つぎへ|とじる)/).count()), 12, 500);

// ================= 4. 日がかわって ふたたび → かち → ✦GOD =================
console.log('4. かち');
await p.evaluate(() => window.__advGodReset());
await wait(500);
await p.evaluate(() => { delete window.__advBattleState; });
await until(async () => (await text()).includes('祠の 奥で'), 12, 700, talk);
await wait(1500);
await shot('12-shrine-intro-ipad');
await until(async () => !!(await bs()), 60, 450);
s = await bs();
ok(s?.god === true, '祠から GOD の たたかいに はいる');
await until(async () => (await bs())?.phase === 'command');
await p.getByText('たたかう').first().click(); await wait(1500);
const m2 = (await bs()).oppMaxHp;
await p.evaluate(() => window.__advForceOppHp(1));
await wait(200);
await p.evaluate(() => window.__advAnswer(true)); await wait(1200);
await p.evaluate(() => window.__advProceed());
await until(async () => (await text()).includes('ナンバーランドの神'), 60, 350);
await wait(600);
await shot('13-win-ipad');
await until(async () => !(await p.getByText(/タップで(つぎへ|とじる)/).count()), 20, 500);
const god = await p.evaluate(() => window.__advState().owned.filter(o => o.defId === 'mythical-number').map(o => !!o.god));
ok(god.length === 1 && god[0] === true, `ナンバリオンは 1ぴき・✦GOD つき（${JSON.stringify(god)}）`);
await p.evaluate(() => { const o = window.__advState().owned.find(o => o.defId === 'mythical-number'); window.__advLead(o.uid); });
await wait(500);
await p.getByText('てもち').first().click({ force: true }); await wait(1200);
ok((await p.getByText('GOD').count()) > 0, 'てもちに ✦GOD が 出る');
await shot('14-party-god-ipad');

console.log(fails ? `× ${fails} 件 ダメ` : '○ ナンバリオン GOD の 通し確かめ ぜんぶ 通った');
await b.close();
process.exit(fails ? 1 : 0);
