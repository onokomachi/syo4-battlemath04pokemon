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
import { profileStale } from './saveProfile';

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

/** ログの先頭につく「モード名＋全角コロン」。サーバのスタミナ集計（_sanmon_ev）が「れんしゅう：」「ふくしゅう：」を見る。変えない */
export const modeLabel = (mode: string | undefined) =>
  `${mode === 'battle' ? 'バトル' : mode === 'speed' ? 'デュエル' : mode === 'review' ? 'ふくしゅう' : 'れんしゅう'}：`;

export function toLogs(): LogLike[] {
  const logs: LogLike[] = getProblemLogs().map((l) => ({
    id: l.id,
    ts: l.ts,
    skillId: l.subTopic,
    moduleId: UNIT_OF[l.subTopic] ?? 'other',
    correct: l.correct,
    // 問題文（label）を送るのは まちがい・とちゅうでやめた記録だけ（PRISM で「どんな問題でまちがえたか」を見るため）。
    // 正解は「バトル：」「れんしゅう：」の はじめだけ（1行 約100バイトの節約。2026-12-11）。
    // この前の部分（モード名＋全角コロン）は サーバのスタミナ集計が 見ている（_sanmon_ev：アプリの無い町は 「れんしゅう：」「ふくしゅう：」の正解を数える）ので 消さない。docs/STAMINA.md
    label: l.correct ? modeLabel(l.mode) : `${modeLabel(l.mode)}${plainLabel(l.question)}`,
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
/** 予約している送信の時刻 */
let timerAt = 0;
/** 失敗がつづいているあいだは、この時刻より前に送らない */
let retryAt = 0;
/** ふだんは 最初の未送信の1問から 約30秒で まとめて送る（2026-12-29。無料枠の CPU を へらす。kit の道場の記録も同じ） */
const SYNC_BATCH_MS = 30_000;
/** 記録の送信が つづけて失敗した回数（504 など）。成功したら 0 */
let syncFails = 0;
/** 失敗したときの やり直し：5秒 → 10 → 20 … 最大2分（ばらつきつき。いっせいに やり直さない。docs/PORTAL.md） */
const SYNC_RETRY_BASE_MS = 5000;
const SYNC_RETRY_CAP_MS = 120_000;

/**
 * クラス対戦のあいだは 記録の送信を ためる（2026-12-29。対戦の通信を へらす。docs/PORTAL.md）。
 * 終わった・出たとき（holdLearningSync の返り値を呼ぶ）・画面を閉じる／かくれるとき（wait=0）・長くても5分で まとめて送る。
 * 記録は 端末に あるので（直近500件）、送れるまで なくならない。サーバは 同じ記録を 2回数えない（event_id）。
 */
const SYNC_HOLD_MAX_MS = 5 * 60_000;
let holds = 0;
let heldPending = false;
let holdTimer: ReturnType<typeof setTimeout> | null = null;
function clearHeld(): void {
  heldPending = false;
  if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
}

/** 送信を ためはじめる。返り値を呼ぶと やめて、ためた分を 送る */
export function holdLearningSync(): () => void {
  holds += 1;
  // 予約ずみの送信も ためる（失敗の やり直しは そのまま）
  if (timer && syncFails === 0) { cancelSync(); deferSync(); }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (holds > 0) return;
    const had = heldPending;
    clearHeld();
    if (had) scheduleSync(1000);
  };
}

function deferSync(): void {
  heldPending = true;
  if (!holdTimer) holdTimer = setTimeout(() => { holdTimer = null; if (heldPending) { heldPending = false; scheduleSync(500); } }, SYNC_HOLD_MAX_MS);
}

/** まだ送っていない記録を送る（まとめてから）。失敗しても間をのばして送り直す（kit の記録の送信は 成功したところまでを 端末が覚えている） */
export function syncLearningToPortal(wait = SYNC_BATCH_MS): void {
  if (!isPortalConfigured) return;
  // おためし（学級コードなし）は送らない。kit は名乗っていない端末の記録も「端末のもの」として送り、
  // あとで学級コードを入れたときに その子の記録に まとめる（claim_device）ので、送ると「記録が残らない」約束がやぶれる。
  // おためしの記録は おためしのセーブ（services/saveProfile.ts）の中にだけ残る
  if (!getStudent()) return;
  if (wait !== 0 && holds > 0) { deferSync(); return; }
  if (wait === 0) clearHeld();
  scheduleSync(wait);
}

function cancelSync(): void {
  if (timer) { clearTimeout(timer); timer = null; }
}
function armSync(at: number): void {
  cancelSync();
  timerAt = at;
  timer = setTimeout(() => {
    timer = null;
    void sendNow();
  }, Math.max(0, at - Date.now()));
}

/** 送るのを 予約する。早い予定があれば のばさない。wait=0（画面を閉じる・かくれる）は いま すぐ */
function scheduleSync(wait: number): void {
  if (!getStudent()) return;
  if (wait === 0) { cancelSync(); void sendNow(true); return; }
  // 失敗がつづいているあいだは、記録がふえても バックオフの時刻より 早く送らない
  const now = Date.now();
  const floor = syncFails > 0 ? retryAt : 0;
  const at = Math.max(now + jitter(wait), floor);
  if (timer && timerAt >= floor && timerAt <= Math.max(now + wait * 1.2, at)) return;
  armSync(at);
}

/** keepalive は 画面を閉じても 送りきるため（本文が大きいときは kit が付けない） */
async function sendNow(keepalive = false): Promise<void> {
  if (profileStale()) return;   // ほかの子のセーブに 入れかわった（読みなおし待ち）
  let ok = false;
  try { ok = (await flushEvents(PUSH, toLogs(), { keepalive })).ok; } catch { ok = false; }
  if (ok) { syncFails = 0; return; }
  syncFails += 1;
  retryAt = Date.now() + Math.max(jitter(SYNC_RETRY_BASE_MS), backoffDelay(syncFails - 1, SYNC_RETRY_BASE_MS, SYNC_RETRY_CAP_MS));
  if (getStudent()) armSync(retryAt);
}

/** いま すぐ送って、終わるのを 待つ（れんしゅう・テストの あとで スタミナを読む前。失敗したら あとで送り直す） */
export async function syncLearningNow(): Promise<void> {
  if (!isPortalConfigured || !getStudent()) return;
  cancelSync();
  clearHeld();
  await sendNow();
}

/* ---------------- セーブデータ ---------------- */

/**
 * 端末をまたいで引きつぐ localStorage のキー（図鑑・バッジ・ぼうけん・習熟度・テスト）。
 * 1問ごとのログ（直近500件）はサーバの learning_event にあるので入れない（大きいため）。
 */
const SAVE_KEY_PATTERNS = [/^bm_/, /^battleMath/, /^fb_/];
// fb_unit_locks_cache・fb_admin_emails_cache・fb_daily_pending_v1・bm_active_pvp_session は むかしの Firebase のころの名前。もう書かないが、古い端末に残っているので 送らない
const EXCLUDE = new Set(['fb_problem_logs_v1', 'battleMathStudentProfile', 'fb_unit_locks_cache', 'fb_admin_emails_cache', 'fb_daily_pending_v1', 'bm_active_pvp_session']);
const SAVED_AT = 'sanmon_portal_saved_at';

export function collectSave(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    // bm_trial_ ではじまるのは おためし・体験の台帳（services/trialLedger.ts）。'trial' のセーブの中だけに入り、学級のセーブには まざらない。
    // 学級の子は持っていないはずだが、万一 残っていても サーバへ送るセーブには入れない
    if (!k || EXCLUDE.has(k) || k === SAVED_AT || k.startsWith('bm_trial_')) continue;
    if (SAVE_KEY_PATTERNS.some((re) => re.test(k))) out[k] = slimDojo(k, localStorage.getItem(k) ?? '');
  }
  return out;
}

let lastSent = '';
/** サーバのセーブを見ているあいだは送らない（古いセーブで 新しいセーブを上書きしないため） */
let checkingRemote = false;
/**
 * セーブの送りかたのきまり（2026-12-10 通信障害対策 → 2026-12-11 「区切りで送る」に変更。docs/PORTAL.md）：
 *  ・区切り（checkpoint）：バトルのおわり・つかまえた・町の移動・バッジ・伝説・進化（requestSaveCheckpoint）。前の成功から 2分（ばらつきつき）あける。
 *    あいていなければ 捨てずに あいたときに 1回だけ送る（末尾のタイマー）。
 *  ・とりこぼしの保険（plain。ログが増えたときの 10秒タイマー・1分ごとの見まわり）：前の成功から 5分あける。
 *  ・失敗したら（サイズ上限・504 など）、15秒 → 30 → 60 … 最大10分 あける（plain も checkpoint も同じ）。
 *  ・force（へやを作る・入る前／画面を閉じる・かくれるとき／名乗ったとき）は あけない（ただし 失敗中は 5秒に1回まで）。
 *  ・中身（変換前の本文）が前に送ったものと同じなら 送らない。
 */
const SAVE_CHECKPOINT_GAP_MS = 120_000;
const SAVE_FALLBACK_GAP_MS = 300_000;
const SAVE_RETRY_BASE_MS = 15_000;
const SAVE_RETRY_CAP_MS = 600_000;
const SAVE_FORCE_GAP_MS = 5_000;
let saveFails = 0;
/** 区切りで送ってよい時刻・保険で送ってよい時刻（失敗中は どちらも バックオフの先） */
let saveCheckpointAt = 0;
let saveFallbackAt = 0;
let saveLastTry = 0;
let checkpointTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * セーブの形（2026-12-11）。
 *  v1：{ savedAt, keys: { キー: 文字列, … } }
 *  v2：{ savedAt, v: 2, keys: {}, gz: base64(gzip(JSON({ 全部のキー }))) }
 * 2026-12-29〜 bm_adventure_v1 も gz に入れる（クラス対戦は sanmon_pduel_create2/join2 で レベルを 直接わたすので、サーバは セーブを読まない）。
 * create2 が 無い古いサーバのときだけ、前の形（keys に bm_adventure_v1 を ふつうの文字列で）にする（keepAdventurePlain）。
 * CompressionStream が ない端末は v1 で送る。読むほうは v1・v2（前の形も）どちらも読む。
 */
let plainKeys = new Set<string>();
/** 古いサーバ（クラス対戦が keys.bm_adventure_v1 を読む）と 分かったら、このページでは それを 圧縮しない */
export function keepAdventurePlain(): void {
  if (plainKeys.has('bm_adventure_v1')) return;
  plainKeys = new Set(['bm_adventure_v1']);
  lastSent = '';   // 中身が同じでも 形を かえて 送りなおす
}

async function streamToBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const canGzip = () => typeof CompressionStream !== 'undefined' && typeof Blob !== 'undefined' && typeof Response !== 'undefined';
const canGunzip = () => typeof DecompressionStream !== 'undefined' && typeof Blob !== 'undefined' && typeof Response !== 'undefined';

/** keys → サーバへ送る形（できれば v2。できなければ v1） */
export async function packSave(savedAt: number, data: Record<string, string>): Promise<Record<string, unknown>> {
  if (!canGzip()) return { savedAt, keys: data };
  try {
    const plain: Record<string, string> = {};
    const rest: Record<string, string> = {};
    for (const [k, v] of Object.entries(data)) (plainKeys.has(k) ? plain : rest)[k] = v;
    const bytes = await streamToBytes(new Blob([JSON.stringify(rest)]).stream().pipeThrough(new CompressionStream('gzip')) as ReadableStream<Uint8Array>);
    return { savedAt, v: 2, keys: plain, gz: toBase64(bytes) };
  } catch { return { savedAt, keys: data }; }
}

/** サーバのセーブ → keys（v1・v2 どちらも）。v2 を ほどけない端末は null（この端末のセーブを こわさない） */
export async function unpackSave(remote: { keys?: Record<string, string>; gz?: string }): Promise<Record<string, string> | null> {
  const keys = { ...(remote.keys ?? {}) };
  if (typeof remote.gz !== 'string' || !remote.gz) return keys;
  if (!canGunzip()) return null;
  try {
    const stream = new Blob([fromBase64(remote.gz) as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip')) as ReadableStream<Uint8Array>;
    const rest = JSON.parse(new TextDecoder().decode(await streamToBytes(stream))) as Record<string, string>;
    return { ...keys, ...rest };
  } catch { return null; }
}

/**
 * 道場の1問ごとの記録（bm_dojo_<アプリ>。kit の createSyncedStorage がサーバにも送っている）は、セーブには きょうの分と 最新50件だけ入れる。
 * 熟達・ふくしゅうの予定（mastery・review）は そのまま。端末で 昔の記録は 見ない（dojoTodaySkillCount は きょうの分）。
 */
const DOJO_LOGS_IN_SAVE = 50;
export function slimDojo(key: string, raw: string): string {
  if (!/^bm_dojo_[a-z0-9-]+$/.test(key) || key === 'bm_dojo_learned_skills') return raw;
  try {
    const o = JSON.parse(raw) as { state?: { logs?: { ts?: number }[] } };
    const logs = o?.state?.logs;
    if (!Array.isArray(logs) || logs.length <= DOJO_LOGS_IN_SAVE) return raw;
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const today = logs.filter((l) => (l?.ts ?? 0) >= start.getTime());
    o.state!.logs = today.length > DOJO_LOGS_IN_SAVE ? today : logs.slice(0, DOJO_LOGS_IN_SAVE);
    return JSON.stringify(o);
  } catch { return raw; }
}

/** セーブデータをサーバへ。中身が変わっていなければ送らない */
export async function pushSave(opts: { force?: boolean; checkpoint?: boolean } = {}): Promise<void> {
  const s = getStudent();
  if (!isPortalConfigured || !s || checkingRemote || profileStale()) return;
  const nowMs = Date.now();
  if (opts.force) { if (saveFails > 0 && nowMs - saveLastTry < SAVE_FORCE_GAP_MS) return; }
  else if (opts.checkpoint) {
    if (nowMs < saveCheckpointAt) {
      // まだ あけている。捨てずに あいたときに 1回だけ送る
      if (!checkpointTimer) checkpointTimer = setTimeout(() => { checkpointTimer = null; void pushSave({ checkpoint: true }); }, saveCheckpointAt - nowMs + 500);
      return;
    }
  } else if (nowMs < saveFallbackAt) return;
  const data = collectSave();
  const body = JSON.stringify(data);
  if (body === lastSent) return;
  saveLastTry = nowMs;
  const savedAt = Date.now();
  let ok = false;
  try { ok = await saveSanmonSave(PORTAL, s.studentId, await packSave(savedAt, data)); } catch { ok = false; }
  if (ok) {
    lastSent = body;
    saveFails = 0;
    saveCheckpointAt = Date.now() + jitter(SAVE_CHECKPOINT_GAP_MS);
    saveFallbackAt = Date.now() + jitter(SAVE_FALLBACK_GAP_MS);
    try { localStorage.setItem(SAVED_AT, String(savedAt)); } catch { /* noop */ }
  } else {
    saveFails += 1;
    const next = Date.now() + backoffDelay(saveFails - 1, SAVE_RETRY_BASE_MS, SAVE_RETRY_CAP_MS);
    saveCheckpointAt = next;
    saveFallbackAt = next;
  }
}

/**
 * セーブの「区切り」（バトルのおわり・つかまえた・町の移動など）で呼ぶ。
 * 前に送ってから 2分たっていれば すぐ、たっていなければ あいたときに 1回だけ送る。中身が同じなら送らない。
 */
export function requestSaveCheckpoint(): void {
  void pushSave({ checkpoint: true });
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
  if (!r.ok || !r.data || profileStale()) return false;
  const remote = r.data as { savedAt?: number; keys?: Record<string, string>; gz?: string };
  const localAt = Number(localStorage.getItem(SAVED_AT) ?? 0);
  if (!remote.keys || !remote.savedAt || remote.savedAt <= localAt) return false;
  // v2（gz つき）をほどく。ほどけない端末は何も取りこまない（一部だけ取りこむと 古いキーが まざるため）
  const keys = await unpackSave(remote);
  if (!keys || profileStale()) return false;
  try {
    for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, v);
    localStorage.setItem(SAVED_AT, String(remote.savedAt));
  } catch { return false; }
  return true;
}
