/**
 * saveProfile.ts — 学級コードを入れているとき（学級）と、入れていないとき（おためし）で セーブを分ける。
 *
 * 2026-10-24 先生と決めた:
 *   ・おためしでも バトルできる。記録は データベースに 残らない。
 *   ・おためしで遊んだ進み具合（つかまえたモンスター・レベル・MP・1問ごとの記録）は、学級コードを入れても引きつがない
 *     （おためしは レベルの上限も スタミナも ないので、引きつぐと クラス対戦で不公平になる）。
 *
 * しくみ: セーブの中身（bm_・battleMath・fb_ で はじまる localStorage）を、いま使っていない側の分だけ
 * ひとつにまとめて しまっておく（sanmon_profile_class / sanmon_profile_trial）。学級コードを入れた・消したら入れかえて、
 * 画面を読みなおす。1問ごとの記録（fb_problem_logs_v1）も入れかわるので、おためしの記録が あとで学級の記録として送られることはない。
 *
 * ストア（zustand）は読みこんだ時点で localStorage を読むので、index.tsx で いちばん先に読みこむこと。
 *
 * デモモード（2026-10 先生と決めた。学級コード 0000・番号 0 ＋先生のパスワード）は 3つ目のセーブ 'demo'。
 * アプリの紹介用で、すべての町が開く・記録は送らない・セーブは端末だけ。おためし・学級のセーブとは まざらない。
 *
 * 1台を 何人かで 使うとき（2027-01-01）：学級のセーブは 子どもごとに 分ける（2人目からは 'class__u1'…。番号は kit の currentStudentSlot）。
 * 前は 番号を A → B に 変えても A のセーブが 残り、B のセーブとして サーバへ 送られるおそれがあった。A のセーブは しまうだけで 消さない。
 */
import { clearStudent, currentStudentSlot, getStudent, subscribeStudent, isTrial as isTrialTab } from 'learning-app-kit/sync';

export type SaveProfile = 'class' | 'trial' | 'demo';
/** しまい場所の名前。学級は 子どもごと（はじめの子は 今までどおり 'class'） */
export type ProfileSlot = SaveProfile | `class__u${string}`;

const DEMO_KEY = 'sanmon_demo_v1';
/** デモモード中か */
export function isDemo(): boolean {
  try { return localStorage.getItem(DEMO_KEY) === '1'; } catch { return false; }
}

const ACTIVE_KEY = 'sanmon_active_profile';
const stashKey = (p: ProfileSlot) => `sanmon_profile_${p}`;
/** 入れかえる中身（services/portal.ts の セーブの対象と同じ＋1問ごとの記録・送った時刻） */
const isProfileKey = (k: string) => /^bm_|^battleMath|^fb_/.test(k) || k === 'sanmon_portal_saved_at';

export const profileFor = (hasStudent: boolean): ProfileSlot => {
  if (!hasStudent) return isDemo() ? 'demo' : 'trial';
  const slot = currentStudentSlot();
  return slot ? `class__u${slot}` : 'class';
};

export function activeProfile(): SaveProfile {
  try {
    const v = localStorage.getItem(ACTIVE_KEY);
    return v === 'trial' || v === 'demo' ? v : 'class';
  } catch { return 'class'; }
}

/** デモモードに入る（名乗りを消して、デモのセーブで読みなおす）。先生のパスワードは kit の JoinForm が確かめたあと */
export function enterDemo(): void {
  try { localStorage.setItem(DEMO_KEY, '1'); } catch { return; }
  if (getStudent()) clearStudent();          // 記録が送られないように（clearStudent の通知でも入れかわる）
  ensureProfile('demo');
  window.location.reload();
}

/** デモモードを おわる（おためしのセーブにもどる） */
export function exitDemo(): void {
  try { localStorage.removeItem(DEMO_KEY); } catch { /* noop */ }
  ensureProfile(profileFor(!!getStudent()));
  window.location.reload();
}

/**
 * want の セーブを使う形にする。入れかえたら true。
 * はじめて動くとき（ACTIVE_KEY が無い）は、いま端末にある中身を want のものとみなして、何も動かさない。
 * しまう途中で書けなかったら（容量いっぱい など）、何も消さずに やめる（記録を なくさないため）。
 */
export function ensureProfile(want: ProfileSlot): boolean {
  try {
    const cur = localStorage.getItem(ACTIVE_KEY);
    if (cur === null) { localStorage.setItem(ACTIVE_KEY, want); return false; }
    if (cur === want) return false;
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && isProfileKey(k)) keys.push(k);
    }
    const mine: Record<string, string> = {};
    for (const k of keys) mine[k] = localStorage.getItem(k) ?? '';
    localStorage.setItem(stashKey(cur as ProfileSlot), JSON.stringify(mine));
    for (const k of keys) localStorage.removeItem(k);
    const raw = localStorage.getItem(stashKey(want));
    if (raw) {
      const other = JSON.parse(raw) as Record<string, string>;
      for (const [k, v] of Object.entries(other)) localStorage.setItem(k, v);
      localStorage.removeItem(stashKey(want));
    }
    localStorage.setItem(ACTIVE_KEY, want);
    return true;
  } catch {
    return false;
  }
}

/** おためし中か（学級コードが入っていない） */
export const isTrial = (): boolean => !getStudent();

/**
 * 学級コードが入っている端末で、体験のリンク（SOL の #trial）から開いたか（2026-11-07）。
 * このタブでは遊ばせない：体験のタブで おためしのセーブに入れかえると、同じ端末で開いている ふつうのタブと
 * localStorage を取りあって、学級のセーブ（モンスター・レベル）を こわすおそれがあるため。
 * 'lak_student_v1' は kit が名乗りを覚えるキー（体験中は getStudent() が null を返すので、直接見る）。
 */
export function trialOnClassDevice(): boolean {
  if (!isTrialTab()) return false;
  try { return !!localStorage.getItem('lak_student_v1') && activeProfile() === 'class'; } catch { return false; }
}

// 読みこんだ時点で、いまの名乗りに合わせる（ストアが localStorage を読む前）。学級の端末の体験タブでは 何も動かさない
if (!trialOnClassDevice()) ensureProfile(profileFor(!!getStudent()));

// 学級コードを入れた・消したら、セーブを入れかえて 読みなおす（別の端末の続きは App が サーバから取りこむ）
subscribeStudent((s) => {
  if (trialOnClassDevice()) return;
  // デモ中に学級コードを入れたら、デモは おわり（学級のセーブにする）
  if (s && isDemo()) { try { localStorage.removeItem(DEMO_KEY); } catch { /* noop */ } }
  if (ensureProfile(profileFor(!!s))) window.location.reload();
});

/** このページが 読みこんだ セーブ。ストアは この中身を メモリに 持っている */
const rawActive = (): string => { try { return localStorage.getItem(ACTIVE_KEY) ?? ''; } catch { return ''; } };
const loadedProfile = rawActive();
/**
 * 端末のセーブが ほかの子（おためし・デモ）のものに 入れかわった・いまの名乗りと 合っていないか（読みなおし待ち・別のタブで 番号を変えた）。
 * このあいだは サーバへ 何も 送らない（前の子の中身を 新しい子の名前で 送らないため。services/portal.ts）
 */
export function profileStale(): boolean {
  const now = rawActive();
  return now !== loadedProfile || (!!getStudent() && now !== profileFor(true));
}
// 別のタブで 入れかわったら、このタブも 読みなおす
if (typeof window !== 'undefined') {
  window.addEventListener?.('storage', (e) => { if (e.key === ACTIVE_KEY && rawActive() !== loadedProfile) window.location.reload(); });
}
