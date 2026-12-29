/**
 * services/dojo.ts — スタミナ道場（2026-11-20〜。先生と決めたこと）
 *
 * ぼうけんの町の「スタミナ道場」で、その町の単元アプリと **同じ問題・同じ解答画面** を解いて スタミナをためる。
 * 単元アプリへ行かなくても スタミナがたまるようにするため。
 *
 * - 問題と解答画面は apps/<app>/ の写し（バトルと同じもの）。
 * - 記録は **単元アプリで解いたのと同じ記録** として送る（app_id＝その単元アプリ、skill_id＝解答画面が付ける名前）。
 *   熟達（5問れんぞくノーミス）・ふくしゅうの時期（間隔反復）も、単元アプリと同じ数え方で 端末に持ち、
 *   kit の createSyncedStorage で送る（単元アプリと同じ部品）。サーバから見ると「その子の もう1台の端末」。
 *   PRISM・SOL・町の解放・スタミナの数え方は、単元アプリで解いたときと まったく同じになる。
 * - スタミナの数え方は変えない（1日1項目5まで・熟達後は半分・町のスタミナは50まで）。サーバ（_sanmon_pools_fold）が数える。
 *   道場の画面は「きょう その項目で あと いくつ たまるか」をサーバ（sanmon_dojo_today）から読んで見せる。
 * - デモは使えない。名乗っていない（おためし・体験）ときは「端末だけモード」で使える（2026-11-26）：
 *   熟達・きょうの数・ふくしゅうの予定は 端末の台帳（services/trialLedger.ts）と端末の記録に持ち、
 *   **kit の createSyncedStorage・my_skill_state・sanmon_dojo_today など サーバとの やりとりは 一切 しない**。
 *   スタミナは 本番と同じ たまり方（1日1項目5まで・熟達後は半分・50まで）で その町の台帳に入る。本番テストは スタミナに ならない。
 */
import { createSyncedStorage, getStudent, isTrial, fetchMyProgress, type MySkillRow } from 'learning-app-kit/sync';
import { SANMON_UNITS } from 'learning-app-kit/sanmon';
import { CATALOGS } from 'learning-app-kit/catalog';
import { scheduleAfterResult, type ReviewState } from 'learning-app-kit/review';
import type { AppRoundDef, AppTestDef } from '../apps/types';
import { PORTAL, isPortalConfigured } from './portal';
import { loadAppRounds, loadAppTests, prefetchAppRounds } from './appRounds';
import { isDemo } from './saveProfile';
import { MASTERY_STREAK, bumpMastery, saneStreak, shownStreak } from './dojoMastery';
import { trialLedgerActive, recordTrialDojo, trialDojoToday } from './trialLedger';

/** 熟達＝5問れんぞくノーミス（単元アプリの progressStore と同じ。数え方は services/dojoMastery.ts） */
export { MASTERY_STREAK };
/** 1日に1項目で たまるスタミナの上限（サーバの _sanmon_pools_fold と同じ） */
export const DAILY_SKILL_CAP = 5;
/** 町のスタミナの上限（kit の SANMON_RULES.townCap と同じ） */
export const TOWN_CAP = 50;

/* ---------------- 道場が使えるか ---------------- */

export function dojoAvailable(): boolean {
  // 名乗っていない（おためし・体験。デモでない）：端末だけモードで使える
  if (trialLedgerActive()) return true;
  return isPortalConfigured && !!getStudent() && !isTrial() && !isDemo();
}

/* ---------------- 町の項目 ---------------- */

export interface DojoItem {
  /** 道場の中での名前（app/レベル） */
  key: string;
  app: string;
  /** registry の アプリの置き場（syousu の一部は 'decimal'） */
  regApp: string;
  round: string;
  level: string;
  /** この項目を解くと付く記録の名前（はじめは見こみ。解いたあとは 実際に付いた名前も足す） */
  skills: string[];
  label: string;
  moduleId: string;
  moduleTitle: string;
}

/**
 * レベルの名前と 記録の名前がちがう項目（アプリの解答画面が 別の名前で記録する）。
 * エラーハンターは「正しいかを見る」と「直す」で 名前が分かれる（単元アプリでも同じ）。
 */
