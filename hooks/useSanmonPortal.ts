/**
 * hooks/useSanmonPortal.ts — 名乗り・町の解放・スタミナ（学級ポータル）
 *
 * きまり（どの町が開くか・スタミナの数）は learning-app-kit/sanmon に1か所だけある。
 * 子ども用ハブと同じ関数で判定するので、ハブで「開いた」町は SANMON でも必ず開いている。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getStudent, subscribeStudent, isTrial, trialAllows, type StudentIdentity } from 'learning-app-kit/sync';
import { usePortalConfig } from 'learning-app-kit/react';
import {
  fetchSanmonStatus, fetchSanmonModes, staminaForTown, sanmonUnits, sanmonMeterOpenKeys, sanmonShards, spendStamina, isModeOpen, SANMON_RULES,
  modeLockMessage, isSchoolHoursLocked, reportLockHit, sanmonBattleCost,
  type SanmonStatus, type SanmonUnitProgress, type SanmonModes, type SanmonModeKey,
} from 'learning-app-kit/sanmon';
import { MATH_CATEGORIES } from '../constants';
import { PORTAL, isPortalConfigured } from '../services/portal';
import { useLevelCaps } from '../data/adventure/growth';
import { appMasteryByUnit, type AppMasteryByUnit } from '../utils/shrineMastery';
import { isDemo } from '../services/saveProfile';
import { loadOpenedTowns, recordOpenedTowns, unionTowns } from '../services/stickyOpen';
import { backoffDelay, jitter } from '../services/netPolicy';
import {
  trialLedgerActive, getTrialLedger, subscribeTrialLedger, spendTrialBattle, ledgerUnits, earnedTodayTotal, SANMON_TRIAL_RULES,
} from '../services/trialLedger';

export interface SanmonPortal {
  student: StudentIdentity | null;
  /** サーバから読めたか（読めないうちは アプリの無い町だけ開く） */
  loaded: boolean;
  /** 共通スタミナ（どこでも使える。がんばりボーナスでたまる） */
  stamina: number;
  /** 町のスタミナ（町の key → その町で使える分。その単元アプリの正解でたまる。2026-11-09〜） */
  towns: Record<string, number>;
  /** その町で使えるスタミナ（町・共通・合計）。町の key は kit の SANMON_UNITS の key */
  staminaIn: (townKey: string | null) => { town: number; common: number; total: number };
  earnedToday: number;
  units: SanmonUnitProgress[];
  /** ぼうけんのバトル1回のスタミナ（町の達成度で 2〜5。アプリの無い町・町なしは 5） */
  townCost: (townKey: string | null) => number;
  /** まだ開いていない町の単元名（MATH_CATEGORIES の name）。ぼうけん・デュエルで使う */
  lockedUnitNames: Set<string>;
  /**
   * 単元アプリ（＋スタミナ道場）で熟達した割合（単元名 → 割合・項目数）。祠の条件に使う（utils/shrineMastery.ts）。
   * サーバの status から作る（新しい通信なし）。名乗っていない・読めていないあいだは空（祠は SANMON の中の熟達だけで数える）。
   */
  appMastery: AppMasteryByUnit;
  refresh: () => Promise<void>;
  /** 先生がそのモードを開いているか（PRISM の SANMON タブで学級ごとに決める）。読めないうちは開いている扱い */
  modeOpen: (key: SanmonModeKey) => boolean;
  /** 閉じているモードを押したときの文（開いていれば null）。平日モード（授業の時間）なら「◯◯から あそべるよ」 */
  modeLock: (key: SanmonModeKey) => string | null;
  /** メニューのボタンに出す短い文（開いていれば null） */
  modeLockShort: (key: SanmonModeKey) => string | null;
  /** 平日モードで閉じているモードを押したことをサーバに残す（先生の PRISM に「押した回数」として出る） */
  reportLock: (key: SanmonModeKey) => void;
  /**
   * 名乗っていない（おためし・体験）で、端末の台帳（services/trialLedger.ts）で 町とスタミナを数えているか（2026-11-26）。
   * このとき stamina（共通）は 0・towns・units は台帳の値。学級・デモでは いつも false。
   */
  ledgerMode: boolean;
  /** バトル1回ぶんのスタミナを使う。足りなければ false（使わない） */
  spendForBattle: (reason: string) => Promise<{ ok: boolean; message?: string }>;
}

/**
 * 先生が PRISM の SANMON タブで、この子の番号だけゲームを止めているか（2026-11-09。サーバの sanmon_modes が _student_lock を付ける）。
 * 理由は出さない（友だちに見られても分からないように）。止まるのはゲームだけで、れんしゅう・ふくしゅう・テストはできる。
 */
