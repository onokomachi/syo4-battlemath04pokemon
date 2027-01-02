// 本物の ゲーム画面を 録る。 node record.mjs base charge solve flags（省くと ぜんぶ）
// 作りものの 進みぐあい（saves.mjs）・おためし。勝敗・数・エナジーは いじらない：⚡は ぜんぶ 本当に 問題を 解いて もらう（開発用の 近道は 使わない）
import { recordCam, push, pushEase, mix, F, openGame } from './lib.mjs';
import { storage } from './saves.mjs';
import { toBase, toBattle, click, answer, keyButton, keysFor, submit, earn, energy, CARD } from './battle.mjs';

const beat = (k) => k * 0.48;
const at = (from, t) => F(t) - F(from);

// 陣地の 画面（1536×864）の ます → 画面の 場所
const bcell = (x, y) => [376 + 28 * x + 14, 113 + 28 * y + 14];
// 戦場の ます → 画面の 場所
const cell = (x, y) => [216 + 39.43 * (x + 0.5), 72 + 39.4 * (y + 0.5)];
const NAMES = { a: 'ボーダー', b: 'ダブルショット', c: 'パフ', d: 'リミックス', e: 'ヨーヨー' };
const catBtn = (g, k) => g.page.locator('[data-testid=battle-hotbar] button').filter({ hasText: NAMES[k] }).first();
// ネコを 出す：水色の 出せる ますの うち、ほかの ネコが いない ますで、ねらいに いちばん 近い ところ（ユニットを 押すと 命令に なって しまうので）
const deploy = async (g, k, x, y) => {
  const btn = catBtn(g, k);
  await g.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'とじる')?.click());
  if (g.sel !== k) { await btn.dispatchEvent('click'); g.sel = k; }
  const p = await g.eval(([tx, ty]) => {
    let best = null, d = 1e9;
    for (const c of document.querySelectorAll('[data-testid=reach-cell]')) {
      const r = c.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      if (!top || top.closest('[data-testid=unit-hit],[data-testid=unit-art],button,[data-testid=hand]')) continue;
      const q = (x - tx) ** 2 + (y - ty) ** 2;
      if (q < d) { d = q; best = [x, y]; }
    }
    return best;
  }, cell(x, y));
  if (p) await g.page.mouse.click(...p); else await g.page.mouse.click(...cell(x, y));
  await g.page.mouse.move(2, 2);
};
// 撮らずに ネコを 出しながら 待つ（待ち時間の 早送り）
let di = 0;
const SPOTS = [[5, 6], [5, 9], [4, 7], [6, 8], [4, 5], [4, 10], [5, 8], [3, 6], [3, 9], [6, 7]];
async function waitAndDeploy(g, sec, every = 0.5) {
  for (let t = 0; t < sec; t += every) {
    for (const k of 'abcde') { const [x, y] = SPOTS[di++ % SPOTS.length]; await deploy(g, k, x, y); }
    await g.skip(every);
  }
}
const cats = (g) => g.eval(() => [...document.querySelectorAll('[data-testid=unit-art]')].map((e) => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, b.width, e.closest('[data-team]')?.getAttribute('data-team') || e.getAttribute('data-team') || '']; }));
// ネコの 前の ほうを 追う カメラ（なめらかに）
const follow = (start, end, w0, w1, q = 0.75) => {
  let cur = start;
  return async (i, g, n) => {
    const u = (await cats(g)).filter((c) => c[0] > 240 && c[0] < end);
    if (u.length) {
      const xs = u.map((c) => c[0]).sort((a, b) => a - b);
      const x = xs[Math.floor((xs.length - 1) * q)];
      const ys = u.filter((c) => Math.abs(c[0] - x) < 160).map((c) => c[1]);
      const y = ys.reduce((a, b) => a + b, 0) / ys.length;
      cur = [cur[0] + (x - cur[0]) * 0.08, cur[1] + (y - cur[1]) * 0.06];
    }
    return [cur[0], cur[1], w0 + (w1 - w0) * (i / Math.max(1, n - 1))];
  };
};

