/**
 * services/portal.ts — 学級ポータル（Supabase gakkyu-portal）とのつなぎ
 *
 * SANMON は学級ポータルの一部として動く（2026-10〜。それまでは Firebase）。
 * - 名乗り … 学級コード＋出席番号（learning-app-kit の JoinGate／ハブからの #c=&n=）。氏名は扱わない
 * - 町の解放・スタミナ … learning-app-kit/sanmon（子ども用ハブと同じきまり）。計算はサーバがする
 * - 学習の記録 … 1問ごとの記録と本番テストを learning_event / test_result へ（app_id 'sanmon'）。
 *   PRISM でほかの単元アプリと同じように見られる。SANMON の正解はスタミナには数えない
 * - セーブデータ … 図鑑・バッジ・ぼうけんの進み具合を sanmon_save へ（端末をまたいで続きから）
 */
import { flushEvents, getStudent, type LogLike } from 'learning-app-kit/sync';
import { saveSanmonSave, loadSanmonSave, SANMON_APP_ID } from 'learning-app-kit/sanmon';
import { MATH_CATEGORIES, UNIT_KEYS } from '../constants';
import { getProblemLogs, getTestRecords } from './learningLogService';
import { backoffDelay, jitter } from './netPolicy';

const env = ((import.meta as { env?: Record<string, string | undefined> }).env) ?? {};

export const PORTAL = {
  supabaseUrl: env.VITE_SUPABASE_URL,
  supabaseKey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
};
export const isPortalConfigured = !!(PORTAL.supabaseUrl && PORTAL.supabaseKey);

const PUSH = { appId: SANMON_APP_ID, ...PORTAL };

/** サブトピック名 → 町の記号（module_id） */
const UNIT_OF: Record<string, string> = Object.fromEntries(
  MATH_CATEGORIES.flatMap((c) => c.groups.flatMap((g) => g.subtopics.map((t) => [t, UNIT_KEYS[c.name] ?? 'other']))),
);

/** 問題文の {} マークアップなどを落として、人が読める見出しにする */
const plainLabel = (q: string) => q.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);

function toLogs(): LogLike[] {
  const logs: LogLike[] = getProblemLogs().map((l) => ({
    id: l.id,
    ts: l.ts,
    skillId: l.subTopic,
    moduleId: UNIT_OF[l.subTopic] ?? 'other',
    correct: l.correct,
    label: `${l.mode === 'battle' ? 'バトル' : l.mode === 'speed' ? 'デュエル' : l.mode === 'review' ? 'ふくしゅう' : 'れんしゅう'}：${plainLabel(l.question)}`,
  }));
  for (const t of getTestRecords()) {
    logs.push({
      id: `test-${t.id}`.slice(0, 64),
      ts: t.ts,
      skillId: 'mock-test',
      moduleId: 'mock-test',
      correct: t.total === t.totalMax,
      label: `本番テスト（${t.setName ?? ''} ${t.mode}）${t.total}/${t.totalMax}点`,
      detail: {
        mode: t.mode, omoteScore: t.omoteScore, omoteMax: t.omoteMax, uraScore: t.uraScore, uraMax: t.uraMax,
        total: t.total, totalMax: t.totalMax,
        steps: t.steps.map((s) => ({ daimon: s.daimon, title: s.title, points: s.points, earned: s.earned, correct: s.correct })),
      },
    });
  }
  return logs.sort((a, b) => a.ts - b.ts);
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** 記録の送信が つづけて失敗した回数（504 など）。成功したら 0 */
let syncFails = 0;
/** 失敗したときの やり直し：5秒 → 10 → 20 … 最大2分（ばらつきつき。いっせいに やり直さない。docs/PORTAL.md） */
const SYNC_RETRY_BASE_MS = 5000;
const SYNC_RETRY_CAP_MS = 120_000;
/** まだ送っていない記録を送る（少しまとめてから）。失敗しても間をのばして送り直す（kit の記録の送信は 成功したところまでを 端末が覚えている） */
export function syncLearningToPortal(wait = 2000): void {
  if (!isPortalConfigured) return;
  // おためし（学級コードなし）は送らない。kit は名乗っていない端末の記録も「端末のもの」として送り、
  // あとで学級コードを入れたときに その子の記録に まとめる（claim_device）ので、送ると「記録が残らない」約束がやぶれる。
  // おためしの記録は おためしのセーブ（services/saveProfile.ts）の中にだけ残る
  if (!getStudent()) return;
  // 失敗がつづいているあいだは、記録がふえるたびに送らず、バックオフの間かくを まもる（wait が 0 の「画面を閉じる」ときは すぐ送る）
  const w = wait === 0 ? 0 : Math.max(jitter(wait), syncFails > 0 ? backoffDelay(syncFails - 1, SYNC_RETRY_BASE_MS, SYNC_RETRY_CAP_MS) : 0);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void flushEvents(PUSH, toLogs()).then((r) => {
      if (r.ok) { syncFails = 0; return; }
      syncFails += 1;
      syncLearningToPortal(SYNC_RETRY_BASE_MS);
    }, () => { syncFails += 1; syncLearningToPortal(SYNC_RETRY_BASE_MS); });
  }, w);
}

