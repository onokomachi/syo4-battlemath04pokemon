#!/usr/bin/env node
/**
 * セーブ（sanmon_save）の大きさの見積もり（2026-12-11）。通信なし・端末なし。合成のセーブで キーごとの大きさを測る。
 *   node scripts/measure-save-size.mjs [--heavy|--typical]
 *
 * 出すもの：
 *   ・キーごとの「文字数（いまの送りかた）」「gzip」「gzip＋base64（新しい送りかた）」
 *   ・合計：いまの形（keys に全部）／新しい形（bm_adventure_v1 だけ そのまま＋のこりを gzip）
 *   ・デモのセーブとちがい、キーの形（種類・数）は 本物のコード（store・services）と同じ作りにしてある。数は --heavy が 本番の最大（約470KB）に近づくよう合わせた。
 * 数は 目安。実際の端末の数は DevTools で `JSON.stringify(localStorage)` などで確かめる。
 */
import zlib from 'node:zlib';

const heavy = !process.argv.includes('--typical');
let seed = 20261211;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const hex = (n) => Array.from({ length: n }, () => Math.floor(rnd() * 36).toString(36)).join('');
const POWERS = ['gutsy', 'sturdy', 'patient', 'keeneye', 'tenacity', 'shield', 'healwind', 'timeguard', 'combo', 'scholar', 'fortune'];
const APPS = ['hissan', 'suihei', 'syousu', 'gaisu', 'karakuri', 'menseki4', 'bunsuu4', 'kawari', 'rippoutai', 'bai'];

const N_OWNED = heavy ? 150 : 40;
const monster = (i) => {
  const m = { uid: `o${(1.7e12 + i * 977).toString(36)}${i.toString(36)}`, defId: `m${String(Math.floor(rnd() * 202)).padStart(3, '0')}-${pick(['ari', 'kabu', 'tako', 'neko'])}`, level: 5 + Math.floor(rnd() * 55), exp: Math.floor(rnd() * 4000), caughtAt: 1.73e12 + Math.floor(rnd() * 1e9), hp: Math.floor(rnd() * 200), powerVer: 2 };
  const n = rnd() < 0.55 ? 0 : rnd() < 0.9 ? 1 : 2;
  if (n) m.powers = Array.from({ length: n }, () => ({ id: pick(POWERS), lv: 1 + Math.floor(rnd() * 5) }));
  if (rnd() < 0.01) m.shiny = true;
  return m;
};
const adventure = () => ({
  started: true, playerName: 'ゆうた', appearance: 'boy', townId: 'town-div1', party: ['a', 'b', 'c'].map(() => `o${hex(8)}`),
  owned: Array.from({ length: N_OWNED }, (_, i) => monster(i)),
  dexCaught: Array.from({ length: Math.min(202, N_OWNED) }, (_, i) => `m${String(i).padStart(3, '0')}-ari`),
  kidnapped: [], seen: Array.from({ length: 202 }, (_, i) => `m${String(i).padStart(3, '0')}-ari`),
  badges: Array.from({ length: 15 }, (_, i) => `town-${i}`), defeatedNpcs: Array.from({ length: 80 }, (_, i) => `npc-${i}`),
  seenEvents: Array.from({ length: 60 }, (_, i) => `ev-${i}`), items: { ball: 12, potion: 4, hintbook: 3 }, hp: 200, maxHp: 240,
  leagueProgress: 5, champion: true, evolved: Array.from({ length: 40 }, () => `o${hex(8)}`), legends: ['legend-bai', 'legend-bunsu'],
  teamChapters: ['c1', 'c2', 'c3'], teamCleared: true, wildLegendRecognized: { 'legend-bai': 2 },
  growthLog: { date: '2026-12-10', used: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`m${i}`, 12])) },
  gacha: { coins: 40, sinceSticker: 3, stickers: Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`st-${i}`, 1 + (i % 3)])), pulls: 90, mpPulls: { date: '2026-12-10', count: 2 } },
  rewardLog: { date: '2026-12-10', got: { hintbook: 1 }, reviewCorrects: 12, mixCorrects: 4, firstCorrectDone: true },
  masteryCoined: Array.from({ length: 120 }, (_, i) => `sub-${i}`), updatedAt: 1.76e12,
});
const mastery = () => Object.fromEntries(Array.from({ length: 151 }, (_, i) => [`サブトピック${i}`, { attempts: 20 + Math.floor(rnd() * 80), corrects: 10 + Math.floor(rnd() * 60), perfectStreak: Math.floor(rnd() * 6), mastered: rnd() < 0.4 }]));
const testRecords = () => Array.from({ length: heavy ? 12 : 4 }, (_, i) => ({
  id: hex(32), ts: 1.76e12 + i, mode: 'ぜんぶ', setName: '3. わり算の筆算', omoteScore: 80, omoteMax: 100, uraScore: 30, uraMax: 50, total: 110, totalMax: 150,
  steps: Array.from({ length: 36 }, (_, k) => ({ daimon: 1 + (k % 8), title: `大問${1 + (k % 8)} 計算 ${k}`, q: `{${100 + k}} ÷ {${3 + (k % 7)}} を 筆算で もとめなさい。`, a: String(30 + k), user: String(30 + k + (k % 3)), points: 4, earned: k % 3 ? 4 : 0, correct: !!(k % 3) })),
}));
const dojoState = () => ({ state: {
  logs: Array.from({ length: 200 }, () => ({ id: hex(36), ts: 1.76e12 + Math.floor(rnd() * 1e8), moduleId: 'divide', skillId: `skill-${Math.floor(rnd() * 40)}`, label: `${12 + Math.floor(rnd() * 80)} ÷ ${2 + Math.floor(rnd() * 8)}`, correct: rnd() < 0.8, mistakes: 0, abandoned: false })),
  mastery: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`skill-${i}`, { attempts: 30, corrects: 25, perfectStreak: 5 }])),
  review: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`skill-${i}`, { box: 3, due: '2026-12-20', last: '2026-12-10', interval: 7 }])),
}, version: 0 });
const srs = () => Array.from({ length: 50 }, () => ({ category: '分数', questionPreview: '3/4 + 2/5 を 計算しなさい。答えは約分しなさい。', answer: '23/20', nextReviewDate: '2026-12-20', consecutiveCorrect: 2, intervalDays: 4, createdAt: '2026-12-01', problemType: 'input' }));
const catStats = () => Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`カテゴリ${i}`, { correct: 100, total: 130, lastAttempt: '2026-12-10' }]));
const learningRecords = () => Array.from({ length: heavy ? 300 : 60 }, (_, i) => ({ id: `2026-12-${String(1 + (i % 10)).padStart(2, '0')}T01:02:03.${String(i).padStart(3, '0')}Z`, date: '2026-12-01T01:02:03.000Z', category: 'わり算の筆算', subTopic: '2けた÷1けた', stats: { correct: 8, incorrect: 2, totalScore: 800, problemCount: 10 } }));

