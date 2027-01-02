// 場面ごとに 本物のゲーム画面を 録る。 node record.mjs s1 s2 ...（省くと ぜんぶ）
import fs from 'node:fs';
import path from 'node:path';
import { openGame, FRAMES, FPS, HERE } from './lib.mjs';
import { makeSave, storageFor, toAdventure, TOWNS, MONSTER_DEX, MONSTERS_BY_UNIT, mon, REPO } from './saves.mjs';
import { execFileSync } from 'node:child_process';
import { hijack, lerpCam } from './lowcam.mjs';

const cues = JSON.parse(fs.readFileSync(path.join(HERE, 'cues.json'), 'utf8'));
const B = (k) => cues.offset + cues.beatSec * k;
const F = (t) => Math.round(t * FPS);
const len = (a, b) => (F(b) - F(a)) / FPS;           // a秒〜b秒の 長さ（コマに合わせる）
const at = (start, t) => F(t) - F(start);            // 場面の中の コマ番号

const seenEvents = [...TOWNS.map((t) => 'intro:' + t.id), 'intro:league'];
const PARTY = (lv) => [mon('mon-040', lv, 0), mon('mon-002', lv - 1, 1), mon('mon-103', lv - 1, 2)];
const save = (o) => makeSave({ seenEvents, ...o });
const FIELD_ONLY = '.fixed.inset-0.z-30.bg-black>*:not(:first-child){opacity:0!important}';
const still = (name) => { fs.mkdirSync(path.join(FRAMES, 'stills'), { recursive: true }); return path.join(FRAMES, 'stills', name + '.jpg'); };

async function dialogues(g, max = 12) {
  for (let i = 0; i < max; i++) {
    const hit = await g.eval(() => { const e = [...document.querySelectorAll('*')].find((x) => x.children.length === 0 && /タップで/.test(x.textContent)); e?.click(); return !!e; });
    if (!hit) return;
    await g.skip(0.25);
  }
}
const state = (g) => g.eval(() => window.__advBattleState());
async function padDown(g, dx, dy) {
  const box = await g.page.getByLabel('うごかす').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await g.page.mouse.move(cx, cy); await g.page.mouse.down();
  await g.page.mouse.move(cx + dx * 62, cy + dy * 62, { steps: 3 });
}

// ボタンを 本当に 押しこむ（押した ようすが 画面に 出る）
async function press(g, locator) {
  const b = await locator.boundingBox();
  await g.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await g.page.mouse.down();
}
// 町の札の 場所（画面に対する 割合）
const cardRects = (g) => g.eval((names) => Object.fromEntries(names.map((n, i) => {
  const b = [...document.querySelectorAll('button')].find((e) => e.innerText.includes(`${i + 1}. ${n}`));
  if (!b) return [i + 1, null];
  const r = b.getBoundingClientRect();
  return [i + 1, [r.left / innerWidth, r.top / innerHeight, r.right / innerWidth, r.bottom / innerHeight].map((v) => +v.toFixed(3))];
})), TOWNS.map((t) => t.name));