// ⚡0 で ネコを 出そうと すると ゲームの 知らせが 出る（知らせは 上の まん中）
const recordStop = (g) => {
  // 同じ ネコを 何回か 押す（そのたびに ゲームが 同じ 知らせを 出す。敵の 増援の 知らせに 上書きされるので）
  const tap = async (g) => { await deploy(g, 'a', 5, 7); console.log('知らせ', await g.eval(() => document.querySelector('[data-testid=battle-notice]')?.innerText)); };
  return recordCam(g, 'stop', 24.00, 25.92, push([910, 285, 760], [905, 282, 730]), { [at(24.00, 24.48)]: tap, [at(24.00, 24.72)]: tap, [at(24.00, 24.96)]: tap });
};
const recordCards = async (g) => {
  const b = await CARD(g, 1).boundingBox();
  await recordCam(g, 'cards', 25.92, 26.88, push([400, 640, 824], [400, 650, 790]), {
    [at(25.92, 26.40)]: async (g) => { await g.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await g.page.mouse.down(); },
    [at(25.92, 26.88) - 2]: async (g) => { await g.page.mouse.up(); await g.page.mouse.move(2, 2); },
  });
};
// いちばん ネコが 集まっている ところを 追う カメラ
const cluster = (start, w0, w1, minX = 0) => {
  let cur = null;
  return async (i, g, n) => {
    const u = (await cats(g)).filter((c) => c[0] > Math.max(240, minX) && c[0] < 1330);
    if (u.length) {
      let best = [], bn = 0;
      for (const c of u) { const near = u.filter((o) => Math.abs(o[0] - c[0]) < 170 && Math.abs(o[1] - c[1]) < 100); if (near.length > bn) { bn = near.length; best = near; } }
      const t = [best.reduce((a, c) => a + c[0], 0) / bn, best.reduce((a, c) => a + c[1], 0) / bn];
      cur = cur ? [cur[0] + (t[0] - cur[0]) * 0.04, cur[1] + (t[1] - cur[1]) * 0.04] : t;
    }
    const c = cur ?? start;
    // 上の 帯（HUD）が 入らない 高さに
    return [c[0], Math.max(c[1], 74 + (w0 * 9) / 32), w0 + (w1 - w0) * (i / Math.max(1, n - 1))];
  };
};
const scenes = {
  // 2a：基地を きずく（拍ごとに 置く）
  async base() {
    const g = await toBase();
    await g.pause(); await g.skip(0.5);
    const pick = (name) => g.page.locator('[data-guide=base-shop] button').filter({ hasText: name }).first().dispatchEvent('click');
    const put = (name, x, y) => async () => { await pick(name); await g.skip(1 / 30); await g.page.mouse.click(...bcell(x, y)); await g.page.mouse.move(2, 2); };
    const plan = [
      [['コア', 2, 7]], [['キャンプ', 3, 5]], [['壁', 6, 6], ['壁', 6, 7]], [['壁', 6, 8], ['壁', 6, 9]],
      [['砲台', 5, 5]], [['砲台', 5, 10]], [['電撃トラップ', 7, 7]], [['電撃トラップ', 7, 8]],
      [['キャンプ', 3, 9]], [['壁', 6, 5]], [['壁', 6, 10]], [['砲台', 5, 7], ['砲台', 5, 8]],
    ];
    const ev = {};
    plan.forEach((list, k) => list.forEach(([n, x, y], j) => { ev[at(7.68, 7.68 + beat(k) + j * 0.24)] = put(n, x, y); }));
    await recordCam(g, 'base', 7.68, 13.44, push([514, 362, 405], [508, 356, 374]), ev);
    await g.close();
  },
  // 2b・2c：ネコを 次々に 出す → 突撃（⚡は 先に 本当に 解いて ためる）
  async charge() {
    const g = await toBattle();
    for (let i = 0; i < 5; i++) console.log('解いた', await earn(g, 2), await energy(g)); g.sel = null;
    await g.pause(); await g.skip(0.3);
    const order = [['a', 5, 7], ['b', 4, 9], ['c', 5, 8], ['d', 3, 6], ['e', 6, 8], ['a', 5, 5], ['b', 4, 7], ['e', 5, 10]];
    const ev = {};
    order.forEach(([k, x, y], j) => { ev[at(13.44, 13.44 + beat(j))] = async (g) => { await deploy(g, k, x, y); }; });
    await recordCam(g, 'deploy', 13.44, 17.28, push([430, 385, 600], [470, 385, 520]), ev);
    await waitAndDeploy(g, 4);
    const ev2 = {};
    for (let j = 0; j < 8; j++) ev2[at(17.28, 17.28 + beat(j))] = async (g) => { await deploy(g, 'abeab'[j % 5], ...SPOTS[j]); };
    await recordCam(g, 'march', 17.28, 21.12, follow([640, 385], 1250, 640, 560), ev2);
    // 先頭が 敵の 基地に つくまで 早送り
    for (let t = 0; t < 30; t++) {
      const front = Math.max(0, ...(await cats(g)).filter((c) => c[0] < 1300).map((c) => c[0]));
      const u = (await cats(g)).filter((c) => c[0] > 1000);
      console.log('march', t, Math.round(front), u.length, await energy(g));
      if (u.length >= 6) break;
      await waitAndDeploy(g, 1);
    }
    // ゲームの 知らせの 札は 長く 写さない（消すだけ。足さない）
    await g.page.addStyleTag({ content: '[data-testid=battle-notice]{display:none!important}' });
    await recordCam(g, 'assault', 21.12, 23.04, push([1090, 385, 520], [1120, 385, 470]));
    await g.close();
  },
  // 3：エナジー0 → 問題カード → 4：正解 → ⚡ → 大軍 → ボス
  async solve() {
    const g0 = await toBattle();
    await g0.pause();
    await deploy(g0, 'a', 5, 6); await deploy(g0, 'b', 5, 9); await g0.skip(3);
    console.log('energy', await energy(g0));
    const g = g0;
    await recordCam(g, 'hud0', 23.04, 24.00, push([1275, 60, 330], [1275, 52, 290]));
    await recordStop(g);
    await recordCards(g);
    await g.page.setViewportSize({ width: 1536, height: 1200 });
    await g.skip(0.6);
    const p = await answer(g);
    console.log('問題', JSON.stringify(p));
    await recordCam(g, 'quiz', 26.88, 30.72, push([768, 283, 700], [768, 275, 640]));
    await g.close();
  },
  // 3 の 続き：本物の キーで 答える → 正解 → ⚡ → 大軍 → ボス（上と 同じ 手順で 問題を ひらいてから）
  async after() {
    const g = await toBattle({}, { level: 29 });
    await g.pause();
    await deploy(g, 'a', 5, 6); await deploy(g, 'b', 5, 9); await g.skip(3);
    await CARD(g, 1).dispatchEvent('click'); await g.skip(1.0);
    await g.page.setViewportSize({ width: 1536, height: 1200 });
    await g.skip(0.6); await g.page.waitForTimeout(500);
    const p = await answer(g);
    console.log('問題', p.a, p.text.replace(/\n/g, ' '));
    // 本物の キーを 拍に 合わせて 押す
    const keys = keysFor(p.steps[0]);
    const ev = {};
    let t = 30.72 + 0.24;
    const down = async (g, loc) => { const bb = await loc.boundingBox(); await g.page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await g.page.mouse.down(); };
    const up = async (g) => { await g.page.mouse.up(); await g.page.mouse.move(2, 2); };
    for (const k of keys) {
      if (['帯分数', '分数', '整数'].includes(k) && !(await keyButton(g, k).count())) continue;
      ev[at(30.72, t)] = (g) => down(g, keyButton(g, k)); ev[at(30.72, t) + 4] = up; t += 0.24;
    }
    const nb = await keyButton(g, '▶').boundingBox();
    const boxTop = 425, bottom = nb.y + nb.height + 16;
    const w = Math.max(900, (bottom - boxTop) * 16 / 9);
    console.log('keypad', Math.round(nb.y), Math.round(w));
    await recordCam(g, 'type', 30.72, 32.64, push([768, (boxTop + bottom) / 2, w * 1.04], [768, (boxTop + bottom) / 2, w]), ev);
    // こたえる → せいかい
    await submit(g).dispatchEvent('click'); await g.skip(0.3);
    await g.page.evaluate(() => { const o = document.querySelector('[data-testid=quiz-overlay]'); for (const e of [o, ...o.querySelectorAll('*')]) if (e.scrollTop) e.scrollTop = 0; });
    await g.skip(0.2);
    const bn = await g.page.locator('[data-testid=quiz-overlay]').getByText(/せいかい/).first().boundingBox().catch(() => null);
    console.log('banner', JSON.stringify(bn));
    const byc = bn ? bn.y + bn.height / 2 : 150;
    await recordCam(g, 'result', 32.64, 34.08, push([768, byc + 150, 760], [768, byc + 130, 660]));
    await g.page.setViewportSize({ width: 1536, height: 864 });
    await recordCam(g, 'gain', 34.08, 35.04, push([1275, 60, 330], [1275, 52, 290]), {
      3: async (g) => { await g.page.getByText('戦場へもどる').first().dispatchEvent('click'); },
    });
    console.log('energy after', await energy(g));
    // つづけて 本当に 解いて ⚡を ためる（撮らない）
    for (let i = 0; i < 9; i++) { console.log('解いた', await earn(g, 2), await energy(g)); g.sel = null; await g.skip(0.2); }
    await waitAndDeploy(g, 14, 1);
    console.log('army', (await cats(g)).length, await energy(g));
    const ev3 = {};
    for (let j = 0; j < 8; j++) ev3[at(35.04, 35.04 + beat(j) / 2)] = async (g) => { await deploy(g, 'abecd'[j % 5], ...SPOTS[j]); };
    await recordCam(g, 'army', 35.04, 36.96, cluster([640, 385], 760, 680), ev3);
    await waitAndDeploy(g, 6, 1);
    await recordCam(g, 'rush', 36.96, 38.88, cluster([900, 300], 620, 540, 760), {});
    for (let t = 0; t < 14; t++) {
      const u = (await cats(g)).filter((c) => c[0] > 1160 && c[1] < 360);
      console.log('rush', t, u.length, await energy(g));
      if (u.length >= 5) break;
      await waitAndDeploy(g, 1, 1);
    }
    await recordCam(g, 'boss', 38.88, 40.32, push([1200, 245, 500], [1215, 235, 420]));
    await g.close();
  },
  // 4 の 山：大軍が 攻めこむ → 章の ボス（⚡は 本当に 解いて ためる。早送りは 待ち時間だけ）
  async climax() {
    const g = await toBattle({}, { level: 29 });
    for (let i = 0; i < 11; i++) { console.log('解いた', await earn(g, 2), await energy(g)); g.sel = null; }
    await g.pause(); await g.skip(0.3);
    for (let t = 0; t < 40; t++) {
      const u = (await cats(g)).filter((c) => c[0] > 930);
      console.log('wait', t, u.length, await energy(g));
      if (u.length >= 14 && t > 17) break;
      await waitAndDeploy(g, 1, 1);
    }
    // ゲームの 知らせの 札は 長く 写さない（消すだけ。足さない）
    await g.page.addStyleTag({ content: '[data-testid=battle-notice]{display:none!important}' });
    await recordCam(g, 'rush', 36.96, 38.88, cluster([1000, 300], 640, 560, 850));
    for (let t = 0; t < 12; t++) {
      const u = (await cats(g)).filter((c) => c[0] > 1130 && c[1] < 390);
      console.log('boss-wait', t, u.length, await energy(g));
      if (u.length >= 8) break;
      await waitAndDeploy(g, 1, 1);
    }
    await recordCam(g, 'boss', 38.88, 40.32, push([1090, 258, 500], [1112, 250, 430]));
    await g.close();
  },
  // ⚡の 前と 後（同じ たたかい）：ネコと 敵の 基地も 入れて 撮る。solve の hud0・after の gain を 上書きする
  async nums() {
    const g = await toBattle({}, { level: 29 });
    await g.pause();
    await deploy(g, 'a', 5, 6); await deploy(g, 'b', 5, 9); await g.skip(9);
    await g.page.addStyleTag({ content: '[data-testid=battle-notice]{display:none!important}' });
    const c = await cats(g);
    // 前：⚡0 に 寄った ところから 戦場へ 引く ／ 後：戦場から ⚡の 数字へ 寄る
    const wide = [940, 233, 800], near = [1090, 158, 500];
    console.log('cats', JSON.stringify(c), 'energy', await energy(g));
    await recordCam(g, 'hud0', 23.04, 24.00, pushEase(near, wide));
    console.log('解いた', await earn(g, 1), await energy(g));
    g.sel = null; await g.skip(0.4);
    await recordCam(g, 'gain', 34.08, 35.04, pushEase(wide, near));
    await g.close();
  },
  // 2c：大軍が 敵の 基地に とりつく（⚡は 本当に 解いて ためる）
  async assault() {
    const g = await toBattle({}, { level: 29 });
    for (let i = 0; i < 10; i++) { console.log('解いた', await earn(g, 2), await energy(g)); g.sel = null; }
    await g.pause(); await g.skip(0.3);
    for (let t = 0; t < 34; t++) {
      const u = (await cats(g)).filter((c) => c[0] > 1130);
      console.log('wait', t, u.length, await energy(g));
      if (u.length >= 7 && t > 20) break;
      await waitAndDeploy(g, 1, 1);
    }
    // ゲームの 知らせの 札は 長く 写さない（消すだけ。足さない）
    await g.page.addStyleTag({ content: '[data-testid=battle-notice]{display:none!important}' });
    await recordCam(g, 'assault', 21.12, 23.04, cluster([1180, 320], 520, 450, 1050));
    await g.close();
  },
  // 3b だけ 録りなおし（同じ 手順）：知らせが 上に 出るので 画面の 上を 入れる
  async stop() {
    const g = await toBattle();
    await g.pause();
    await deploy(g, 'a', 5, 6); await deploy(g, 'b', 5, 9); await g.skip(3 + 29 / 30);
    console.log('energy', await energy(g));
    await recordStop(g);
    await recordCards(g);
    await g.close();
  },
  // 4：月の ちずの 制圧の 旗
  async flags() {
    const g = await openGame({ vw: 1536, vh: 864, dsf: 1, storage: storage({ flags: 9 }) });
    await g.page.waitForSelector('[data-testid=home]'); await g.page.waitForTimeout(600);
    await click(g, 'hub-fight'); await click(g, 'territory-card', 1200);
    await g.pause();
    const top = await g.eval(() => {
      const r = document.querySelector('[data-testid=region-bignum]');
      let n = r.parentElement; while (n && !(n.scrollHeight > n.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(n).overflowY))) n = n.parentElement;
      window.__cmScroll = n;
      n.scrollTop += r.getBoundingClientRect().top - n.getBoundingClientRect().top - 12;
      return n.scrollTop;
    });
    await g.skip(0.5); await g.settle(1200);
    const n = F(42.24) - F(40.32);
    await recordCam(g, 'flags', 40.32, 42.24, push([768, 380, 820], [768, 390, 800]), Object.fromEntries(Array.from({ length: n }, (_, i) => [i, (g) => g.eval((v) => { window.__cmScroll.scrollTop = v; }, top + 560 * (i / (n - 1)))])));
    await g.close();
  },
};

const want = process.argv.slice(2);
for (const name of want.length ? want : Object.keys(scenes)) await scenes[name]();