const keys = {};
const adv = adventure();
keys.bm_adventure_v1 = JSON.stringify(adv);
// セーブスロット：いまの進行の 手動コピー（5つまで。ここでは 3つ使っている子）
keys.bm_adventure_slots_v1 = JSON.stringify([adv, { ...adv, updatedAt: 1 }, { ...adv, updatedAt: 2 }, null, null].map((s, i) => (s && i > 0 ? { ...s, owned: s.owned.slice(0, Math.floor(s.owned.length * (0.9 - i * 0.2))) } : s)));
keys.fb_skill_mastery_v1 = JSON.stringify(mastery());
keys.fb_test_records_v1 = JSON.stringify(testRecords());
keys.fb_test_bests_v1 = JSON.stringify({ bestOmote: 90, bestUra: 40, bestTotal: 128, perfectCounts: { omote: 1, ura: 0, total: 0 } });
keys.fb_daily_pending_v1 = JSON.stringify({ date: '2026-12-10', answered: 40, correct: 30, bySubtopic: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`sub${i}`, { a: 2, c: 1 }])) });
keys.bm_srs_items = JSON.stringify(srs());
keys.bm_category_stats = JSON.stringify(catStats());
keys.battleMathLearningRecords = JSON.stringify(learningRecords());
keys.bm_dojo_learned_skills = JSON.stringify(Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`${pick(APPS)}/lv${i}`, [`skill-${i}`]])));
for (const a of heavy ? APPS.slice(0, 5) : APPS.slice(0, 3)) keys[`bm_dojo_${a}`] = JSON.stringify(dojoState());
// 日ごと・週ごとの クエスト（キーが 毎日 ふえる。消されない）
for (let d = 0; d < (heavy ? 40 : 5); d++) {
  const ds = `2026-${d < 30 ? '11' : '12'}-${String(1 + (d % 30)).padStart(2, '0')}`;
  keys[`bm_dq_${ds}`] = JSON.stringify({ practice: 8, battle: 3, review: 5 });
  keys[`bm_dq_${ds}_done`] = JSON.stringify(['practice', 'battle']);
}
keys.battleMathPoints = '12345'; keys.battleMathPlayerLevel = '12'; keys.battleMathPlayerExp = '340'; keys.bm_owned_shop_items = JSON.stringify(['a', 'b']);
keys.bm_earned_titles = JSON.stringify(Array.from({ length: 30 }, (_, i) => `title-${i}`)); keys.fb_equipped_background_v1 = '"default"';