const scenes = {
  // 1: 夕焼けの中、背中の うしろの 低い カメラ → 草ごしに 背中
  async s1() {
    const cuts = [
      // [名前, 始点x, 始点z, 歩く強さ, カメラ 始め, カメラ 終わり, 秒]
      ['s1a', -1.2, 0, 0.25, { dx: 1.0, dy: 1.9, dz: 7.4, lx: 0.4, ly: 2.1, lz: -6, fov: 52 }, { dx: 0.9, dy: 1.6, dz: 6.0, lx: 0.4, ly: 2.0, lz: -6, fov: 52 }, len(0, B(12))],
      ['s1b', -17.5, -13.5, 0.08, { dx: 1.0, dy: 0.75, dz: 5.6, lx: 0.2, ly: 1.5, lz: -4, fov: 50 }, { dx: 0.3, dy: 0.85, dz: 5.0, lx: 0.1, ly: 1.5, lz: -4, fov: 50 }, len(B(12), B(20))],
    ];
    for (const [name, x, z, power, c0, c1, sec] of cuts) {
      const g = await openGame({ vw: 1536, vh: 864, dsf: 1.25, css: FIELD_ONLY, storage: storageFor(save({ townId: 'ketaba', owned: PARTY(12) })) });
      await toAdventure(g); await g.pause();
      await hijack(g);
      await g.eval((c) => { window.__cmCam = c; }, c0);
      await g.eval(([x, z]) => window.__advTeleport(x, z), [x, z]); await g.skip(0.3);
      await padDown(g, 0, -power); await g.skip(0.3); await g.settle(800);
      const n = Math.round(sec * FPS);
      await g.record(name, sec, Object.fromEntries(Array.from({ length: n }, (_, i) => [i, (g) => g.eval((c) => { window.__cmCam = c; }, lerpCam(c0, c1, i / (n - 1)))])));
      await g.close();
    }
  },
  // 2・3: 出会い→解く→こうげき→ボールで つかまえる
  async s2() {
    const g = await openGame({ vw: 1280, vh: 720, dsf: 3.75, storage: storageFor(save({ townId: 'cake', owned: PARTY(14) })) });
    await toAdventure(g); await g.pause();
    const pool = MONSTERS_BY_UNIT['分数'];
    const i = pool.findIndex((m) => m.id === 'mon-106');
    await g.eval(([i, n]) => { const r = Math.random; Math.random = () => (i + 0.5) / n; window.__advEncounter(); Math.random = r; }, [i, pool.length]);
    await g.skip(0.07); await g.settle();
    let S = B(20);
    let ans;
    const ev = {};
    const key = (beat, n) => {
      ev[at(S, B(beat))] = async (g) => { ans ??= (await state(g)).answer.split(''); await press(g, g.page.getByRole('button', { name: ans[n], exact: true }).first()); };
      ev[at(S, B(beat)) + 4] = (g) => g.page.mouse.up();
    };
    ev[at(S, B(24))] = (g) => dialogues(g);
    ev[at(S, B(27))] = async (g) => { await g.page.setViewportSize({ width: 1024, height: 576 }); await g.click(/たたかう/); };
    ev[at(S, B(28))] = (g) => g.settle(200);
    key(30, 0); key(32, 1); key(34, 2);
    ev[at(S, B(36)) - 4] = (g) => press(g, g.page.getByRole('button', { name: /こうげき/ }).first());
    ev[at(S, B(36))] = async (g) => {
      // 結果の 札は すこし あとで 出す（下の 命中が 見えるように）
      g.hide = await g.page.addStyleTag({ content: '.absolute.inset-0.z-40{visibility:hidden!important}' });
      await g.page.mouse.up(); await g.page.mouse.move(2, 2);
      await g.page.setViewportSize({ width: 1280, height: 720 });
    };
    ev[at(S, B(40))] = (g) => g.hide.evaluate((e) => e.remove());
    await g.record('s2', len(S, B(42)), ev);
    // 撮らずに 2問 正解して 相手のHPを へらす（本物の こうげき。数は いじらない）
    await g.click(/つぎへ/); await g.skip(0.5);
    for (let n = 0; n < 2; n++) {
      await g.click(/たたかう/); await g.skip(0.5);
      await g.eval(() => window.__advAnswer(true)); await g.skip(0.8);
      await g.click(/つぎへ/); await g.skip(0.8);
      console.log('HP', (await state(g)).oppHp);
    }
    await g.skip(2);
    await g.eval(() => { window.__cmHideEmpty = true; }); // 文字が 出る前の 空の 吹き出しは 写さない
    S = B(42);
    await g.record('s3', len(S, B(52)), {
      [at(S, B(43))]: (g) => g.click(/ボール/),
      // 投げる しゅんかんだけ 乱数を固定して、かならず つかまる回を 撮る
      [at(S, B(48) - 1.4)]: async (g) => { await g.eval(() => { const r = Math.random; Math.random = () => 0; [...document.querySelectorAll('button')].find((b) => /サンスウボール/.test(b.innerText)).click(); Math.random = r; }); },
    });
    await g.close();
  },
  // 3: 図鑑が うまる
  async dex() {
    const g = await openGame({ vw: 1280, vh: 720, dsf: 2, storage: storageFor(save({ townId: 'ketaba', owned: PARTY(20) })) });
    await toAdventure(g); await g.pause();
    const ids = MONSTER_DEX.map((m) => m.id);
    let s = 11; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    await g.eval(() => window.__advOverlay('dex')); await g.skip(0.5);
    let have = 0;
    for (const [n, count] of [[0, 14], [1, 55], [2, 106], [3, 160], [4, 202]]) {
      const add = ids.slice(have, count); have = count;
      await g.eval((add) => add.forEach((id) => window.__advGive(id, 5)), add);
      await g.skip(0.3); await g.settle(1500); await g.skip(0.1);
      console.log(await g.eval(() => document.body.innerText.match(/ずかん\s+\d+ \/ \d+/)?.[0]));
      await g.shot(still('dex' + n));
    }
    await g.eval(() => window.__advOverlay('none'));
    await g.close();
  },
  // 4: 地図・ジム
  async town() {
    const badges = TOWNS.slice(0, 6).map((t) => t.id);
    let g = await openGame({ vw: 1280, vh: 720, dsf: 3, storage: storageFor(save({ townId: 'tile', badges, owned: PARTY(30) })) });
    await toAdventure(g); await g.pause();
    await g.eval(() => window.__advOverlay('map')); await g.skip(0.5); await g.settle(); await g.shot(still('map'));
    fs.writeFileSync(still('map').replace('.jpg', '.json'), JSON.stringify(await cardRects(g)));
    await g.close();
    const town = TOWNS.find((t) => t.id === 'shizuku');
    const pool = MONSTERS_BY_UNIT[town.unit];
    const mastery = Object.fromEntries(pool.map((m) => [m.subtopic, { subTopic: m.subtopic, attempts: 5, corrects: 5, streak: 4, mastered: false, lastSeen: 1 }]));
    const owned = PARTY(30);
    g = await openGame({ vw: 1280, vh: 720, dsf: 1.5, storage: storageFor(save({ townId: town.id, owned, dexCaught: [...owned.map((o) => o.defId), ...pool.map((m) => m.id)], defeatedNpcs: town.npcs.filter((n) => n.kind === 'trainer').map((n) => n.id) }), { extra: { fb_skill_mastery_v1: JSON.stringify(mastery) } }) });
    await toAdventure(g); await g.pause();
    const m = town.npcs.find((n) => n.kind === 'master');
    // どうじょうの 看板と 単元マスターへ 近づく
    const hide = await g.page.addStyleTag({ content: FIELD_ONLY });
    await g.eval(([x, z]) => window.__advTeleport(x, z), [m.x, m.z + 6.5]); await g.skip(2.5);
    await padDown(g, 0, -0.3);
    await g.record('dojo', len(B(68), B(70)));
    await g.page.mouse.up(); await hide.evaluate((e) => e.remove());
    await g.eval(([x, z]) => window.__advTeleport(x, z), [m.x, m.z + 2.5]); await g.skip(0.6);
    await g.click(/はなす/); await g.skip(0.6); await dialogues(g, 10); await g.skip(0.8); await g.settle();
    console.log('gym', JSON.stringify((await state(g).catch(() => null))?.phase));
    await g.page.addStyleTag({ content: '.absolute.inset-0.z-30.items-end{visibility:hidden!important}' }); await g.skip(0.1);
    await g.record('gym', len(B(70), B(72)));
    await g.close();
  },
  // 4: 進化・リーグの回廊
  async evo() {
    const mastery = { '大きい数のよみかき': { subTopic: '大きい数のよみかき', attempts: 5, corrects: 5, streak: 5, mastered: true, lastSeen: 1 } };
    let g = await openGame({ vw: 1280, vh: 720, dsf: 1.5, storage: storageFor(save({ townId: 'ketaba', owned: [mon('mon-001', 20, 0), mon('mon-040', 20, 1), mon('mon-103', 20, 2)] }), { extra: { fb_skill_mastery_v1: JSON.stringify(mastery) } }) });
    await toAdventure(g); await g.pause();
    await g.eval(() => window.__advEncounter()); await g.skip(0.6); await dialogues(g);
    await g.click(/たたかう/); await g.skip(0.6);
    await g.eval(() => window.__advForceOppHp(1)); await g.skip(0.1);
    await g.eval(() => window.__advAnswer(true)); await g.skip(0.8);
    await g.click(/つぎへ/); await g.skip(0.8);
    for (let i = 0; i < 12; i++) { // 「たおした」の文 → 勝ち → 進化
      if (await g.eval(() => !window.__advBattleState || !document.querySelector('.fixed.inset-0.z-40.bg-slate-900'))) break;
      const s = await state(g);
      if (s.phase === 'win') break;
      await g.eval(() => { const e = [...document.querySelectorAll('*')].find((x) => x.children.length === 0 && /タップで/.test(x.textContent)); e?.click(); }); await g.skip(0.3);
    }
    // 勝ちの文を 送りきって 進化の画面が 出たら 撮りはじめる
    for (let i = 0; i < 12; i++) {
      if (await g.eval(() => !!document.querySelector('.evolve-in'))) break;
      await g.eval(() => { const e = [...document.querySelectorAll('*')].find((x) => x.children.length === 0 && /タップで/.test(x.textContent)); e?.click(); }); await g.skip(1 / 30);
      await g.skip(0.07);
    }
    console.log('evolve', await g.eval(() => !!document.querySelector('.evolve-in')));
    await g.page.addStyleTag({ content: '.fixed.inset-0.z-30.bg-black>*:not(:first-child):not(.z-40){opacity:0!important}' });
    await g.settle(800);
    await g.record('evo', 3.2);
    await g.close();
    g = await openGame({ vw: 1536, vh: 864, dsf: 1.25, css: FIELD_ONLY, storage: storageFor(save({ townId: 'league', badges: TOWNS.map((t) => t.id), owned: PARTY(45) })) });
    await toAdventure(g); await g.pause(); await g.skip(0.5);
    await padDown(g, 0, -0.7); await g.skip(0.3);
    await g.record('league', len(B(80), B(84)));
    await g.close();
  },
  // 5: 伝説 HELL
  async hell() {
    const legends = ['legend-kazu', 'legend-keisan', 'legend-shosu', 'legend-bai', 'legend-graph'];
    const css = 'img.w-12{display:none!important} .w-28.shrink-0{visibility:hidden!important}'; // 伝説の姿は 写さない
    // 作りものの 学習記録：たし算・ひき算を「にがて」にして、図の ない 文字の問題が 出るようにする
    const weak = /帯分数\+|くり上がり|くり下がり|1や整数から|仮分数のひき算|帯分数−|和が|文しょうだい|のふくしゅう/;
    const mastery = Object.fromEntries(MONSTERS_BY_UNIT['分数'].map((m) => [m.subtopic, { subTopic: m.subtopic, attempts: 10, corrects: weak.test(m.subtopic) ? 3 : 10, streak: 0, mastered: false, lastSeen: 1 }]));
    const g = await openGame({ vw: 1024, vh: 576, dsf: 5, css, storage: storageFor(save({ townId: 'cake', legends, owned: PARTY(60) }), { extra: { fb_skill_mastery_v1: JSON.stringify(mastery) } }) });
    await toAdventure(g); await g.pause();
    await g.eval(() => window.__advShrineBattle('legend-bunsu')); await g.skip(0.5); await dialogues(g);
    await g.click(/たたかう/); await g.skip(0.2);
    await g.page.setViewportSize({ width: 640, height: 360 }); // せまい画面の ならび＝字と 帯が 大きい
    await g.skip(0.1); await g.settle();
    const limit = Number((await g.eval(() => document.body.innerText)).match(/せいげん (\d+)びょう/)[1]);
    console.log('hell limit', limit, JSON.stringify(await state(g)));
    const lead = B(88) - B(84);               // 2回目の こうげきを 場面の まん中の 拍に（残り時間が 少なくて 帯の 減りが 見える）
    await g.skip(Math.max(0, (limit * 2) / 3 - lead - 0.3));
    await g.record('hell', len(B(84), B(92)));
    await g.close();
  },
  // 5: ナンバリオン GOD（2回 変身）
  async god() {
    const g = await openGame({ vw: 1280, vh: 720, dsf: 2.25, storage: storageFor(save({ townId: 'ketaba', owned: PARTY(45) })) });
    await toAdventure(g); await g.pause();
    await g.eval(() => window.__advShrineBattle('mythical-number')); await g.skip(0.07); await g.settle(1000);
    await g.record('god1', len(B(92), B(96)));
    for (const [name, frac, a, b] of [['god2', 0.5, B(96), B(100)], ['god3', 0.2, B(100), B(108)]]) {
      await dialogues(g);
      await g.click(/たたかう/); await g.skip(0.6);
      // 変身の場面まで 進めるためだけに HP を かえる（へった量は 見せない）
      await g.eval((f) => window.__advForceOppHp(Math.round(window.__advBattleState().oppMaxHp * f)), frac); await g.skip(0.1);
      await g.eval(() => window.__advAnswer(true)); await g.skip(1.2);
      await g.settle();
      await g.record(name, len(a, b), { 0: (g) => g.eval(() => window.__advProceed()) });
      console.log(name, JSON.stringify(await state(g)));
    }
    await g.close();
  },
  // 5: ほかの伝説・幻 8体は 真っ黒の 影だけ（中の絵が 1画素も 残らないように つぶしてから 使う）
  async shadow() {
    const ids = ['legend-kazu', 'legend-keisan', 'legend-shosu', 'legend-bunsu', 'legend-bai', 'legend-graph', 'legend-zukei', 'mythical-zero'];
    const dir = path.join(FRAMES, 'sil'); fs.mkdirSync(dir, { recursive: true });
    for (const id of ids) {
      const out = path.join(dir, id + '.png');
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(REPO, 'public/assets/adventure/monsters', id + '.png'),
        '-vf', "format=rgba,scale=1024:-1:flags=bicubic,lutrgb=r=0:g=0:b=0:a='if(gt(val,96),255,0)'", out]);
      const px = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', out, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 28 });
      let bad = 0, solid = 0;
      for (let i = 0; i < px.length; i += 4) { if (px[i] || px[i + 1] || px[i + 2] || (px[i + 3] !== 0 && px[i + 3] !== 255)) bad++; if (px[i + 3]) solid++; }
      console.log(id, 'black pixels', solid, 'not-black', bad);
      if (bad) throw new Error('影に 色が のこった: ' + id);
    }
  },
  // 6: とじた町が ひらく（おためしの 台帳）と 題名
  async lock() {
    // 5番 → 8番 → 9番の町が 順に ひらく（熟達 3項目を 足した 台帳を 1枚ずつ）
    for (const [n, idx] of [[0, []], [1, [4]], [2, [4, 7]], [3, [4, 7, 8]]]) {
      const mastered = idx.flatMap((i) => MONSTERS_BY_UNIT[TOWNS[i].unit].slice(0, 3).map((m) => m.subtopic));
      const ledger = { v: 1, mastered, streak: {}, towns: {}, granted: [], day: '2027-01-08', earned: {}, dojoMastered: [] };
      const g = await openGame({ vw: 1280, vh: 720, dsf: 3, storage: storageFor(save({ townId: 'ketaba', owned: PARTY(12) }), { demo: false, extra: { bm_trial_ledger_v1: JSON.stringify(ledger) } }) });
      await toAdventure(g); await g.pause();
      await g.eval(() => window.__advOverlay('map')); await g.skip(0.5);
      // 2段目の 町が いちばん上に くるように、指で ずらしたのと 同じだけ スクロールする
      await g.eval((name) => {
        const b = [...document.querySelectorAll('button')].find((e) => e.innerText.includes('5. ' + name));
        let p = b.parentElement; while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
        p.scrollTop += b.getBoundingClientRect().top - innerHeight * 0.18;
      }, TOWNS[4].name);
      await g.skip(0.1); await g.settle(); await g.shot(still('lock' + n));
      if (n === 0) fs.writeFileSync(still('lock0').replace('.jpg', '.json'), JSON.stringify(await cardRects(g)));
      await g.close();
    }
  },
  async title() {
    const g = await openGame({ vw: 1280, vh: 720, dsf: 2.25, storage: storageFor(save({})) });
    await g.settle(3000);
    await g.eval(() => {
      const start = [...document.querySelectorAll('button')].find((b) => /ゲームスタート/.test(b.innerText));
      start.parentElement.style.display = 'none';
      const p = [...document.querySelectorAll('p')].find((e) => /町が ひらいて/.test(e.innerText)); if (p) p.style.visibility = 'hidden';
    });
    await g.settle(500); await g.shot(still('title'), 96);
    await g.close();
  },
};

const want = process.argv.slice(2);
for (const name of want.length ? want : Object.keys(scenes)) {
  console.log('== ' + name);
  await scenes[name]();
}