const STUDENT_LOCK_MESSAGE = 'せんせいと おはなししてね';

/**
 * 平日モード（授業の時間）だけで閉じているか。先生がまだ開いていない（平日モードの前の開け閉め base で閉じている）なら false。
 * kit の modeLockMessage と同じ見分け方（kit 0.36.0〜。時間がきても開かないモードに「◯◯から」を出さない）。
 */
function schoolHoursOnly(modes: SanmonModes, key: SanmonModeKey): boolean {
  const base = modes?._school_hours?.base;
  return isSchoolHoursLocked(modes, key) && (!base || isModeOpen(base, key));
}
const studentLocked = (modes: SanmonModes, key: SanmonModeKey) =>
  !isModeOpen(modes, key) && (modes as SanmonModes & { _student_lock?: boolean })._student_lock === true;

/**
 * 読みなおし（スタミナ・町・モード）の間かくのきまり（2026-12-10。通信障害対策。docs/PORTAL.md）。
 * バトルを出るたび・画面にもどるたびに status と modes を 2本 読んでいたので、
 *  ・同じ読みなおしが 重なったら 1本にまとめる
 *  ・スタミナ・町（sanmon_status）は 8秒以内に 読んだなら 読まない。モード（sanmon_modes）は 30秒以内なら 読まない
 *  ・画面にもどったとき（visibilitychange）は、60秒以上 はなれていたときだけ
 * 「バトルを始める」ときのスタミナ（spendForBattle）は force で すぐ読む（モードは読まない。スタミナを使っても モードは変わらない）。
 */
const STATUS_MIN_GAP_MS = 8_000;
const MODES_MIN_GAP_MS = 30_000;
const VISIBLE_MIN_AWAY_MS = 60_000;
/** モードの定期読みなおし（開いているあいだ）。ばらつきつき・失敗したら間をのばす（最大5分） */
const MODES_POLL_MS = 120_000;
const MODES_POLL_CAP_MS = 300_000;
let statusAt = 0;
let modesAt = 0;
let hiddenAt = 0;
let refreshInflight: Promise<void> | null = null;