const OVERRIDES: Record<string, Record<string, { skills: string[]; label: string; moduleId: string; moduleTitle: string }>> = {
  gaisu: { 'eh-gaisu': { skills: ['eh-judge', 'eh-fix'], label: 'まちがいを さがせ', moduleId: 'error-hunter', moduleTitle: 'エラーハンター' } },
  hissan: { 'eh-div': { skills: ['eh-judge', 'eh-fix'], label: 'まちがいを さがせ', moduleId: 'error-hunter', moduleTitle: 'エラーハンター' } },
  bai: { 'eh-bai': { skills: ['eh-judge', 'eh-fix'], label: 'まちがいを さがせ', moduleId: 'error-hunter', moduleTitle: 'エラーハンター' } },
  ookiikazu: { 'eh-ookiikazu': { skills: ['eh-judge', 'eh-fix'], label: 'まちがいを さがせ', moduleId: 'error-hunter', moduleTitle: 'エラーハンター' } },
  oresen: { 'eh-oresen': { skills: ['eh-judge', 'eh-fix'], label: 'まちがいを さがせ', moduleId: 'error-hunter', moduleTitle: 'エラーハンター' } },
  kakudo: { 'eh-kakudo': { skills: ['eh-judge', 'eh-fix'], label: 'まちがいを さがせ', moduleId: 'error-hunter', moduleTitle: 'エラーハンター' } },
  syousu: {
    decompose: { skills: ['decompose-3'], label: '小数を 分解する', moduleId: 'place-value', moduleTitle: '小数のしくみ' },
    error: { skills: ['judge-correct', 'fix-number', 'fix-sign'], label: 'まちがいを さがせ', moduleId: 'place-value', moduleTitle: 'エラーハンター' },
    ...Object.fromEntries(['add-basic', 'add-diff', 'sub-basic', 'sub-diff', 'sub-whole'].map((l) => [l, {
      skills: [`addsub-${l}`, `addsub-build-${l}`, `addsub-master-${l}`], label: '', moduleId: 'decimal-addsub', moduleTitle: '',
    }])),
  },
};

/** 記録の名前 → その町（サーバの _sanmon_pool と同じ分け方。わり算の筆算は ÷1けた／÷2けた で分かれ、ほかは両方の町） */
function townsOfSkill(app: string, skill: string, moduleId: string): string[] {
  if (app === 'hissan') {
    if (/^hissan-\d-1$/.test(skill)) return ['div1'];
    if (/^hissan-\d-[23]$/.test(skill)) return ['div2'];
    return ['div1', 'div2'];
  }
  if (app === 'syousu') {
    return SANMON_UNITS.filter((u) => u.appId === 'syousu' && (u.modules ?? []).includes(moduleId)).map((u) => u.key);
  }
  return SANMON_UNITS.filter((u) => u.appId === app).map((u) => u.key);
}

/** 解答画面の置き場のキー（小数の たし算・ひき算は 'decimal'）。その町の単元アプリが使うもの */
const regAppsOf = (app: string): string[] => (app === 'syousu' ? ['syousu', 'decimal'] : [app]);
const appOfTown = (townKey: string) => SANMON_UNITS.find((u) => u.key === townKey)?.appId;

/** その町の解答画面（アプリの分だけ読みこむ。前は 10アプリぶんを一度に読みこんでいた） */
export async function loadTownRounds(townKey: string): Promise<Record<string, Record<string, AppRoundDef>>> {
  const app = appOfTown(townKey);
  const out: Record<string, Record<string, AppRoundDef>> = {};
  if (!app) return out;
  await Promise.all(regAppsOf(app).map(async (k) => { const r = await loadAppRounds(k); if (r) out[k] = r; }));
  return out;
}

/** その町の本番テスト（アプリの本番テストの写し。町ごとに分かれるものは towns で選ぶ） */
export async function loadTownTests(townKey: string): Promise<AppTestDef[]> {
  const app = appOfTown(townKey);
  if (!app) return [];
  const all = await loadAppTests(app);
  return all.filter((t) => !t.towns || t.towns.includes(townKey));
}

/** 本番テストの記録に付ける項目の名前（道場の「項目」とは別。練習の「きょう あと いくつ」に混ぜない） */
export const TEST_ITEM_SUFFIX = '/__test';

/** 町に入ったとき、道場を開く前に 解答画面を読みこんでおく（開いたときに待たない） */
export function prefetchDojo(townKey: string): void {
  const app = appOfTown(townKey);
  if (app && dojoAvailable()) prefetchAppRounds(regAppsOf(app));
}