/* ---------------- セーブデータ ---------------- */

/**
 * 端末をまたいで引きつぐ localStorage のキー（図鑑・バッジ・ぼうけん・習熟度・テスト）。
 * 1問ごとのログ（直近500件）はサーバの learning_event にあるので入れない（大きいため）。
 */
const SAVE_KEY_PATTERNS = [/^bm_/, /^battleMath/, /^fb_/];
const EXCLUDE = new Set(['fb_problem_logs_v1', 'battleMathStudentProfile', 'fb_unit_locks_cache', 'fb_admin_emails_cache', 'bm_active_pvp_session']);
const SAVED_AT = 'sanmon_portal_saved_at';

function collectSave(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    // bm_trial_ ではじまるのは おためし・体験の台帳（services/trialLedger.ts）。'trial' のセーブの中だけに入り、学級のセーブには まざらない。
    // 学級の子は持っていないはずだが、万一 残っていても サーバへ送るセーブには入れない
    if (!k || EXCLUDE.has(k) || k === SAVED_AT || k.startsWith('bm_trial_')) continue;
    if (SAVE_KEY_PATTERNS.some((re) => re.test(k))) out[k] = localStorage.getItem(k) ?? '';
  }
  return out;
}

let lastSent = '';
/** サーバのセーブを見ているあいだは送らない（古いセーブで 新しいセーブを上書きしないため） */
let checkingRemote = false;
/**
 * セーブの送りかたのきまり（2026-12-10。通信障害対策。docs/PORTAL.md）：
 *  ・成功したら、次は 30秒あける（バトル中は 10秒ごとに 変わるが、毎回 数十KB〜40万バイトを 送らない）。
 *  ・失敗したら（サイズ上限・504 など）、15秒 → 30 → 60 … 最大10分 あける（前は 失敗しても 10秒・60秒ごとに 同じ本文を 送りつづけた）。
 *  ・force（へやを作る・入る前／画面を閉じるとき）は あけない（ただし 失敗中は 5秒に1回まで）。
 */
const SAVE_MIN_GAP_MS = 30_000;
const SAVE_RETRY_BASE_MS = 15_000;
const SAVE_RETRY_CAP_MS = 600_000;
const SAVE_FORCE_GAP_MS = 5_000;
let saveFails = 0;
let saveNextAt = 0;
let saveLastTry = 0;
/** セーブデータをサーバへ。中身が変わっていなければ送らない */
export async function pushSave(opts: { force?: boolean } = {}): Promise<void> {
  const s = getStudent();
  if (!isPortalConfigured || !s || checkingRemote) return;
  const nowMs = Date.now();
  if (opts.force) { if (saveFails > 0 && nowMs - saveLastTry < SAVE_FORCE_GAP_MS) return; }
  else if (nowMs < saveNextAt) return;
  const data = collectSave();
  const body = JSON.stringify(data);
  if (body === lastSent) return;
  saveLastTry = nowMs;
  const savedAt = Date.now();
  let ok = false;
  try { ok = await saveSanmonSave(PORTAL, s.studentId, { savedAt, keys: data }); } catch { ok = false; }
  if (ok) {
    lastSent = body;
    saveFails = 0;
    saveNextAt = Date.now() + jitter(SAVE_MIN_GAP_MS);
    try { localStorage.setItem(SAVED_AT, String(savedAt)); } catch { /* noop */ }
  } else {
    saveFails += 1;
    saveNextAt = Date.now() + backoffDelay(saveFails - 1, SAVE_RETRY_BASE_MS, SAVE_RETRY_CAP_MS);
  }
}

/**
 * サーバのセーブデータが この端末より新しければ取りこむ（取りこんだら true。画面を読みなおす）。
 * 別の端末で遊んだ続きを、この端末でも遊べるようにする。
 */
export async function pullSaveIfNewer(): Promise<boolean> {
  const s = getStudent();
  if (!isPortalConfigured || !s) return false;
  checkingRemote = true;
  try { return await pullInner(s.studentId); } finally { checkingRemote = false; }
}
async function pullInner(studentId: string): Promise<boolean> {
  const r = await loadSanmonSave(PORTAL, studentId);
  if (!r.ok || !r.data) return false;
  const remote = r.data as { savedAt?: number; keys?: Record<string, string> };
  const localAt = Number(localStorage.getItem(SAVED_AT) ?? 0);
  if (!remote.keys || !remote.savedAt || remote.savedAt <= localAt) return false;
  try {
    for (const [k, v] of Object.entries(remote.keys)) localStorage.setItem(k, v);
    localStorage.setItem(SAVED_AT, String(remote.savedAt));
  } catch { return false; }
  return true;
}