const gz = (s) => zlib.gzipSync(Buffer.from(s, 'utf8'));
const rows = Object.entries(keys).map(([k, v]) => ({ k, raw: Buffer.byteLength(v), gz: gz(v).length }));
rows.sort((a, b) => b.raw - a.raw);
const sum = (f) => rows.reduce((n, r) => n + f(r), 0);
const fmt = (n) => (n / 1000).toFixed(1).padStart(8) + ' KB';
console.log(`# ${heavy ? '重い子（モンスター ' + N_OWNED + '体・スロット3・テスト12件・練習記録300・道場5アプリ。本番の最大 約470KB に合わせた）' : 'ふつうの子'}`);
console.log('キー'.padEnd(34), '  いまの文字数  ', ' gzip単体     ', ' gzip+base64');
// 注意：キーごとの gzip は「単体で圧縮」した数（合計は まとめて圧縮したほうが小さい）
for (const r of rows.slice(0, 14)) console.log(r.k.padEnd(34), fmt(r.raw), fmt(r.gz), fmt(Math.ceil(r.gz * 4 / 3)));
console.log(`（ほか ${rows.length - 14} キー 合計 ${((sum((r) => r.raw) - rows.slice(0, 14).reduce((n, r) => n + r.raw, 0)) / 1000).toFixed(1)} KB）`);
// いまの送りかた：{ savedAt, keys: { 全部 } } の JSON
const now = JSON.stringify({ savedAt: Date.now(), keys });
const PLAIN = ['bm_adventure_v1'];
const plain = Object.fromEntries(PLAIN.map((k) => [k, keys[k]]));
const rest = Object.fromEntries(Object.entries(keys).filter(([k]) => !PLAIN.includes(k)));
const gzRest = gz(JSON.stringify(rest));
const v2 = JSON.stringify({ savedAt: Date.now(), v: 2, keys: plain, gz: gzRest.toString('base64') });
const v2all = JSON.stringify({ savedAt: Date.now(), v: 2, keys: {}, gz: gz(JSON.stringify(keys)).toString('base64') });
console.log('');
console.log(`いま（keys に全部・そのまま）          ${fmt(Buffer.byteLength(now))}   ← サーバの CHECK（pg_column_size < 1,000,000）に かかる大きさ`);
console.log(`新（bm_adventure_v1 だけ そのまま・のこりを gzip） ${fmt(Buffer.byteLength(v2))}   ← サーバがモンスターのレベルを読むので この1つは 圧縮できない`);
console.log(`（参考）ぜんぶ gzip                    ${fmt(Buffer.byteLength(v2all))}   ← サーバが sanmon_save を読む関数を直せたら`);
// 除いてよいもの（作りなおせる／サーバにもあるもの）
const drop = (names) => Object.fromEntries(Object.entries(rest).filter(([k]) => !names.some((n) => (n instanceof RegExp ? n.test(k) : n === k))));
const lean = drop([/^bm_dojo_[a-z0-9]+$/]);
const leanV2 = JSON.stringify({ savedAt: Date.now(), v: 2, keys: plain, gz: gz(JSON.stringify(lean)).toString('base64') });
// 実装した形（道場の記録は最新50件だけ。services/portal.ts の slimDojo）
const slimRest = Object.fromEntries(Object.entries(rest).map(([k, v]) => {
  if (!/^bm_dojo_[a-z0-9]+$/.test(k)) return [k, v];
  const o = JSON.parse(v); o.state.logs = o.state.logs.slice(0, 50); return [k, JSON.stringify(o)];
}));
const implV2 = JSON.stringify({ savedAt: Date.now(), v: 2, keys: plain, gz: gz(JSON.stringify(slimRest)).toString('base64') });
console.log(`実装（v2 ＋ 道場の記録は 最新50件）                  ${fmt(Buffer.byteLength(implV2))}   ← これが 1回に 送る大きさ`);
console.log(`新 − 道場の1問ごとの記録（bm_dojo_*。サーバの learning_event・skill_state にある） ${fmt(Buffer.byteLength(leanV2))}`);
console.log('');
const top = rows.filter((r) => r.raw > 1000).map((r) => `${r.k} ${(100 * r.raw / sum((x) => x.raw)).toFixed(0)}%`).slice(0, 6).join(' / ');
console.log(`いまの文字数の内訳（大きい順）：${top}`);