export function useSanmonPortal(): SanmonPortal {
  const [student, setStudent] = useState<StudentIdentity | null>(() => getStudent());
  const [status, setStatus] = useState<SanmonStatus | null>(null);
  const [modes, setModes] = useState<SanmonModes>({});
  // おためし・体験の台帳が変わったら 読みなおす（れんしゅうの正解・バトル・道場。services/trialLedger.ts）
  const [ledgerVer, setLedgerVer] = useState(0);
  useEffect(() => subscribeTrialLedger(() => setLedgerVer((v) => v + 1)), []);

  useEffect(() => subscribeStudent((s) => setStudent(s)), []);
  // 体験版（SOL の体験の入口から開いたとき）：モードは PRISM の管理タブの設定で決まる。クラス対戦は学級が要るので いつも閉じる
  const portalCfg = usePortalConfig();
  const trial = isTrial();
  const trialOpen = (key: SanmonModeKey) => key !== 'class_duel' && trialAllows(key, portalCfg);

  const refreshInner = useCallback(async (force: boolean, withModes: boolean) => {
    const s = getStudent();
    if (!isPortalConfigured || !s) { setStatus(null); setModes({}); useLevelCaps.getState().setShards(null); return; }
    const t = Date.now();
    const needStatus = force || t - statusAt >= STATUS_MIN_GAP_MS;
    const needModes = withModes && (force || t - modesAt >= MODES_MIN_GAP_MS);
    if (!needStatus && !needModes) return;
    if (needStatus) statusAt = t;
    if (needModes) modesAt = t;
    const [r, m] = await Promise.all([
      needStatus ? fetchSanmonStatus(PORTAL, s.studentId) : Promise.resolve(null),
      needModes ? fetchSanmonModes(PORTAL, s.studentId) : Promise.resolve(null),
    ]);
    if (r) {
      if (r.ok) {
        setStatus(r.status);
        // モンスターのレベルの上限（単元のかけら）。サーバの記録から決める
        useLevelCaps.getState().setShards(sanmonShards(r.status));
      } else statusAt = 0; // 読めなかったら 次は すぐ読んでよい（失敗の間かくは 呼ぶ側で）
    }
    if (m) { if (m.ok) setModes(m.modes); else modesAt = 0; }
  }, []);
  /** 同じ読みなおしが重なったら 1本にまとめる */
  const refreshWith = useCallback((force: boolean, withModes: boolean) => {
    // 読んでいる最中なら 重ねない。ただし force（スタミナを使った直後）は その読みなおしが終わってから もう一度
    if (refreshInflight) return force ? refreshInflight.then(() => refreshInner(true, withModes)) : refreshInflight;
    const p = refreshInner(force, withModes).finally(() => { if (refreshInflight === p) refreshInflight = null; });
    refreshInflight = p;
    return p;
  }, [refreshInner]);
  const refresh = useCallback(() => refreshWith(false, true), [refreshWith]);

  // 名乗りが決まった・変わったときは かならず読む
  useEffect(() => { statusAt = 0; modesAt = 0; void refreshWith(true, true); }, [refreshWith, student?.studentId]);
  // 平日モード（授業の時間）は時刻で開け閉めが変わるので、開いているあいだは2分ごと（ばらつきつき）にモードだけ読みなおす（サーバの時計で決まる）。
  // 読めなかったら 間をのばす（5秒ではなく 2分 → 4分 → 5分）
  useEffect(() => {
    if (!isPortalConfigured || !student) return;
    let stop = false;
    let fails = 0;
    let t: ReturnType<typeof setTimeout>;
    const loop = async () => {
      if (!document.hidden) {
        const m = await fetchSanmonModes(PORTAL, student.studentId);
        if (m.ok) { setModes(m.modes); modesAt = Date.now(); fails = 0; } else fails += 1;
      }
      if (!stop) t = setTimeout(loop, fails > 0 ? backoffDelay(fails, MODES_POLL_MS, MODES_POLL_CAP_MS) : jitter(MODES_POLL_MS));
    };
    t = setTimeout(loop, jitter(MODES_POLL_MS));
    return () => { stop = true; clearTimeout(t); };
  }, [student]);
  // 単元アプリで頑張ってから戻ってきたときに、スタミナと町を読みなおす（60秒以上はなれていたときだけ）
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt < VISIBLE_MIN_AWAY_MS) return;
      void refreshWith(false, true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [refreshWith]);

  // 名乗っていない（デモでない）ときは、サーバではなく 端末の台帳で 町とスタミナを数える（2026-11-26。サーバには送らない）
  const trialMode = !student && trialLedgerActive();
  const ledger = useMemo(() => (trialMode ? getTrialLedger() : null), [trialMode, ledgerVer]);

  // デモモード（アプリ紹介用）は すべての町を開く（記録は送らない・セーブは端末だけ。services/saveProfile.ts）
  // いちど開いた町は 閉じない（2026-12-11）。サーバの opened_towns（kit が status.opened に入れる）＋端末の覚え（services/stickyOpen.ts）。
  // 読みこむ前・オフライン・サーバの SQL がまだのときも、この端末で開いた町は 開いたまま。名乗っていない・台帳・デモには 使わない
  const [stickyVer, setStickyVer] = useState(0);
  useEffect(() => {
    if (!student || !status || ledger || isDemo() || trial) return;
    const meter = sanmonMeterOpenKeys(status);
    if (recordOpenedTowns(student.studentId, unionTowns(status.opened, meter) ?? [])) setStickyVer((v) => v + 1);
  }, [student, status, ledger, trial]);
  const units = useMemo(() => {
    if (ledger) return ledgerUnits(ledger);
    const local = student && !trial ? loadOpenedTowns(student.studentId) : [];
    const base: SanmonStatus | null = status ?? (local.length ? { stamina: 0, earnedToday: 0, apps: {} } : null);
    const merged = base ? { ...base, opened: unionTowns(base.opened, local) } : null;
    const u = sanmonUnits(merged);
    return isDemo() ? u.map((x) => ({ ...x, open: true })) : u;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, ledger, student, trial, stickyVer]);
  const lockedUnitNames = useMemo(() => {
    const open = new Set(units.filter((u) => u.open).map((u) => u.name));
    return new Set(MATH_CATEGORIES.map((c) => c.name).filter((n) => !open.has(n)));
  }, [units]);

  const appMastery = useMemo(() => appMasteryByUnit(status), [status]);

  const spendForBattle = useCallback(async (reason: string) => {
    // おためし・体験：町のバトルは 台帳の 町のスタミナから使う。町の無いバトル（リーグ・デュエル）は これまでどおり スタミナなし
    if (trialLedgerActive()) {
      const key = reason.includes('@') ? reason.split('@')[1] : null;
      return key ? spendTrialBattle(key) : { ok: true };
    }
    const s = getStudent();
    // おためし（学級コードなし）: スタミナを使わずに バトルできる。記録は サーバに送らず、セーブも学級とは別（services/saveProfile.ts）
    if (!isPortalConfigured || !s) return { ok: true };
    const eventId = `battle-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    // ぼうけんの町のバトルは reason が「wild@div1」のように町つき。サーバが 町 → 共通 の順に使う（2026-11-09）
    const base = reason.split('@')[0];
    const townKey = reason.includes('@') ? reason.split('@')[1] : null;
    // 町のバトルは 町の達成度で安くなる（2026-11-11）。数はサーバが決め直すので、ここは画面と合わせるため（kit の sanmonBattleCost。町が無ければ 5）
    const cost = sanmonBattleCost(status, townKey);
    const r = await spendStamina(PORTAL, s.studentId, eventId, cost, reason);
    if (r.stamina != null) setStatus((st) => (st ? { ...st, stamina: r.stamina! } : st));
    // 町のスタミナも変わるので読みなおす（バトルを始めるときだけ。1回 数十ms）
    if (r.ok) { void refreshWith(true, false); return { ok: true }; }
    // サーバがことわった（そのモードが閉じている＝授業の時間・先生が閉じた）ときは、モードを読みなおす。
    // 閉じていれば App がメニューにもどす（2026-11-09）。sanmon_spend は reason でモードを見分ける
    if (r.stamina == null) {
      const m = await fetchSanmonModes(PORTAL, s.studentId);
      if (m.ok) {
        setModes(m.modes);
        const key: SanmonModeKey = base === 'speed_duel' ? 'speed' : base === 'monster_duel' ? 'monster' : 'adventure';
        const lock = studentLocked(m.modes, key) ? STUDENT_LOCK_MESSAGE : modeLockMessage(m.modes, key);
        if (lock) return { ok: false, message: lock };
      }
    }
    if (r.stamina == null) return { ok: false, message: r.message };
    if (townKey) {
      const t = status?.towns?.[townKey] ?? 0;
      return { ok: false, message: `スタミナが たりないよ（この町 ${t}・共通 ${r.stamina}。バトルには ${cost}）。この町の 単元アプリで れんしゅう・本番テスト・実力の階段を すると、この町の スタミナが たまるよ` };
    }
    return { ok: false, message: `スタミナが たりないよ（共通 ${r.stamina}・バトルには ${SANMON_RULES.battleCost}）。実力の階段の はじめての段・はじめての熟達で 共通スタミナが たまるよ` };
  }, [refreshWith, status]);

  const view: SanmonPortal = {
    student, loaded: !!status, stamina: status?.stamina ?? 0, earnedToday: status?.earnedToday ?? 0,
    towns: status?.towns ?? {}, staminaIn: (townKey: string | null) => staminaForTown(status, townKey),
    units, lockedUnitNames, appMastery, refresh, spendForBattle, ledgerMode: false,
    townCost: (townKey: string | null) => sanmonBattleCost(status, townKey),
    modeOpen: (key: SanmonModeKey) => (trial ? trialOpen(key) : isModeOpen(modes, key)),
    modeLock: (key: SanmonModeKey) => (trial ? (trialOpen(key) ? null : 'たいけんばんでは つかえないよ')
      : studentLocked(modes, key) ? STUDENT_LOCK_MESSAGE : modeLockMessage(modes, key)),
    modeLockShort: (key: SanmonModeKey) => trial ? (trialOpen(key) ? null : '🔒 たいけんばんでは つかえないよ') : isModeOpen(modes, key) ? null
      : studentLocked(modes, key) ? `🔒 ${STUDENT_LOCK_MESSAGE}`
      : schoolHoursOnly(modes, key) ? `🔒 じゅぎょうの じかん（${modes._school_hours!.end}から）` : '🔒 先生が まだ ひらいていないよ',
    reportLock: (key: SanmonModeKey) => {
      const s = getStudent();
      if (s && schoolHoursOnly(modes, key)) void reportLockHit(PORTAL, s.studentId, key);
    },
  };
  // おためし・体験：町・スタミナは 端末の台帳の値（共通スタミナは無い）。モードの開け閉めなど ほかは そのまま
  if (!ledger) return view;
  // 町のスタミナは 0.5 きざみでたまる（熟達ずみの項目）ので、画面には 整数で（切りすてても バトルあと何回は同じ）
  const towns = Object.fromEntries(Object.entries(ledger.towns).map(([k, v]) => [k, Math.floor(v)]));
  return {
    ...view,
    ledgerMode: true,
    loaded: true,
    stamina: 0,
    earnedToday: earnedTodayTotal(ledger),
    towns,
    staminaIn: (townKey: string | null) => {
      const town = townKey ? towns[townKey] ?? 0 : 0;
      return { town, common: 0, total: town };
    },
    townCost: () => SANMON_TRIAL_RULES.battleCost,
  };
}
