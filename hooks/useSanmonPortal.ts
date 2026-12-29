/**
 * hooks/useSanmonPortal.ts — 名乗り・町の解放・スタミナ（学級ポータル）
 *
 * きまり（どの町が開くか・スタミナの数）は learning-app-kit/sanmon に1か所だけある。
 * 子ども用ハブと同じ関数で判定するので、ハブで「開いた」町は SANMON でも必ず開いている。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getStudent, subscribeStudent, isTrial, trialAllows, type StudentIdentity } from 'learning-app-kit/sync';
import { usePortalConfig } from 'learning-app-kit/react';
import {
  fetchSanmonStatus, fetchSanmonModes, staminaForTown, sanmonUnits, sanmonMeterOpenKeys, sanmonShards, spendStamina, isModeOpen, SANMON_RULES,
  modeLockMessage, isSchoolHoursLocked, reportLockHit, sanmonBattleCost,
  type SanmonStatus, type SanmonUnitProgress, type SanmonModes, type SanmonModeKey,
} from 'learning-app-kit/sanmon';
import { MATH_CATEGORIES } from '../constants';
import { PORTAL, isPortalConfigured, syncLearningNow } from '../services/portal';
import { createStatusRefresher, type RefreshTrigger } from '../services/statusRefresh';
import { dojoSendSettled } from '../services/dojo';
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
  /**
   * 読みなおす。trigger はきっかけ（services/statusRefresh.ts。'battle'＝軽い読み、'dojo'・'study'・'map'・'visible'＝全部）。
   * 画面は これを 待たない（今の値で すぐ開き、返事が来たら 静かに 入れかわる）。
   */
  refresh: (trigger?: RefreshTrigger) => Promise<void>;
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
 *  ・スタミナ・町は services/statusRefresh.ts（2026-12-29〜。バトルの前後は 軽い読み sanmon_status_lite、全部の読みは 起動・名乗り・
 *    60秒以上はなれて もどった・道場／れんしゅう／テストのあと・地図を開いたとき）
 *  ・モード（sanmon_modes）は 30秒以内に 読んだなら 読まない
 *  ・画面にもどったとき（visibilitychange）は、60秒以上 はなれていたときだけ
 */
const MODES_MIN_GAP_MS = 30_000;
const VISIBLE_MIN_AWAY_MS = 60_000;
/** モードの定期読みなおし（開いているあいだ）。ばらつきつき・失敗したら間をのばす（最大5分） */
const MODES_POLL_MS = 120_000;
const MODES_POLL_CAP_MS = 300_000;
/** れんしゅう・テストの あと、記録の送信を 待つ 上限（遅い回線で 読みなおしが 止まらないように） */
const STUDY_SEND_WAIT_MS = 8_000;
let modesAt = 0;
let hiddenAt = 0;

/** kit 0.51.0〜 の lite（スタミナと町だけ）。前の版の kit は 3つめの引数を 見ないので、ふつうの読みに なる */
const fetchStatus = fetchSanmonStatus as unknown as (
  config: typeof PORTAL, studentId: string, opts?: { prev?: SanmonStatus | null; lite?: boolean },
) => ReturnType<typeof fetchSanmonStatus>;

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

  /** いまの町（地図を開いたとき、ぜんぶ ひらいていれば 読まない） */
  const unitsRef = useRef<SanmonUnitProgress[]>([]);
  const [refresher] = useState(() => createStatusRefresher({
    read: async (lite, prev) => {
      const s = getStudent();
      if (!isPortalConfigured || !s) return { ok: false };
      const r = await fetchStatus(PORTAL, s.studentId, lite ? { lite: true, prev } : undefined);
      // 読んでいる間に 名乗りが 変わっていたら すてる
      return r.ok && getStudent()?.studentId === s.studentId ? { ok: true, status: r.status } : { ok: false };
    },
    apply: (next) => {
      setStatus(next);
      // モンスターのレベルの上限（単元のかけら）。サーバの記録から決める
      useLevelCaps.getState().setShards(sanmonShards(next));
    },
    allTownsOpen: () => unitsRef.current.every((u) => u.open),
  }));
  useEffect(() => () => refresher.dispose(), [refresher]);

  const readModes = useCallback(async (force: boolean) => {
    const s = getStudent();
    if (!isPortalConfigured || !s) return;
    const t = Date.now();
    if (!force && t - modesAt < MODES_MIN_GAP_MS) return;
    modesAt = t;
    const m = await fetchSanmonModes(PORTAL, s.studentId);
    if (m.ok) setModes(m.modes); else modesAt = 0;
  }, []);

  const refresh = useCallback(async (trigger: RefreshTrigger = 'battle') => {
    if (!isPortalConfigured || !getStudent()) return;
    const modesRead = trigger === 'map' || trigger === 'study' ? Promise.resolve() : readModes(false);
    const status = (async () => {
      // 単元の記録を 送ったあとで 読むときは、送り終わってから
      if ((trigger === 'dojo' || trigger === 'map') && await dojoSendSettled()) refresher.progress();
      if (trigger === 'study') {
        await Promise.race([syncLearningNow(), new Promise<void>((r) => setTimeout(r, STUDY_SEND_WAIT_MS))]);
        refresher.progress();
      }
      await refresher.request(trigger);
    })();
    await Promise.all([modesRead, status]);
  }, [refresher, readModes]);

  // 名乗りが決まった・変わったときは かならず読む
  useEffect(() => {
    modesAt = 0;
    refresher.reset();
    if (!isPortalConfigured || !getStudent()) { setStatus(null); setModes({}); useLevelCaps.getState().setShards(null); return; }
    setStatus(null);
    refresher.progress();   // 単元アプリで がんばった 直後に 開いたかもしれない
    void refresher.request('start');
    void readModes(true);
  }, [refresher, readModes, student?.studentId]);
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
      refresher.progress();   // ほかの画面で 単元の記録が ふえたかもしれない（2分すぎた あとの 読みは 全部にする）
      if (hiddenAt && Date.now() - hiddenAt < VISIBLE_MIN_AWAY_MS) return;
      void refresh('visible');
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [refresher, refresh]);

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
  unitsRef.current = units;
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
    // 町のスタミナも変わるので読みなおす（スタミナと町だけの 軽い読み。バトルは 待たない）
    if (r.ok) { void refresher.request('battle', { force: true }); return { ok: true }; }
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
  }, [refresher, status]);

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
