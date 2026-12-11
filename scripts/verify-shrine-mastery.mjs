#!/usr/bin/env node
/**
 * 祠の「熟達」の条件の検査（utils/shrineMastery.ts と store/adventureStore.ts の shrineState）。
 *   node scripts/verify-shrine-mastery.mjs
 *
 * 条件（2026-12-10 先生と決めた。docs/BATTLE.md「伝説・祠」）：伝説の単元ごとに、次のどちらかを満たせば熟達の条件は満たす。
 *   1. SANMON の中の熟達（端末の学習ログ）が 半分（最低2）
 *   2. 単元アプリ（＋スタミナ道場）の熟達（サーバの status。kit の sanmonTownMastery）が 半分以上
 * 見るもの：祠の単元と kit の町の対応／アプリ側だけで満たす／SANMON 側だけで満たす／どちらも足りない／
 *   アプリの無い単元／名乗っていない（status なし）／表示の文（近いほう）／kit の割合との一致／
 *   祠の状態を出す所がぜんぶ同じ値を渡していること（食いちがいを作らない）。
 */
import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);

// ストアは localStorage を読む（学習ログの熟達）。node 用の入れ物を用意する
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
};
globalThis.window = globalThis;

const bundle = (entry, name) => {
  const out = path.join(os.tmpdir(), `sanmon-${name}-${process.pid}.cjs`);
  esbuild.buildSync({
    entryPoints: [path.join(root, entry)], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'error',
    define: { 'import.meta.env': '{}', 'import.meta': '{}' },
  });
  try { return req(out); } finally { fs.rmSync(out, { force: true }); }
};

const sm = bundle('utils/shrineMastery.ts', 'shrine-mastery');
const store = bundle('store/adventureStore.ts', 'shrine-store');
const towns = bundle('data/adventure/towns.ts', 'shrine-towns');
const legendsMod = bundle('data/adventure/legends.ts', 'shrine-legends');
const monsters = bundle('data/adventure/monsters.ts', 'shrine-monsters');
const kit = req(path.join(root, 'node_modules/learning-app-kit/dist/sanmon/index.js'));

let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log(`✗ ${msg}`); fails++; } };

// ---- 1. 祠の単元と kit の町の対応 ----
const unitNames = new Set(kit.SANMON_UNITS.map((u) => u.name));
for (const t of towns.TOWNS) ok(unitNames.has(t.unit), `町「${t.unit}」が kit の町（SANMON_UNITS）に無い`);
const legends = legendsMod.ALL_LEGENDS.filter((l) => l.kind === 'legend');
ok(legends.length === 7, `伝説は7体（いま ${legends.length}）`);
for (const l of legends) for (const u of l.units) {
  ok(unitNames.has(u), `伝説 ${l.id} の単元「${u}」が kit の町に無い`);
  ok(!!monsters.MONSTERS_BY_UNIT[u]?.length, `単元「${u}」に モンスターが いない`);
}
// すべての町に appId の カタログがある。大きい数・折れ線グラフ・角は 単元アプリができた（ookiikazu・oresen・kakudo。2026-12-11）が、はじめから開いたまま（alwaysOpen）
const noApp = kit.SANMON_UNITS.filter((u) => !u.appId).map((u) => u.name);
ok(noApp.length === 0, `appId の無い町は もう無い（いま ${noApp}）`);
const alwaysOpen = kit.SANMON_UNITS.filter((u) => u.alwaysOpen).map((u) => u.name).sort();
ok(JSON.stringify(alwaysOpen) === JSON.stringify(['大きい数のしくみ', '折れ線グラフと表', '角の大きさ'].sort()), `はじめから開いている町は 大きい数・折れ線グラフ・角（いま ${alwaysOpen}）`);

