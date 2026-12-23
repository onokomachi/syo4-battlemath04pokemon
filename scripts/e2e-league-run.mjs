// ナンバーリーグ 5連戦の 通し確かめ（Playwright。開発サーバ: npx vite --port 4223 --strictPort --host 127.0.0.1）
//   PART=a（連勝）|b（チャンピオン）|c（負け）で わけて 流せる。 node scripts/e2e-league-run.mjs   → docs/shots/league-run-*.png
const { chromium } = await import('playwright').catch(() => import('/opt/node22/lib/node_modules/playwright/index.mjs'));
import fs from 'node:fs';
const BASE = process.env.URL || 'http://127.0.0.1:4223/';
const SHOTS = new globalThis.URL('../docs/shots/', import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });
const b = await chromium.launch({ args: ['--no-sandbox', '--no-proxy-server', '--proxy-bypass-list=<-loopback>'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });
const p = await b.newPage({ viewport: { width: 1180, height: 820 } });
let fails = 0;
p.on('pageerror', e => { console.log('PAGEERR', e.message); fails++; });
const ok = (c, m) => { console.log((c ? '  ○ ' : '  × ') + m); if (!c) fails++; };
const shot = n => p.screenshot({ path: `${SHOTS}league-run-${n}.png` });
const wait = ms => p.waitForTimeout(ms);
const text = () => p.evaluate(() => document.body.innerText);
const st = () => p.evaluate(() => window.__advState());
const tap = async () => { const t = p.getByText(/タップで(つぎへ|とじる)/).first(); if (await t.count()) await t.click({ force: true }).catch(() => {}); };
const until = async (cond, tries = 40, ms = 400, act = tap) => { for (let i = 0; i < tries; i++) { if (await cond()) return true; await act(); await wait(ms); } return false; };
// __advBattleState は おわったあとも のこるので、リーグの「バトル中」の しるしで 見る
const inBattle = () => p.evaluate(() => !!(window.__advState && window.__advState().league.battle));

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
const bs = () => p.evaluate(() => (window.__advBattleState ? window.__advBattleState() : null));
const lg = async () => (await st()).league;
const clear = () => until(async () => !(await p.getByText(/タップで(つぎへ|とじる)/).count()), 40, 300);
const base = (await st()).owned[0];
await p.evaluate(id => window.__advGive(id, 60), base.defId); await wait(400); // Lv60 の 手持ち
const strong = (await st()).owned.at(-1).uid;
await p.evaluate(u => { window.__advBadges(14); window.__advLead(u); }, strong); await wait(400);
await p.evaluate(() => window.__advTown('league')); await wait(3000); await clear();
const talk = async kind => {
  const npcs = (await st()).npcs; const n = kind === 'champion' ? npcs.find(x => x.kind === 'champion') : npcs.filter(x => x.kind === 'elite').at(-1);
  await p.evaluate(([x, z]) => window.__advTeleport(x, z), [n.x, n.z + 2.5]); await wait(900);
  await p.getByText('はなす', { exact: true }).first().click({ force: true, timeout: 8000 }); await wait(600);
};
const start = async kind => { await talk(kind); return until(inBattle, 50, 300); };
/** 相手を ぜんぶ たおす（HPを 1に してから 正解）。正解した 数を 返す */
const winAll = (force = true) => p.evaluate(force => new Promise(done => {
  // ページの 中で まわす（1手ごとに 往復すると 3D の 描画待ちで おそい）
  let n = 0, last = '', idle = 0, hp0 = null; // n＝あいての HP が かわった 回数（≒ 正解した 数）
  const t0 = Date.now();
  const click = re => { const e = [...document.querySelectorAll('button')].find(x => re.test(x.innerText || '')); if (e) { e.click(); return true; } return false; };
  const id = setInterval(() => {
    const s = window.__advBattleState && window.__advBattleState();
    if (!s || !document.body.innerText.match(/たたかう|こうさん|タップで|せいげん|つぎへ|正解|せいかい|こたえ/) && ++idle > 40 || Date.now() - t0 > 90000) { clearInterval(id); done(n); return; }
    const key = `${s.phase}|${s.oppHp}|${s.activeIdx}`;
    if (s.phase === 'command') click(/たたかう/);
    else if (s.phase === 'question') {
      if (last !== key) { if (force) window.__advForceOppHp(1); else window.__advForceMyHp(9999); last = key; }
      else { if (s.oppHp !== hp0) { hp0 = s.oppHp; n++; } window.__advAnswer(true); }
    } else if (s.phase === 'result') window.__advProceed();
    else { const t = [...document.querySelectorAll('*')].filter(x => /タップで(つぎへ|とじる)/.test(x.textContent || '')).pop(); if (t) t.click(); else click(/つぎへ|すすむ|とじる/); }
  }, 250);
}), force);
const PART = process.env.PART || 'all'; const on = k => PART === 'all' || PART === k;
if (on('a')) {
console.log('1. 1人目に 勝つ');
ok(await start('elite'), '1人目との バトル'); ok((await lg()).battle, 'バトル中の しるしが つく');
await winAll(); await wait(600); await shot('1-win1'); await clear();
ok((await lg()).progress === 1 && !(await lg()).battle, '1人 つづけて 勝った'); await shot('1-hud');
console.log('2. バトルの とちゅうで よみこみなおす → 1人目から');
ok(await start('elite'), '2人目との バトル');
await p.reload({ waitUntil: 'domcontentloaded' }); await p.getByText('ゲームスタート').first().click({ timeout: 60000 }).catch(() => {}); await wait(2500);
await p.getByText('ぼうけんに でる').first().click().catch(() => {}); await wait(4000);
await until(async () => p.evaluate(() => !!window.__advState), 40, 400); await wait(800);
if (process.env.DEBUG) await shot('debug');
if (process.env.DEBUG) console.log(JSON.stringify(await lg()), (await text()).slice(0, 200));
ok(/とちゅうで やめた/.test(await text()) , 'わけを 言う'); await clear();
ok((await lg()).progress === 0, '連勝は 0');
console.log('3. 町へ 出る → 1人目から');
await p.evaluate(() => { window.__advLeague(3); window.__advTown('ketaba'); }); await wait(1500);
ok((await lg()).progress === 0, '連勝は 0');
}
if (on('b')) {
console.log('4. チャンピオン');
await p.evaluate(() => window.__advTown('league')); await wait(1500); await clear();
await p.evaluate(() => window.__advLeague(4)); await wait(1500);
ok(await start('champion'), 'チャンピオンとの バトル'); await wait(800); await shot('4-champ-intro');
await until(async () => (await bs())?.phase === 'command', 40, 300); await shot('4-champ');
ok((await bs()).hell, 'HELL級の きまり'); ok(/チャンピオン戦では つかえない/.test(await text()), 'どうぐは つかえない');
const n = await winAll(false); await wait(600);
ok(n >= 20, `20問いじょう 正解して 勝つ（${n}問）`); await shot('4-champ-win'); await clear();
const l = await lg(); ok(l.champion && l.progress === 5 && l.best === 5, 'チャンピオンに なる');
await talk('champion'); await until(async () => /また 1人目から/.test(await text()), 20, 200); ok(!(await inBattle()), 'つづけて もう一度は できない'); await clear();
}
if (on('c')) {
console.log('5. 負ける → 入り口・1人目から');
await p.evaluate(() => window.__advLeague(2)); await wait(1500);
ok(await start('elite'), '3人目との バトル');
await until(async () => (await bs())?.phase === 'command', 40, 300);
await p.getByText('こうさんする').first().click({ force: true }); await wait(500);
await p.getByRole('button', { name: 'こうさんする' }).last().click({ force: true }); await wait(1200);
await until(async () => !(await inBattle()), 30, 300); await wait(500); await shot('5-lose'); await clear(); await wait(1500);
ok((await lg()).progress === 0, '1人目から');
ok((await st()).npcs.filter(x => x.kind === 'elite').length >= 1, '1人目が 立っている'); await shot('5-start');
}
await b.close();
console.log(fails ? `\n${fails} こ 不合格` : '\nぜんぶ 合格'); process.exit(fails ? 1 : 0);