const LEARNED_KEY = 'bm_dojo_learned_skills';
/** 解いたときに 実際に付いた記録の名前（項目の key → 名前）。見こみに無い名前でも「きょう あといくつ」を正しく出すため */
function learned(): Record<string, string[]> {
  try { return JSON.parse(localStorage.getItem(LEARNED_KEY) ?? '{}') as Record<string, string[]>; } catch { return {}; }
}
function learn(itemKey: string, skill: string) {
  const all = learned();
  const cur = all[itemKey] ?? [];
  if (cur.includes(skill)) return;
  all[itemKey] = [...cur, skill];
  try { localStorage.setItem(LEARNED_KEY, JSON.stringify(all)); } catch { /* noop */ }
}

/** その町の道場で解ける項目（単元アプリの解答画面の写しがあるもの）。カタログの並び順 */
export async function dojoItems(townKey: string): Promise<DojoItem[]> {
  const unit = SANMON_UNITS.find((u) => u.key === townKey);
  if (!unit?.appId) return [];
  const app = unit.appId;
  const reg = await loadTownRounds(townKey);
  const cat = CATALOGS[app];
  const skillInfo = new Map<string, { label: string; moduleId: string; moduleTitle: string; order: number }>();
  let order = 0;
  for (const m of cat?.modules ?? []) for (const s of m.skills) skillInfo.set(s.skill_id, { label: s.label, moduleId: m.module_id, moduleTitle: m.title, order: order++ });
  const regApps = regAppsOf(app);
  const learnedAll = learned();
  const items: Array<DojoItem & { order: number }> = [];
  const seen = new Set<string>();
  for (const regApp of regApps) {
    for (const [round, def] of Object.entries(reg[regApp] ?? {})) {
      for (const level of def.levels) {
        const key = `${app}/${level}`;
        if (seen.has(key)) continue;
        const ov = OVERRIDES[app]?.[level];
        const skills = ov ? ov.skills : [level];
        const info = skillInfo.get(skills[0]) ?? skillInfo.get(level);
        const moduleId = ov?.moduleId || info?.moduleId || '';
        if (!townsOfSkill(app, skills[0], moduleId).includes(townKey)) continue;
        // 本番テスト・ボス・実力の階段の記録は 練習の項目にしない
        if (/^(mock|boss|trial)/.test(skills[0])) continue;
        seen.add(key);
        items.push({
          key, app, regApp, round, level,
          skills: [...new Set([...skills, ...(learnedAll[key] ?? [])])],
          label: ov?.label || info?.label || level,
          moduleId,
          moduleTitle: ov?.moduleTitle || info?.moduleTitle || '',
          order: ov && !info ? 9999 : info?.order ?? 9998,
        });
      }
    }
  }
  return items.sort((a, b) => a.order - b.order).map(({ order: _o, ...it }) => it);
}

/* ---------------- サーバ：きょうの分・ふくしゅう ---------------- */

export interface DojoToday {
  /** "app|skill" → きょう スタミナに なった分（0〜5） */
  earned: Record<string, number>;
  /** 熟達した項目（"app|skill"。ここからは半分） */
  mastered: Set<string>;
}