// ---- 2. 単元アプリ側の熟達（appMasteryByUnit）が kit の割合と一致する ----
const catalogs = req(path.join(root, 'node_modules/learning-app-kit/dist/catalog/index.js')).CATALOGS;
const skillsOfUnit = (u) => catalogs[u.appId].modules.filter((m) => !u.modules || u.modules.includes(m.module_id)).flatMap((m) => m.skills.map((s) => s.skill_id));
const statusWith = (appId, skills) => ({ stamina: 0, earnedToday: 0, towns: {}, apps: { [appId]: { mastered: skills, tests: {}, trial: 0, solo_days: 0 } } });
ok(Object.keys(sm.appMasteryByUnit(null)).length === 0, '名乗っていない（status なし）なら 空');
ok(Object.keys(sm.appMasteryByUnit(undefined)).length === 0, 'status が undefined でも 空');
for (const u of kit.SANMON_UNITS) {
  if (!u.appId) { ok(!(u.name in sm.appMasteryByUnit(statusWith('x', []))), `アプリの無い「${u.name}」は 入らない`); continue; }
  const all = skillsOfUnit(u);
  for (const k of [0, 1, Math.floor(all.length / 2) - 1, Math.floor(all.length / 2), Math.ceil(all.length / 2), all.length]) {
    const st = statusWith(u.appId, all.slice(0, Math.max(0, k)));
    const a = sm.appMasteryByUnit(st)[u.name];
    ok(!!a && a.total === all.length, `「${u.name}」の項目数 ${all.length}（いま ${a?.total}）`);
    ok(a && a.ratio === kit.sanmonTownMastery(st, u.key), `「${u.name}」${k}項目の割合が kit の sanmonTownMastery と同じ`);
    ok(a && Math.round(a.ratio * a.total) === Math.max(0, k), `「${u.name}」${k}項目 → 割合×項目数が もとの数にもどる`);
  }
}
// 同じアプリの別モジュールの熟達を 数えまちがえない（小数のしくみ／小数のかけ算とわり算 は app_id が同じ syousu）
{
  const dec = kit.SANMON_UNITS.find((u) => u.key === 'decimal');
  const mul = kit.SANMON_UNITS.find((u) => u.key === 'decmuldiv');
  const st = statusWith('syousu', skillsOfUnit(mul));
  const a = sm.appMasteryByUnit(st);
  ok(a[mul.name].ratio === 1 && a[dec.name].ratio < 1, '小数のかけ算とわり算だけ熟達しても「小数のしくみ」は満たさない');
}

// ---- 3. 1単元の判定（shrineUnitMastery） ----
const U = '分数'; // 28項目ほど・アプリあり
const pool = monsters.MONSTERS_BY_UNIT[U].length;
const need = Math.max(2, Math.ceil(pool * 0.5));
const fr = kit.SANMON_UNITS.find((u) => u.key === 'fraction');
const frSkills = skillsOfUnit(fr);
const frNeed = Math.ceil(frSkills.length * 0.5);
const appWith = (n) => sm.appMasteryByUnit(statusWith('bunsuu4', frSkills.slice(0, n)));

ok(sm.shrineUnitMastery(U, pool, need, {}).ok, 'SANMON 側だけで満たす（アプリ側 なし）');
ok(sm.shrineUnitMastery(U, pool, need, appWith(0)).ok, 'SANMON 側だけで満たす（アプリ側 0）');
ok(sm.shrineUnitMastery(U, pool, 0, appWith(frNeed)).ok, 'アプリ側だけで満たす（ちょうど半分）');
ok(sm.shrineUnitMastery(U, pool, 0, appWith(frSkills.length)).ok, 'アプリ側だけで満たす（ぜんぶ）');
ok(!sm.shrineUnitMastery(U, pool, 0, appWith(frNeed - 1)).ok, 'アプリ側が半分に1つ足りない → まだ');
ok(!sm.shrineUnitMastery(U, pool, need - 1, appWith(frNeed - 1)).ok, 'どちらも足りない → まだ');
ok(!sm.shrineUnitMastery(U, pool, 0, undefined).ok && !sm.shrineUnitMastery(U, pool, 0, null).ok, '名乗っていない（appMastery なし）で SANMON が足りない → まだ');
// 最低2：モンスターが少ない単元でも、SANMON 側は2項目より少なくは ならない（今までどおり）
ok(!sm.shrineUnitMastery('倍の見方', 1, 1, {}).ok && sm.shrineUnitMastery('倍の見方', 1, 2, {}).ok, 'SANMON 側の最低2は そのまま');

// 文：近いほうを出す
{
  const m1 = sm.shrineUnitMastery(U, pool, 0, appWith(frNeed - 1)).message; // アプリはあと1・SANMON はあと need
  ok(m1 === `${U}で アプリや スタミナ道場で あと1項目 熟達する(5問れんぞく正解)`, `アプリのほうが近い → アプリや スタミナ道場で（いま「${m1}」）`);
  const m2 = sm.shrineUnitMastery(U, pool, need - 1, appWith(0)).message;
  ok(m2 === `${U}で あと1項目 熟達する(5問れんぞく正解)`, `SANMON のほうが近い → これまでの文（いま「${m2}」）`);
  const m3 = sm.shrineUnitMastery(U, pool, 0, undefined).message;
  ok(m3 === `${U}で あと${need}項目 熟達する(5問れんぞく正解)`, `名乗っていない → これまでの文（いま「${m3}」）`);
  const tie = sm.shrineUnitMastery(U, pool, need - 3, appWith(frNeed - 3)).message;
  ok(tie && !tie.includes('アプリ'), `同じくらい → これまでの文（いま「${tie}」）`);
  ok(sm.shrineUnitMastery(U, pool, need, appWith(0)).message === null, '満たしたら 文は なし');
  // 教育漢字だけ（新しい文）
  const kanji = [...(m1 ?? '')].filter((c) => /[一-鿿]/.test(c) && !'分数道場項目熟達問正解'.includes(c));
  ok(kanji.length === 0, `新しい文に ほかの漢字（${kanji.join('')}）`);
}
// 単元アプリができた3町（alwaysOpen）：SANMON の中か アプリの熟達の どちらかで満たす（ほかのアプリの町と同じ）
{
  const names = { 'ookiikazu': '大きい数のしくみ', 'oresen': '折れ線グラフと表', 'kakudo': '角の大きさ' };
  for (const [appId, u] of Object.entries(names)) {
    const p = monsters.MONSTERS_BY_UNIT[u].length;
    const need2 = Math.max(2, Math.ceil(p * 0.5));
    const unit = kit.SANMON_UNITS.find((x) => x.name === u);
    const sk = skillsOfUnit(unit);
    const half = Math.ceil(sk.length * 0.5);
    const none = sm.appMasteryByUnit(statusWith(appId, []));
    ok(!sm.shrineUnitMastery(u, p, 0, none).ok, `${u}：どちらも足りなければ まだ`);
    ok(sm.shrineUnitMastery(u, p, need2, none).ok, `${u}：SANMON で満たせば OK（今までと同じ）`);
    ok(sm.shrineUnitMastery(u, p, 0, sm.appMasteryByUnit(statusWith(appId, sk.slice(0, half)))).ok, `${u}：アプリの熟達が半分で OK`);
    ok(!sm.shrineUnitMastery(u, p, 0, sm.appMasteryByUnit(statusWith(appId, sk.slice(0, half - 1)))).ok, `${u}：アプリの熟達が半分に足りなければ まだ`);
  }
}

// ---- 4. shrineState（伝説7体 × 条件）----
const baseSave = () => ({
  legends: [], wildLegendRecognized: {},
  badges: towns.TOWNS.map((t) => t.id),
  dexCaught: monsters.MONSTER_DEX.map((m) => m.id),
  champion: false,
});
const setMastery = (subs) => {
  mem.set('fb_skill_mastery_v1', JSON.stringify(Object.fromEntries(subs.map((s) => [s, { attempts: 5, corrects: 5, perfectStreak: 5, mastered: true }]))));
};
const unitSubs = (u, n) => monsters.MONSTERS_BY_UNIT[u].slice(0, n).map((m) => m.subtopic);
const bai = legends.find((l) => l.id === 'legend-bai');          // 倍の見方（アプリ bai）
const bunsu = legends.find((l) => l.id === 'legend-bunsu');      // 分数（アプリ bunsuu4）
const kazu = legends.find((l) => l.id === 'legend-kazu');        // 大きい数（アプリなし）＋がい数（gaisu）
const keisan = legends.find((l) => l.id === 'legend-keisan');    // 筆算÷1けた・÷2けた（どちらも hissan）＋計算のきまり
const zukei = legends.find((l) => l.id === 'legend-zukei');      // 角（アプリなし）・面積・直方体
const appFull = (appId, skills) => sm.appMasteryByUnit(statusWith(appId, skills));
// 複数のアプリの記録を ひとつの status に入れる（appFull を足しあわせると 0 で上書きされるため）
const multi = (pairs) => sm.appMasteryByUnit({ stamina: 0, earnedToday: 0, towns: {}, apps: Object.fromEntries(pairs.map(([id, sk]) => [id, { mastered: sk, tests: {}, trial: 0, solo_days: 0 }])) });
const allSkills = (key) => skillsOfUnit(kit.SANMON_UNITS.find((u) => u.key === key));