export async function fetchDojoToday(): Promise<DojoToday | null> {
  if (trialLedgerActive()) return trialDojoToday();   // 端末の台帳から（サーバは呼ばない）
  const s = getStudent();
  if (!s || !PORTAL.supabaseUrl || !PORTAL.supabaseKey) return null;
  try {
    const res = await fetch(`${PORTAL.supabaseUrl}/rest/v1/rpc/sanmon_dojo_today`, {
      method: 'POST',
      headers: { apikey: PORTAL.supabaseKey, Authorization: `Bearer ${PORTAL.supabaseKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_student_id: s.studentId }),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { earned?: Record<string, number>; mastered?: string[] };
    return { earned: j.earned ?? {}, mastered: new Set(j.mastered ?? []) };
  } catch {
    return null;
  }
}

/** じぶんの記録（端末をまとめたもの）。ふくしゅうの時期と、道場で つづきから数えるために読む */
export async function fetchMyRows(): Promise<MySkillRow[] | null> {
  if (trialLedgerActive()) return [];   // サーバの記録は読まない（端末の記録だけ）
  const s = getStudent();
  if (!s) return null;
  const r = await fetchMyProgress(PORTAL, s.studentId);
  return r.ok ? r.rows : null;
}

/** その項目で きょう あと いくつ たまるか（項目に名前が いくつかあるときは、いちばん たまる名前で） */
export function remainingToday(item: DojoItem, today: DojoToday | null, local: Record<string, number>): number {
  let best = 0;
  for (const sk of item.skills) {
    const k = `${item.app}|${sk}`;
    const got = (today?.earned[k] ?? 0) + (local[k] ?? 0);
    best = Math.max(best, DAILY_SKILL_CAP - got);
  }
  return Math.max(0, best);
}

export function isMasteredItem(item: DojoItem, today: DojoToday | null): boolean {
  return item.skills.some((sk) => today?.mastered.has(`${item.app}|${sk}`));
}

/* ---------------- 端末の記録（単元アプリの progressStore と同じ数え方） ---------------- */

interface Mastery { attempts: number; corrects: number; perfectStreak?: number }
interface Log {
  id: string; ts: number; moduleId: string; skillId: string; label: string; correct: boolean;
  mistakes?: number; abandoned?: boolean; missType?: string; missAnswer?: string; detail?: unknown;
}
interface DojoState { logs: Log[]; mastery: Record<string, Mastery>; review: Record<string, ReviewState> }

const stateKey = (app: string) => `bm_dojo_${app}`;
const storages = new Map<string, ReturnType<typeof createSyncedStorage>>();
function storageOf(app: string) {
  let s = storages.get(app);
  if (!s) {
    s = createSyncedStorage({
      appId: app, supabaseUrl: PORTAL.supabaseUrl, supabaseKey: PORTAL.supabaseKey,
      onSync: () => { syncedAt = Date.now(); syncListeners.forEach((f) => f()); },
    });
    storages.set(app, s);
  }
  return s;
}

/* 道場の記録が サーバに 届いたかを 待つ（とじた あと・地図を開いた あとの 町の読みなおしは、送り終わってから。services/statusRefresh.ts） */
/** kit の createSyncedStorage は 最後に書いてから 3秒後に 送る */
const DOJO_SEND_DEBOUNCE_MS = 3000;
/** 送り終わりの 知らせが 来ないときも（到達状況が 変わらない など）、ここまでで あきらめて 読む */
const DOJO_SEND_WAIT_MS = 8000;
let wroteAt = 0;
let settledWrite = 0;
let syncedAt = 0;
const syncListeners = new Set<() => void>();

/** 学級の子が 道場で解いた記録で まだ 確かめていないものが あれば、送り終わる（長くても8秒）まで 待って true。無ければ すぐ false */
export function dojoSendSettled(): Promise<boolean> {
  const mine = wroteAt;
  if (mine <= settledWrite) return Promise.resolve(false);
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(limit);
      syncListeners.delete(check);
      settledWrite = Math.max(settledWrite, mine);
      // 1問ごとの記録（learning_event）も 同じときに 送っている。少しだけ あとに読む
      setTimeout(() => resolve(true), 1000);
    };
    const check = () => { if (syncedAt >= mine + DOJO_SEND_DEBOUNCE_MS - 100) finish(); };
    const limit = setTimeout(finish, Math.max(0, mine + DOJO_SEND_WAIT_MS - Date.now()));
    syncListeners.add(check);
    check();
  });
}

/** 端末だけモード（おためし・体験）の道場の記録。kit の createSyncedStorage を通さず localStorage に直接（bm_ ではじまる＝'trial' のセーブに入る） */
const trialStateKey = (app: string) => `bm_trial_dojo_${app}`;
const TRIAL_LOGS_CAP = 100;

function readState(app: string): DojoState {
  const raw = trialLedgerActive() ? readLocal(trialStateKey(app)) : storageOf(app).getItem(stateKey(app));
  try {
    const st = (JSON.parse(typeof raw === 'string' ? raw : '') as { state?: DojoState }).state;
    if (st) {
      // すでに端末にある つじつまの合わない れんぞく（attempts 1・5 など。種にしていた前の版の保存）は、数だけ小さくそろえる（解いた記録は消さない）
      const mastery: Record<string, Mastery> = {};
      for (const [k, m] of Object.entries(st.mastery ?? {})) mastery[k] = { ...m, perfectStreak: saneStreak(m) };
      return { logs: st.logs ?? [], mastery, review: st.review ?? {} };
    }
  } catch { /* 初めて */ }
  return { logs: [], mastery: {}, review: {} };
}

function readLocal(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writeState(app: string, st: DojoState) {
  if (trialLedgerActive()) {
    try { localStorage.setItem(trialStateKey(app), JSON.stringify({ state: { ...st, logs: st.logs.slice(0, TRIAL_LOGS_CAP) }, version: 0 })); } catch { /* noop */ }
    return;
  }
  // zustand の persist と同じ形（kit の parseSyncable が state を読む）
  wroteAt = Date.now();
  void storageOf(app).setItem(stateKey(app), JSON.stringify({ state: st, version: 0 }));
}

/** サーバの記録（ほかの端末＝単元アプリでの つづけて正解・ふくしゅうの予定）。道場で はじめて解く項目は ここから つづける */
const seeds = new Map<string, MySkillRow>();
export function setSeeds(rows: readonly MySkillRow[]) {
  for (const r of rows) seeds.set(`${r.app_id}|${r.skill_id}`, r);
}

/**
 * 解答画面が作った記録を受け取る（apps/_shims/progressStore の setDojoSink から）。
 * 単元アプリの progressStore.recordResult と同じ数え方：
 *  - とちゅうでやめた記録は のこすだけ（熟達・ふくしゅうは動かさない）
 *  - ノーミスで +1（5まで）、まちがいがあれば 0
 *  - ふくしゅうの予定は 本番テスト・ボス戦では動かさない
 */
export function recordDojo(app: string, itemKey: string, rec: Omit<Log, 'id' | 'ts'>, townKey?: string): number {
  if (!dojoAvailable()) return 0;
  if (!itemKey.endsWith(TEST_ITEM_SUFFIX)) learn(itemKey, rec.skillId);
  const st = readState(app);
  const entry: Log = { ...rec, id: crypto.randomUUID(), ts: Date.now() };
  st.logs = [entry, ...st.logs].slice(0, 200);
  if (!rec.abandoned) {
    const seed = seeds.get(`${app}|${rec.skillId}`);
    // れんぞくノーミスは、この端末で解いた分だけで数える（ほかの端末の数を種にしない。
    // 種にすると attempts 1・perfect_streak 5 の行が サーバに入り、1問で熟達になっていた。2026-12-10）。
    // 熟達は サーバが「どれかの端末の行が 5」で決める。ふくしゅうの予定（box）は つづけてよい（試行の数ではないので）
    st.mastery[rec.skillId] = bumpMastery(st.mastery[rec.skillId], rec.correct);
    if (rec.moduleId !== 'mock-test' && rec.moduleId !== 'boss-battle') {
      const prevReview = st.review[rec.skillId]
        ?? (seed && seed.box != null && seed.next_due_ts != null
          ? { box: seed.box, lastTs: seed.last_ts ?? 0, nextDueTs: seed.next_due_ts }
          : undefined);
      st.review[rec.skillId] = scheduleAfterResult(prevReview, rec.correct);
    }
  }
  writeState(app, st);
  // 端末だけモード：ノーミスの正解を その町の台帳に数える（本番テストは スタミナに ならない）。増えた数を返す
  if (trialLedgerActive() && townKey && !itemKey.endsWith(TEST_ITEM_SUFFIX) && rec.correct && !rec.abandoned) {
    return recordTrialDojo(app, rec.skillId, townKey, (st.mastery[rec.skillId]?.perfectStreak ?? 0) >= MASTERY_STREAK);
  }
  return 0;
}

/** つづけてノーミスの数（0〜1。アプリの足場の出し分けに使う） */
export function dojoMasteryStreak(app: string, skillId: string): number {
  const m = readState(app).mastery[skillId];
  const row = seeds.get(`${app}|${skillId}`);
  // サーバの行（端末をまとめた値）も、正解数とあわせて つじつまを見る（正解が5問に足りない 5 は数えない）
  const seed = row ? { attempts: row.attempts, corrects: row.corrects, perfectStreak: row.perfect_streak } : undefined;
  return shownStreak(m, seed);
}

export function dojoTodaySkillCount(app: string, skillId: string): number {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  return readState(app).logs.filter((l) => l.ts >= start.getTime() && l.correct && l.skillId === skillId).length;
}

/**
 * ふくしゅうの時期が来ている項目（サーバの記録＝単元アプリでも道場でも、いちばん最近の予定）。
 * 道場で解いた分は 端末の予定を優先する（サーバに届くまで 数秒かかるため）。
 */
export function dueItems(items: readonly DojoItem[], rows: readonly MySkillRow[], now = Date.now()): DojoItem[] {
  const out: Array<{ it: DojoItem; due: number }> = [];
  for (const it of items) {
    let due = Infinity;
    const local = readState(it.app);
    for (const sk of it.skills) {
      const loc = local.review[sk];
      const row = rows.find((r) => r.app_id === it.app && r.skill_id === sk);
      const latest = loc && (!row?.last_ts || loc.lastTs >= row.last_ts) ? loc.nextDueTs : row?.next_due_ts ?? null;
      if (latest != null && latest <= now) due = Math.min(due, latest);
    }
    if (due !== Infinity) out.push({ it, due });
  }
  return out.sort((a, b) => a.due - b.due).map((x) => x.it);
}