// 5-a. アプリ側だけで満たす（SANMON の中は 0）
mem.clear();
let s = store.shrineState(baseSave(), bunsu, appFull('bunsuu4', allSkills('fraction')));
ok(s.ready && s.missing.length === 0, `アプリ側だけで 祠が開く（分数）。missing=${s.missing}`);
s = store.shrineState(baseSave(), bai, appFull('bai', allSkills('ratio')));
ok(s.ready, `アプリ側だけで 祠が開く（倍の見方）。missing=${s.missing}`);
// 5-b. SANMON 側だけで満たす（名乗っていない＝appMastery なし）
setMastery(unitSubs('分数', Math.ceil(pool * 0.5)));
s = store.shrineState(baseSave(), bunsu, undefined);
ok(s.ready, `SANMON 側だけで 祠が開く（名乗っていない）。missing=${s.missing}`);
s = store.shrineState(baseSave(), bunsu, {});
ok(s.ready, `SANMON 側だけで 祠が開く（アプリ側は空）。missing=${s.missing}`);
// 5-c. どちらも足りない
mem.clear();
s = store.shrineState(baseSave(), bunsu, appFull('bunsuu4', allSkills('fraction').slice(0, frNeed - 1)));
ok(!s.ready && s.missing.length === 1 && s.missing[0].includes('アプリや スタミナ道場で あと1項目'), `どちらも足りない → アプリのほうが近い文。missing=${s.missing}`);
s = store.shrineState(baseSave(), bunsu, undefined);
ok(!s.ready && s.missing.length === 1 && s.missing[0] === `分数で あと${need}項目 熟達する(5問れんぞく正解)`, `名乗っていない → これまでの文。missing=${s.missing}`);
// 5-d. アプリの無い単元＋ある単元：大きい数は SANMON の中だけ。がい数はアプリでよい
mem.clear();
let ap = appFull('gaisu', allSkills('rounding'));
s = store.shrineState(baseSave(), kazu, ap);
ok(!s.ready && s.missing.length === 1 && s.missing[0].startsWith('大きい数のしくみで あと'), `大きい数（アプリなし）だけ足りない。missing=${s.missing}`);
setMastery(unitSubs('大きい数のしくみ', Math.max(2, Math.ceil(monsters.MONSTERS_BY_UNIT['大きい数のしくみ'].length * 0.5))));
s = store.shrineState(baseSave(), kazu, ap);
ok(s.ready, `大きい数は SANMON・がい数はアプリ → 開く。missing=${s.missing}`);
s = store.shrineState(baseSave(), kazu, undefined);
ok(!s.ready && s.missing.length === 1 && s.missing[0].startsWith('がい数で あと'), `名乗っていなければ がい数は SANMON の中だけ → まだ。missing=${s.missing}`);
// 5-e. 角（アプリなし）は アプリの熟達があっても 開かない
mem.clear();
ap = multi([['menseki4', allSkills('area')], ['rippoutai', allSkills('solid')]]);
s = store.shrineState(baseSave(), zukei, ap);
ok(!s.ready && s.missing.length === 1 && s.missing[0].startsWith('角の大きさで あと'), `図形：面積・直方体はアプリで満たしても、角は SANMON の中が要る。missing=${s.missing}`);
// 5-f. 同じ hissan の 2つの町（÷1けた・÷2けた）は どちらも hissan の記録で数える（kit の町の数え方のまま）
mem.clear();
ap = multi([['hissan', allSkills('div1')], ['karakuri', allSkills('calcrules')]]);
s = store.shrineState(baseSave(), keisan, ap);
ok(s.ready, `筆算・計算のきまり：アプリで満たせば 開く。missing=${s.missing}`);
// 5-g. 熟達以外の条件（バッジ・図鑑）は これまでどおり：アプリで満たしても バッジが無ければ開かない
mem.clear();
const noBadge = { ...baseSave(), badges: [] };
s = store.shrineState(noBadge, bunsu, appFull('bunsuu4', allSkills('fraction')));
ok(!s.ready && s.missing.some((m) => m.includes('バッジを 取る')) && !s.missing.some((m) => m.includes('熟達')), `バッジ・図鑑は これまでどおり。missing=${s.missing}`);
// 5-h. 幻・野生でみとめられた伝説は これまでどおり
s = store.shrineState({ ...baseSave(), wildLegendRecognized: { 'legend-bunsu': 3 } }, bunsu, undefined);
ok(s.ready, '野生で3回みとめられた伝説は これまでどおり 開く');
// 5-i. shrinesInTown も同じ値を渡す
mem.clear();
const inTown = store.shrinesInTown(baseSave(), bunsu.townId, appFull('bunsuu4', allSkills('fraction')));
ok(inTown.length >= 1 && inTown.find((x) => x.legend.id === 'legend-bunsu')?.ready, 'shrinesInTown も アプリ側の熟達を使う');
ok(!store.shrinesInTown(baseSave(), bunsu.townId).find((x) => x.legend.id === 'legend-bunsu')?.ready, 'shrinesInTown：appMastery なしなら SANMON の中だけ');

// ---- 4b. いちど開いた祠は 閉じない（shrineReady。2026-12-11）----
mem.clear();
{
  const withApp = appFull('bunsuu4', allSkills('fraction'));
  const full = () => ({ ...store.useAdventureStore.getState().save, ...baseSave() });   // 幻の判定が seen・owned も読むので 完全な形で
  const dropped = appFull('bunsuu4', []);           // まちがえて 熟達が 0 に戻った
  // いまの計算では 閉じる（これが「閉じていた」ふるまい）
  ok(!store.shrineState(baseSave(), bunsu, dropped).ready, 'shrineReady なし：熟達が 0 に戻ると 閉じる（これまでの計算）');
  // readyShrineIds は 開いている祠を 返す
  ok(store.readyShrineIds(full(), withApp).includes('legend-bunsu'), 'readyShrineIds：アプリの熟達で 開いた祠を 返す');
  ok(!store.readyShrineIds(full(), dropped).includes('legend-bunsu'), 'readyShrineIds：開いていない祠は 返さない');
  // 覚えると、熟達が 0 に戻っても ready のまま
  const st = store.useAdventureStore;
  st.getState().markShrinesReady(store.readyShrineIds(full(), withApp));
  const saved = st.getState().save;
  ok(saved.shrineReady?.includes('legend-bunsu'), 'markShrinesReady：save.shrineReady に入る');
  s = store.shrineState(saved, bunsu, dropped);
  ok(s.ready && s.missing.length === 0, `覚えた祠は 熟達が 0 に戻っても 開いたまま。missing=${s.missing}`);
  ok(store.shrinesInTown(saved, bunsu.townId, dropped).find((x) => x.legend.id === 'legend-bunsu')?.ready, 'shrinesInTown も 開いたまま');
  // 足すだけ・二重に入れない・保存（bm_adventure_v1）に出る
  const before = JSON.stringify(saved.shrineReady);
  st.getState().markShrinesReady(['legend-bunsu']);
  ok(JSON.stringify(st.getState().save.shrineReady) === before, 'markShrinesReady：同じ祠は 二重に入れない');
  ok(JSON.parse(mem.get('bm_adventure_v1')).shrineReady.includes('legend-bunsu'), 'bm_adventure_v1 に shrineReady が 保存される（セーブに入る）');
  // 覚えていない別の祠は 閉じたまま
  ok(!store.shrineState(saved, bai, dropped).ready, '覚えていない祠は 開かない');
  // 古いセーブ（shrineReady なし）でも 落ちない
  const { shrineReady: _x, ...old } = saved;
  ok(!store.shrineState(old, bunsu, dropped).ready, '古いセーブ（shrineReady なし）は これまでどおり');
  // 新しくはじめる（リセット）と 消える
  st.getState().resetGame();
  ok(!(st.getState().save.shrineReady ?? []).length, 'resetGame で shrineReady も 空に');
}
mem.clear();

// ---- 5. 祠の状態を出す所は ぜんぶ同じ値を渡している（ソースの点検）----
{
  const src = fs.readFileSync(path.join(root, 'components/adventure/AdventureMode.tsx'), 'utf8');
  const calls = [...src.matchAll(/shrinesInTown\(([^)]*)\)/g)].map((m) => m[1]);
  ok(calls.length >= 2, `AdventureMode の shrinesInTown の呼び出し（いま ${calls.length}）`);
  for (const c of calls) ok(/appMastery/.test(c), `shrinesInTown(${c}) に appMastery を渡していない`);
  ok(/readyShrineIds\(save, appMastery\)/.test(src) && /markShrinesReady/.test(src), 'AdventureMode が 開いた祠を markShrinesReady で 覚えている（いちど開いた祠は閉じない）');
  ok(/appMastery=\{portal\.appMastery\}/.test(fs.readFileSync(path.join(root, 'App.tsx'), 'utf8')), 'App.tsx が AdventureMode に portal.appMastery を渡していない');
  const all = [];
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', 'dist', 'apps', '.git', 'scripts'].includes(f.name)) continue;
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f.name)) all.push(p);
  } };
  walk(root);
  for (const f of all) {
    const t = fs.readFileSync(f, 'utf8');
    if (f.endsWith('store/adventureStore.ts')) continue;
    if (/\bshrineState\(/.test(t)) ok(false, `${path.relative(root, f)} が shrineState を直接呼んでいる（shrinesInTown に appMastery を渡して使う）`);
  }
}

if (fails) { console.log(`\n${fails} 件 失敗`); process.exit(1); }
console.log('祠の熟達の条件: すべて OK');
