/**
 * App.tsx - BattleMath Online v3.0
 *
 * 統合機能:
 *  - 学級ポータル（名乗り・記録・セーブ・スタミナ。services/portal.ts）
 *  - 3Dアドベンチャー「ナンバーランド」(モンスター収集+算数バトル)
 *  - スピードデュエル（CPU）・モンスター対戦・クラス対戦（Supabase。services/duel.ts）
 *  - DDA (Dynamic Difficulty Adjustment)            [エビデンスB: ゲームAI適応設計]
 */
import React, { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react';
import type { GameState, BattleFormat, StudentProfile } from './types';
import {
  THEME_CONFIGS, DEFAULT_SCHOOL_YEAR, getCurrentSchoolYear,
  SCHOOL_NAME, TARGET_GRADE,
} from './constants';
import MainMenu from './components/MainMenu';
import LevelUpModal from './components/LevelUpModal';
import GravityBackground from './components/GravityBackground';
import PortalLoginScreen from './components/PortalLoginScreen';
import PortalStatusBar from './components/PortalStatusBar';
import { useSanmonPortal } from './hooks/useSanmonPortal';
import type { SanmonModeKey } from 'learning-app-kit/sanmon';
import { syncLearningToPortal, pushSave, pullSaveIfNewer, requestSaveCheckpoint } from './services/portal';
import BadgeNotification from './components/BadgeNotification';
import { checkAnswer } from './utils/answerChecker';
import { recordProblemLog, setLearningLogListener, setProblemLogHook, type TestBests } from './services/learningLogService';
import { WEAK_BONUS, expPerCorrect } from './data/adventure/growth';
import { isDemo } from './services/saveProfile';
import { recordTrialAnswer } from './services/trialLedger';
import { toDuelMon, type DuelMon } from './data/partyDuel';
import { rentalMonsters } from './data/adventure/starters';
import { getEquippedBackground, setEquippedBackground, badgeRatio, isBackgroundUnlocked, type BackgroundId } from './utils/backgroundUnlock';
import BackgroundFX from './components/BackgroundFX';
import {
  SPEED_DUEL_TIME_LIMIT_SEC, SPEED_DUEL_COUNTDOWN_MS, SPEED_CPU,
  speedCpuAccuracy, SPEED_DUEL_REWARDS, CLASS_DUEL_MP_PER_CORRECT,
} from './constants/gameBalance';
import { addIncorrectToSrs, getDueCount } from './services/spacedRepetitionService';
import { markStudied, isWeakNow } from './services/dueState';
import DueBridge from './components/DueBridge';
import { recordAttempt, getCategoryWeights } from './services/weaknessAnalysisService';
import type { BattleType, Problem, SpeedProblem } from './types';
import { useAdventureStore } from './store/adventureStore';
import { getMonster } from './data/adventure/monsters';
import { shuffleDeck } from './utils/shuffle';
import { useProgressionStore, expForNextLevel, takeShopRefundNotice } from './store/progressionStore';
import { notifyRewards, setRewardToastListener } from './services/rewardToast';

// 3Dアドベンチャーは three.js を含み重いので、選ばれたときだけ読みこむ
// (練習モードしか使わない児童の初期読み込みを遅くしないため)
const AdventureMode = lazy(() => import('./components/adventure/AdventureMode'));
// 練習・ふくしゅう・本番テスト・きろく・スピード・モンスター対戦の準備・弱点分析・アイテム・新年度は、開いたときだけ読みこむ
// （はじめの画面に要らないので、起動で読む量をへらす。2026-12-14。問題のデータ約3,300問も ここに入る）
const PracticeMode = lazy(() => import('./components/PracticeMode'));
const ReviewMode = lazy(() => import('./components/ReviewMode'));
const MockTestMode = lazy(() => import('./components/MockTestMode'));
const LearningLogScreen = lazy(() => import('./components/LearningLogScreen'));
const SpeedDuelSetup = lazy(() => import('./components/SpeedDuelSetup'));
const SpeedDuelBoard = lazy(() => import('./components/SpeedDuelBoard'));
const MonsterDuelSetup = lazy(() => import('./components/MonsterDuelSetup'));
const WeaknessPanel = lazy(() => import('./components/WeaknessPanel'));
const ItemShop = lazy(() => import('./components/ItemShop'));
const NewYearPrompt = lazy(() => import('./components/NewYearPrompt'));
// スピードデュエルの問題づくりに要る データ（全問題）。準備画面を開いたときに先読みする
const loadCardDefinitions = () => import('./data/cardDefinitions');
const loadProblemData = () => import('./data');
// クラス対戦（Supabase のリアルタイム合図を使う）。開いたときだけ読み込む
const loadClassDuel = () => import('./components/duel/ClassDuel');
const loadCpuPartyDuel = () => import('./components/duel/CpuPartyDuel');
const ClassDuel = lazy(loadClassDuel);
const CpuPartyDuel = lazy(loadCpuPartyDuel);

// 採点は utils/answerChecker.ts に一本化（3Dバトル・スピード対戦・練習モード共通）

// シャッフルは utils/shuffle.ts (Fisher-Yates)、進捗・ゲーミフィケーション状態は
// store/progressionStore.ts (Zustand) に一本化

/** 画面（練習・テストなど）の読み込み中に出す表示 */
const ScreenLoading: React.FC = () => (
  <div className="fixed inset-0 z-30 flex items-center justify-center">
    <p className="text-lg font-bold text-gray-300 animate-pulse">よみこみちゅう…</p>
  </div>
);

/** 3Dアドベンチャーの読み込み中に出す画面 */
const AdventureLoading: React.FC = () => (
  <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-gradient-to-b from-sky-300 to-emerald-100">
    <div className="text-6xl animate-bounce">🗺</div>
    <p className="mt-4 text-2xl font-black text-slate-700">ナンバーランドへ しゅっぱつ…</p>
  </div>
);

// ============================
// App Component
// ============================
const App: React.FC = () => {
  const [showSplash, setShowSplash] = useState(true);

  // --- Student Profile (学年・組・番号) ---
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(() => {
    try {
      const s = localStorage.getItem('battleMathStudentProfile');
      if (!s) return null;
      const sp = JSON.parse(s);
      // 自校のみの簡易プロファイル: 学校名と学年を固定値にそろえる
      if (sp && (!sp.school || sp.grade !== TARGET_GRADE)) {
        sp.school = SCHOOL_NAME;
        sp.grade = TARGET_GRADE;
        sp.displayLabel = `${TARGET_GRADE}年${sp.classNum}組${sp.number}番`;
      }
      // 既存プロフィールに schoolYear がない場合はデフォルト設定
      if (sp && !sp.schoolYear) {
        sp.schoolYear = DEFAULT_SCHOOL_YEAR;
      }
      localStorage.setItem('battleMathStudentProfile', JSON.stringify(sp));
      return sp;
    } catch { return null; }
  });

  // --- New Year Prompt ---
  const [showNewYearPrompt, setShowNewYearPrompt] = useState(false);
  const newYearCheckedRef = useRef(false);

  // --- Game State ---
  const [gameState, setGameState] = useState<GameState>('login_screen');

  // --- Player Progression & ゲーミフィケーション (Zustand store) ---
  // localStorage 永続化はストア内で行う
  const {
    mathPoints, playerLevel, playerExp, userLevelStats,
    levelUpInfo, setLevelUpInfo, pendingBadge, setPendingBadge,
    loginStreak, totalWins, totalCorrectAnswers, chainCount, setChainCount,
    earnedBadgeIds, ownedShopItems, equippedTitle, setEquippedTitle,
    equippedTheme, setEquippedTheme, earnedTitleIds, hintTokens,
    tutorialDone, setTutorialDone,
    earnBadge, handleQuestProgress, checkTitleConditions,
    onCorrectAnswerEvent: recordAnswerOutcome,
    addBoostedMp, addCpuBattleMp, addExp, handleShopPurchase,
    checkCategoryMasterBadges, recordSolveTime,
    addMathPoints, incrementTotalWins,
  } = useProgressionStore();

  // --- Battle State ---
  const [battleFormat, setBattleFormat] = useState<BattleFormat>('master_duel');

  // --- Speed Duel State ---
  const [battleType, setBattleType] = useState<BattleType>('speed_duel');
  const [speedCategories, setSpeedCategories] = useState<string[]>([]);

  /** クラス対戦に つれていくモンスターと形式 */
  const [classDuel, setClassDuel] = useState<{ uids: string[]; size: number } | null>(null);
  // 対戦の準備画面を開いたら、対戦画面のプログラムを 先に 読みこんでおく
  // （遅い Wi‑Fi で「たいせん」を押してから 始まるまでの 待ちを へらす。2026-11-19。セーブの先送りは 2026-12-29 に やめた：レベルは 直接わたす）
  useEffect(() => {
    if (gameState !== 'monster_duel_setup') return;
    void loadClassDuel().catch(() => {});
    void loadCpuPartyDuel().catch(() => {});
  }, [gameState]);
  // スピードデュエルの準備画面を開いたら、問題づくりに要るデータを先に読みこむ（「はじめる」を押してから待たないように）
  useEffect(() => {
    if (gameState !== 'speed_duel_setup') return;
    void loadCardDefinitions().catch(() => {});
    void loadProblemData().catch(() => {});
  }, [gameState]);
  /** モンスター対戦（コンピュータ）のパーティ */
  const [cpuParty, setCpuParty] = useState<DuelMon[] | null>(null);
  const [speedProblems, setSpeedProblems] = useState<SpeedProblem[]>([]);
  const [speedRound, setSpeedRound] = useState(1);
  const [speedTotalRounds, setSpeedTotalRounds] = useState(5);
  const [speedPlayerScore, setSpeedPlayerScore] = useState(0);
  const [speedOpponentScore, setSpeedOpponentScore] = useState(0);
  const [speedPhase, setSpeedPhase] = useState<'countdown' | 'answering' | 'round_result' | 'match_over'>('countdown');
  const [speedRoundWinner, setSpeedRoundWinner] = useState<'player' | 'opponent' | 'draw' | null>(null);
  const [speedPlayerAnswered, setSpeedPlayerAnswered] = useState(false);
  const [speedOpponentAnswered, setSpeedOpponentAnswered] = useState(false);
  const [speedTimeLeft, setSpeedTimeLeft] = useState(30);
  const [speedGameResult, setSpeedGameResult] = useState<'win' | 'lose' | 'draw' | null>(null);
  const speedTimerRef = useRef<NodeJS.Timeout | null>(null);
  const speedCpuTimerRef = useRef<NodeJS.Timeout | null>(null);

  const gameStateRef = useRef<GameState>(gameState);
  const speedPhaseRef = useRef(speedPhase);
  const battleTypeRef = useRef<BattleType>(battleType);

  // --- 学級ポータル（名乗り・町の解放・スタミナ・記録・セーブデータ） ---
  // 町（ぼうけん・スピードデュエル）は、単元アプリで がんばると開く（learning-app-kit/sanmon）。
  // れんしゅう・ふくしゅう・本番テストは 学習そのものなので、町が開いていなくても使える。
  const portal = useSanmonPortal();
  const requestBattle = portal.spendForBattle;
  // 先生が PRISM で閉じたモード（学級ごと）。メニューのボタンを押せない形にし、開くときにも止める
  // 平日モード（PRISM で学級ごと。月〜金の授業の時間はゲームのモードを閉じる）もここに入る。サーバの時計で決まる
  const modeKeyOf = (mode: GameState): SanmonModeKey | null => {
    switch (mode) {
      case 'adventure': return 'adventure';
      case 'speed_duel_setup': return 'speed';
      case 'monster_duel_setup': return portal.modeOpen('monster') ? 'class_duel' : 'monster';
      case 'practice_mode': return 'practice';
      case 'review_mode': return 'review';
      case 'mock_test': return 'mock_test';
      default: return null;
    }
  };
  const isModeClosed = useCallback((mode: GameState): boolean => {
    if (mode === 'monster_duel_setup') return !portal.modeOpen('monster') && !portal.modeOpen('class_duel');
    const k = modeKeyOf(mode);
    return !!k && !portal.modeOpen(k);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portal]);
  /** メニューのボタンに出す 🔒 の文（開いていれば null） */
  const modeLockLabel = useCallback((mode: GameState): string | null => {
    if (!isModeClosed(mode)) return null;
    const k = modeKeyOf(mode);
    return k ? portal.modeLockShort(k) : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portal, isModeClosed]);
  const [portalNotice, setPortalNotice] = useState<string | null>(null);
  // ゲームの中にいるあいだに モードが閉じたら（平日モードの時間になった・先生が PRISM で閉じた）、すぐメニューにもどす（2026-11-09 先生と決めた）。
  // モードは useSanmonPortal が 2分ごと・タブにもどったときに読みなおすので、新しい通信は増えない。
  // 学習（れんしゅう・ふくしゅう・本番テスト）は とちゅうで切らない（メニューで止まる）。
  const playingModeKey = (s: GameState): SanmonModeKey | null => {
    switch (s) {
      case 'adventure': return 'adventure';
      case 'speed_duel_setup': return 'speed';
      case 'speed_duel': return battleType === 'monster_duel' ? 'monster' : 'speed';
      case 'party_cpu': return 'monster';
      case 'class_duel': return 'class_duel';
      default: return null;
    }
  };
  useEffect(() => {
    const k = playingModeKey(gameState);
    const closed = gameState === 'monster_duel_setup'
      ? !portal.modeOpen('monster') && !portal.modeOpen('class_duel')
      : !!k && !portal.modeOpen(k);
    if (!closed) return;
    const key = k ?? 'monster';
    setPortalNotice(portal.modeLock(key) ?? 'このモードは、いまは つかえないよ');
    setGameState('main_menu');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState, battleType, portal]);
  /** モンスターが育ったときの小さなお知らせ（れんしゅう・ふくしゅう・対戦） */
  const [growthToast, setGrowthToast] = useState<string | null>(null);
  useEffect(() => {
    if (!growthToast) return;
    const t = setTimeout(() => setGrowthToast(null), 2800);
    return () => clearTimeout(t);
  }, [growthToast]);
  /** 学習でもらったアイテム・コインのお知らせ（services/rewardToast） */
  const [rewardToast, setRewardToast] = useState<string | null>(null);
  useEffect(() => {
    setRewardToastListener((m) => setRewardToast(m.join('　')));
    return () => setRewardToastListener(null);
  }, []);
  useEffect(() => {
    if (!rewardToast) return;
    const t = setTimeout(() => setRewardToast(null), 3500);
    return () => clearTimeout(t);
  }, [rewardToast]);
  // 販売をやめた商品を買っていた子には、返したMPを1回だけ知らせる
  useEffect(() => {
    const n = takeShopRefundNotice();
    if (n > 0) setPortalNotice(`お店で 売るのを やめた アイテムの ぶん、${n.toLocaleString()} MPを かえしたよ`);
  }, []);
  // れんしゅう・ふくしゅう・対戦・テストで正解したら、その問題のモンスターが育つ（ぼうけんは バトルの画面が育てる）
  useEffect(() => {
    const cappedShown = new Set<string>();
    setProblemLogHook((e) => {
      // わすれかけ：答えた項目は「おもいだした」（サーバの次の日が進む。名乗っている子だけ。services/dueState.ts）
      markStudied(e.subTopic);
      // おためし・体験：れんしゅう・ふくしゅうの答えを端末の台帳に数える（町の解放・スタミナ。サーバには送らない。学級の子は すぐ返る。services/trialLedger.ts）
      const t = recordTrialAnswer(e.mode, e.subTopic, e.correct);
      if (t?.opened.length) setPortalNotice(`${t.opened.join('・')} の 町が ひらいたよ！ その町の スタミナを 20 もらったよ（ぼうけんで つかえるよ）`);
      // ガチャコイン（きょう はじめての正解・はじめての熟達）。ふくしゅう・ミックスれんしゅうは、それぞれの画面が数える
      if (e.correct && e.mode !== 'review') notifyRewards(useAdventureStore.getState().rewardForCorrect('other', e.subTopic));
      if (!e.correct || e.mode === 'battle') return;
      const store = useAdventureStore.getState();
      const def = store.save.owned.map((o) => getMonster(o.defId)).find((m) => m?.subtopic === e.subTopic);
      if (!def) return;
      // 苦手ボーナス（前に まちがえた項目の正解は 1.5倍）
      const results = store.growBySubtopic(e.subTopic, 1, Math.round(expPerCorrect(def.difficulty) * (isWeakNow(e.subTopic) ? WEAK_BONUS : 1)));
      const up = results.find((r) => r.leveled);
      const capped = results.find((r) => r.capped && r.source);
      if (up) setGrowthToast(`${getMonster(up.defId)?.name ?? ''} が Lv.${up.newLevel} に なった！`);
      else if (capped && !cappedShown.has(capped.defId)) {
        cappedShown.add(capped.defId);
        setGrowthToast(`${def.name} は レベルの じょうげん（単元アプリで かけらを あつめよう）`);
      }
    });
    return () => setProblemLogHook(null);
  }, []);
  useEffect(() => {
    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    setLearningLogListener(() => {
      syncLearningToPortal();
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { void pushSave(); }, 10000);
    });
    syncLearningToPortal(500);
    // 画面にもどったときは、先にサーバのセーブを見る（2026-11-12 バグ直し）。
    // iPad では Chrome で開いたときと ホーム画面から開いたときで セーブの置き場所が別。開いたまま別の方で遊んでから もどると、
    // 古いセーブのまま遊べてしまい、そのセーブをサーバへ送って 新しい進み具合（レベル）を上書きしていた。
    // サーバの方が新しければ 取りこんで読みなおす。新しくなければ ふつうに続ける。
    const onHide = () => {
      if (document.hidden) { syncLearningToPortal(0); void pushSave({ force: true }); return; }
      void pullSaveIfNewer().then((pulled) => { if (pulled) window.location.reload(); });
    };
    document.addEventListener('visibilitychange', onHide);
    // 保険：1分ごとに見まわる（前に送ってから5分たっていて 中身が変わっていれば送る。区切りの送信は下の subscribe）
    const iv = setInterval(() => { void pushSave(); }, 60000);
    // セーブの区切り：つかまえた・町の移動・バッジ・伝説・進化（バトルのおわりは AdventureMode が呼ぶ）。前に送ってから2分あける
    const mark = (s: ReturnType<typeof useAdventureStore.getState>['save']) => `${s.townId}|${s.owned.length}|${s.badges.length}|${s.legends.length}|${s.evolved.length}|${s.champion ? 1 : 0}`;
    let lastMark = mark(useAdventureStore.getState().save);
    const unsub = useAdventureStore.subscribe((st) => {
      const m = mark(st.save);
      if (m !== lastMark) { lastMark = m; requestSaveCheckpoint(); }
    });
    return () => { setLearningLogListener(null); document.removeEventListener('visibilitychange', onHide); clearInterval(iv); unsub(); if (saveTimer) clearTimeout(saveTimer); };
  }, []);
  // 名乗りが決まったら：別の端末で遊んだ続きがあれば取りこむ（取りこんだら読みなおす）。たまっていた記録も送る
  useEffect(() => {
    if (!portal.student) return;
    void pullSaveIfNewer().then((pulled) => { if (pulled) window.location.reload(); else void pushSave({ force: true }); });
    syncLearningToPortal(500);
  }, [portal.student?.studentId]);

  // --- 特別な背景(バッジ獲得率で解放。wari-hissann3 から移植) ---
  const [equippedBackground, setEquippedBackgroundState] = useState<BackgroundId>(() => getEquippedBackground());
  const handleEquipBackground = useCallback((id: BackgroundId) => {
    setEquippedBackground(id);
    setEquippedBackgroundState(id);
  }, []);
  // バッジが減る運用はないが、獲得率を下回る背景を装備していたら外す(整合性ガード)
  useEffect(() => {
    const ratio = badgeRatio(earnedBadgeIds);
    if (!isBackgroundUnlocked(equippedBackground, ratio)) {
      handleEquipBackground('default');
    }
  }, [earnedBadgeIds, equippedBackground, handleEquipBackground]);

  // --- 本番テスト完了時: バッジ判定 ---
  const handleTestFinished = useCallback((bests: TestBests, detail: { omoteScore: number; uraScore: number; total: number }) => {
    void detail;
    if (bests.bestOmote >= 50) earnBadge('test_omote_50');
    if (bests.bestOmote >= 75) earnBadge('test_omote_75');
    if (bests.bestOmote >= 90) earnBadge('test_omote_90');
    if (bests.bestOmote >= 100) earnBadge('test_omote_100');
    if (bests.bestUra >= 25) earnBadge('test_ura_25');
    if (bests.bestUra >= 40) earnBadge('test_ura_40');
    if (bests.bestUra >= 50) earnBadge('test_ura_50');
    if (bests.bestTotal >= 100) earnBadge('test_total_100');
    if (bests.bestTotal >= 140) earnBadge('test_total_140');
    if (bests.bestTotal >= 150) earnBadge('test_total_150');
    if (bests.perfectCounts.omote >= 3) earnBadge('test_omote_perfect_3');
    if (bests.perfectCounts.ura >= 3) earnBadge('test_ura_perfect_3');
    if (bests.perfectCounts.total >= 3) earnBadge('test_total_perfect_3');
    checkTitleConditions();
  }, [earnBadge, checkTitleConditions]);

  // --- バトル中の一時 UI State (ストア外) ---
  // パネル表示
  const [showWeaknessPanel, setShowWeaknessPanel] = useState(false);
  const [showItemShop, setShowItemShop] = useState(false);

  // Sync refs
  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);
  useEffect(() => { speedPhaseRef.current = speedPhase; }, [speedPhase]);
  useEffect(() => { battleTypeRef.current = battleType; }, [battleType]);

  // localStorage 永続化は store/progressionStore.ts の subscribe で実施
  // (studentProfile は各セット箇所で直接書き込み)


  // Splash screen timer (minimum 2 seconds)
  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 2000);
    return () => clearTimeout(timer);
  }, []);

  // ============================
  // 正解イベント統合処理 (バッジ・クエスト等はストア側で実施)
  // ここでは正解ヒント表示のみ App 側で扱う
  // ============================
  const onCorrectAnswerEvent = useCallback((isCorrect: boolean, _correctAnswer: string) => {
    recordAnswerOutcome(isCorrect);
  }, [recordAnswerOutcome]);

  // ログインストリークバッジ
  useEffect(() => {
    if (loginStreak >= 3) earnBadge('streak_3');
    if (loginStreak >= 7) earnBadge('streak_7');
    if (loginStreak >= 14) earnBadge('streak_14');
    if (loginStreak >= 30) earnBadge('streak_30');
    // ログインストリーク称号チェック
    checkTitleConditions();
  }, [loginStreak, earnBadge, checkTitleConditions, totalCorrectAnswers, totalWins, playerLevel, earnedBadgeIds]);


  const handleStudentProfileSet = useCallback(async (profile: StudentProfile) => {
    setStudentProfile(profile);
    localStorage.setItem('battleMathStudentProfile', JSON.stringify(profile));
  }, []);

  // 新年度チェック（studentProfile が初めてセットされた時に1回のみ）
  useEffect(() => {
    if (!studentProfile || newYearCheckedRef.current) return;
    newYearCheckedRef.current = true;

    const currentSchoolYear = getCurrentSchoolYear();
    if ((studentProfile.schoolYear ?? DEFAULT_SCHOOL_YEAR) < currentSchoolYear) {
      const lastSkipped = parseInt(localStorage.getItem('beng_newYearSkippedAt') || '0', 10);
      const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
      if (!lastSkipped || Date.now() - lastSkipped > threeDaysMs) {
        setShowNewYearPrompt(true);
      }
    }
  }, [studentProfile]);

  // 新年度更新確定ハンドラー
  const handleNewYearConfirm = async (updated: StudentProfile) => {
    setShowNewYearPrompt(false);
    localStorage.removeItem('beng_newYearSkippedAt');
    await handleStudentProfileSet(updated);
  };

  // 新年度スキップハンドラー（3日後に再表示）
  const handleNewYearSkip = () => {
    localStorage.setItem('beng_newYearSkippedAt', String(Date.now()));
    setShowNewYearPrompt(false);
  };

  const handleGuestPlay = () => {
    setGameState('main_menu');
  };

  const generateSpeedProblems = useCallback(async (subtopics: string[], count: number): Promise<SpeedProblem[]> => {
    // 全問題のデータは重いので、スピードデュエルを始めるときに読みこむ（準備画面を開いたときに先読みする）
    const [{ CARD_DEFINITIONS }, { APP_ROUND_SUBTOPICS, isAppRoundProblem }] = await Promise.all([loadCardDefinitions(), loadProblemData()]);
    // Support both subtopic names (granular) and main category names (legacy)
    const subtopicSet = new Set(subtopics);
    // アプリと同じ答え方の問題があるサブトピックは それだけを出す（ぼうけんと同じ battleProblems の決まり）
    const eligible = CARD_DEFINITIONS.filter(c => (subtopicSet.has(c.category) || subtopicSet.has(c.mainCategory))
      && (!APP_ROUND_SUBTOPICS.has(c.category) || isAppRoundProblem(c.problem)));
    const shuffled = shuffleDeck(eligible);
    // 単元・難易度を保持（弱点分析/SRS記録・CPUのDDAに使用）
    return shuffled.slice(0, Math.min(count, shuffled.length))
      .map(c => ({ ...c.problem, category: c.category, difficulty: c.difficulty }));
  }, []);

  const getSpeedTotalRounds = useCallback((format: BattleFormat): number => {
    if (format === 'best_of_3') return 3;
    if (format === 'best_of_5') return 5;
    if (format === 'best_of_7') return 7;
    return 10; // master_duel
  }, []);

  const getSpeedRequiredWins = useCallback((format: BattleFormat): number => {
    if (format === 'best_of_3') return 2;
    if (format === 'best_of_5') return 3;
    if (format === 'best_of_7') return 4;
    return 0; // master_duel: most wins after all rounds
  }, []);

  const startSpeedDuel = useCallback(async (categories: string[], format: BattleFormat, bType: BattleType = 'speed_duel') => {
    setBattleType(bType);
    setSpeedCategories(categories);
    setBattleFormat(format);

    // generate problems and start
    const total = getSpeedTotalRounds(format);
    let problems: SpeedProblem[];
    try {
      problems = await generateSpeedProblems(categories, total);
    } catch {
      setPortalNotice('もんだいを よみこめなかったよ。つうしんを たしかめて、もういちど ためしてね');
      return;
    }
    setSpeedProblems(problems);
    setSpeedTotalRounds(total);
    setSpeedRound(1);
    setSpeedPlayerScore(0);
    setSpeedOpponentScore(0);
    setSpeedPlayerAnswered(false);
    setSpeedOpponentAnswered(false);
    setSpeedRoundWinner(null);
    setSpeedGameResult(null);
    speedRewardGrantedRef.current = false;
    setSpeedPhase('countdown');
    setGameState('speed_duel');

    // Countdown then start
    setTimeout(() => {
      setSpeedPhase('answering');
      setSpeedTimeLeft(SPEED_DUEL_TIME_LIMIT_SEC);
    }, 1500);
  }, [generateSpeedProblems, getSpeedTotalRounds]);

  // Speed Duel timer
  useEffect(() => {
    if (gameState !== 'speed_duel' || speedPhase !== 'answering') return;
    speedTimerRef.current = setInterval(() => {
      setSpeedTimeLeft(prev => {
        if (prev <= 1) {
          // Time's up - resolve round
          clearInterval(speedTimerRef.current!);
          if (speedCpuTimerRef.current) clearTimeout(speedCpuTimerRef.current);
          setSpeedPhase('round_result');
          if (!speedPlayerAnswered && !speedOpponentAnswered) {
            setSpeedRoundWinner('draw');
          } else if (speedPlayerAnswered && !speedOpponentAnswered) {
            // Player already answered (might be correct or wrong, handled in answer handler)
          } else if (!speedPlayerAnswered && speedOpponentAnswered) {
            // CPU already answered correctly
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (speedTimerRef.current) clearInterval(speedTimerRef.current); };
  }, [gameState, speedPhase, speedRound]);

  // Speed Duel CPU answer — DDA (動的難易度調整)
  // プレイヤー自身の難易度別平均解答時間を基準にCPUの速度・正答率を決める
  // (詳細は constants/gameBalance.ts を参照)
  useEffect(() => {
    if (gameState !== 'speed_duel' || speedPhase !== 'answering') return;
    const problem = speedProblems[speedRound - 1];
    if (!problem) return;
    const difficulty = problem.difficulty || 3;
    const stats = userLevelStats[difficulty];
    const baseTime = stats && stats.count >= SPEED_CPU.MIN_SAMPLE_COUNT
      ? stats.avgTime
      : difficulty * SPEED_CPU.FALLBACK_MS_PER_DIFFICULTY;
    const jitter = SPEED_CPU.DELAY_JITTER_MIN
      + Math.random() * (SPEED_CPU.DELAY_JITTER_MAX - SPEED_CPU.DELAY_JITTER_MIN);
    const baseDelay = Math.max(SPEED_CPU.MIN_DELAY_MS, Math.min(SPEED_CPU.MAX_DELAY_MS, baseTime * jitter));
    speedCpuTimerRef.current = setTimeout(() => {
      // クロージャのspeedPhaseは古い値のため、refで現在のフェーズを判定する
      if (speedPhaseRef.current !== 'answering') return;
      setSpeedOpponentAnswered(true);
      const cpuCorrect = Math.random() < speedCpuAccuracy(difficulty);
      if (cpuCorrect && !speedPlayerAnswered) {
        // CPU wins this round
        if (speedTimerRef.current) clearInterval(speedTimerRef.current);
        setSpeedRoundWinner('opponent');
        setSpeedOpponentScore(prev => prev + 1);
        setSpeedPhase('round_result');
      }
    }, baseDelay);
    return () => { if (speedCpuTimerRef.current) clearTimeout(speedCpuTimerRef.current); };
  }, [gameState, speedPhase, speedRound, speedProblems, userLevelStats]);

  // 早押し対戦（CPU のスピードデュエル・クラス対戦）で1問答えたときの学習の記録。どちらの対戦も同じ記録にする
  const recordDuelLearning = useCallback((problem: SpeedProblem, answer: string, isCorrect: boolean) => {
    // ゲーミフィケーション統合: チェイン・バッジ・クエスト・セッション統計
    recordAnswerOutcome(isCorrect);
    // 学習記録: 弱点分析と間隔反復(SRS)はカードバトル・練習モードと同様に蓄積する
    // （旧形式PvPルームの問題には category が無いためガード）
    if (problem.category) {
      recordAttempt(problem.category, isCorrect);
      if (!isCorrect) {
        addIncorrectToSrs(
          problem.category,
          String((problem.data as any)?.question || '').slice(0, 50),
          problem.answer,
          problem.type
        );
      }
    }
    // がくしゅうのきろく: 1問ログ(きょうやった問題の即時確認用)
    recordProblemLog({
      mode: 'speed',
      subTopic: problem.category || 'スピード対戦',
      question: String((problem.data as any)?.question || ''),
      userAnswer: answer,
      correct: isCorrect,
    });
  }, [recordAnswerOutcome]);

  const handleSpeedAnswer = useCallback(async (answer: string) => {
    if (speedPhase !== 'answering' || speedPlayerAnswered) return;
    const problem = speedProblems[speedRound - 1];
    if (!problem) return;

    setSpeedPlayerAnswered(true);

    // Check correctness (カードバトルと同一の採点ロジック)
    const isCorrect = checkAnswer(answer, problem.answer, { multiple: !!(problem.data as any)?.multiple, requireForm: (problem.data as any)?.requireForm });

    recordDuelLearning(problem, answer, isCorrect);

    // resolve locally
    if (isCorrect) {
      if (speedTimerRef.current) clearInterval(speedTimerRef.current);
      if (speedCpuTimerRef.current) clearTimeout(speedCpuTimerRef.current);
      setSpeedRoundWinner('player');
      setSpeedPlayerScore(prev => prev + 1);
      setSpeedPhase('round_result');
    }
    // If wrong, player can't retry - wait for CPU or timeout
  }, [speedPhase, speedPlayerAnswered, speedProblems, speedRound, recordDuelLearning]);

  const handleSpeedNextRound = useCallback(() => {
    const required = getSpeedRequiredWins(battleFormat);

    // Check if match is over (スコアは回答時点で加算済み)
    if (required > 0) {
      // best-of-N: check if either player reached required wins
      if (speedPlayerScore >= required || speedOpponentScore >= required) {
        const result = speedPlayerScore >= required ? 'win' : 'lose';
        setSpeedGameResult(result);
        setSpeedPhase('match_over');
        return;
      }
    }

    // Check if all rounds played (master_duel or remaining rounds exhausted)
    if (speedRound >= speedTotalRounds) {
      const result = speedPlayerScore > speedOpponentScore ? 'win'
        : speedPlayerScore < speedOpponentScore ? 'lose' : 'draw';
      setSpeedGameResult(result);
      setSpeedPhase('match_over');
      return;
    }

    // Next round
    setSpeedRound(prev => prev + 1);
    setSpeedPlayerAnswered(false);
    setSpeedOpponentAnswered(false);
    setSpeedRoundWinner(null);
    setSpeedPhase('countdown');
    setTimeout(() => {
      setSpeedPhase('answering');
      setSpeedTimeLeft(SPEED_DUEL_TIME_LIMIT_SEC);
    }, SPEED_DUEL_COUNTDOWN_MS);
  }, [battleFormat, speedPlayerScore, speedOpponentScore, speedRound, speedTotalRounds, getSpeedRequiredWins]);

  // ============================
  // スピード対戦の対戦報酬（マッチ終了時に1回だけ付与）
  // 旧実装ではスピード対戦に報酬がなく、報酬ループから漏れていた
  // ============================
  const speedRewardGrantedRef = useRef(false);
  useEffect(() => {
    if (speedPhase !== 'match_over' || !speedGameResult) return;
    if (speedRewardGrantedRef.current) return;
    speedRewardGrantedRef.current = true;
    const reward = SPEED_DUEL_REWARDS[speedGameResult];
    addExp(reward.exp);
    // CPU戦は1日の獲得上限あり(荒稼ぎ防止)
    if (reward.mp > 0) addCpuBattleMp(reward.mp);
    if (speedGameResult === 'win') incrementTotalWins();
  }, [speedPhase, speedGameResult, addExp, addCpuBattleMp, incrementTotalWins]);

  // クラス対戦のごほうび（対戦が終わったとき1回だけ）。勝ち負けのごほうび＋せいかい1問ごとの MP（負けても もらえる）
  const finishClassDuel = useCallback((result: 'win' | 'lose' | 'draw', myCorrect: number) => {
    const reward = SPEED_DUEL_REWARDS[result];
    addExp(reward.exp);
    const mp = reward.mp + myCorrect * CLASS_DUEL_MP_PER_CORRECT;
    if (mp > 0) addBoostedMp(mp);
    if (result === 'win') incrementTotalWins();
    handleQuestProgress('pvp_match');
  }, [addExp, addBoostedMp, incrementTotalWins, handleQuestProgress]);

  // モンスター対戦（コンピュータ）のごほうび。CPU 戦なので MP は1日の上限つき（荒稼ぎ防止）・クエストは数えない
  const finishCpuPartyDuel = useCallback((result: 'win' | 'lose' | 'draw') => {
    const reward = SPEED_DUEL_REWARDS[result];
    addExp(reward.exp);
    if (reward.mp > 0) addCpuBattleMp(reward.mp);
    if (result === 'win') incrementTotalWins();
  }, [addExp, addCpuBattleMp, incrementTotalWins]);

  // ============================
  // Render
  // ============================
  if (showSplash) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-gray-950">
        <div className="text-center animate-[fadeIn_1.5s_ease-in-out]">
          <p className="text-lg text-gray-400 font-mono tracking-[0.3em] opacity-80">
            presented by
          </p>
          <p className="text-2xl text-white font-bold font-mono tracking-[0.2em] mt-2">
            onokomachi
          </p>
        </div>
        <style>{`
          @keyframes fadeIn {
            0% { opacity: 0; transform: translateY(8px); }
            100% { opacity: 1; transform: translateY(0); }
          }
        `}</style>
      </div>
    );
  }

  const renderContent = () => {
    switch (gameState) {
      case 'login_screen':
        return (
          <PortalLoginScreen portal={portal} onStart={handleGuestPlay} />
        );

      case 'main_menu':
        return (
          <>
          <PortalStatusBar portal={portal} />
          <MainMenu
            onSelectMode={mode => {
              if (isModeClosed(mode)) {
                const k = modeKeyOf(mode);
                setPortalNotice((k && portal.modeLock(k)) ?? 'このモードは、先生が まだ ひらいていないよ');
                if (k) portal.reportLock(k);
                return;
              }
              setGameState(mode);
            }}
            isModeClosed={isModeClosed}
            modeLockLabel={modeLockLabel}
            playerLevel={playerLevel}
            playerExp={playerExp}
            expForNextLevel={expForNextLevel(playerLevel)}
            srsReviewCount={getDueCount()}
            studentId={portal.student?.studentId ?? null}
            lockedUnits={portal.lockedUnitNames}
            appMastery={portal.appMastery}
            onOpenWeakness={() => setShowWeaknessPanel(true)}
            onOpenItemShop={() => setShowItemShop(true)}
          />
          </>
        );

      case 'adventure':
        return (
          <Suspense fallback={<AdventureLoading />}>
          <AdventureMode
            onExit={() => { void portal.refresh(); setGameState('main_menu'); }}
            lockedUnits={portal.lockedUnitNames}
            unitProgress={portal.units}
            appMastery={portal.appMastery}
            onRequestBattle={requestBattle}
            stamina={portal.student ? { common: portal.stamina, towns: portal.towns, costOf: portal.townCost }
              : portal.ledgerMode ? { common: 0, towns: portal.towns, costOf: portal.townCost, noCommon: true } : undefined}
            onStaminaChanged={() => { void portal.refresh('dojo'); }}
            onOpenMap={() => { void portal.refresh('map'); }}
            mathPoints={mathPoints}
            onAddMathPoints={n => addBoostedMp(n)}
            onSpendMathPoints={n => {
              if (mathPoints < n) return false;
              addMathPoints(-n);
              return true;
            }}
            defaultName={studentProfile?.displayLabel}
          />
          </Suspense>
        );

      case 'practice_mode':
        return (
          <PracticeMode
            onSessionComplete={pts => { addMathPoints(pts); void portal.refresh('study'); setGameState('main_menu'); }}
          />
        );

      case 'review_mode':
        return (
          <ReviewMode
            onExit={pts => { if (pts > 0) addMathPoints(pts); void portal.refresh('study'); setGameState('main_menu'); }}
          />
        );

      case 'mock_test':
        return (
          <MockTestMode
            onExit={() => { void portal.refresh('study'); setGameState('main_menu'); }}
            onTestFinished={handleTestFinished}
          />
        );

      case 'learning_log':
        return (
          <LearningLogScreen
            onExit={() => setGameState('main_menu')}
            equippedBackground={equippedBackground}
            onEquipBackground={handleEquipBackground}
          />
        );

      case 'speed_duel_setup':
        return (
          <SpeedDuelSetup
            onStart={(categories, format) => {
              void requestBattle('speed_duel').then((r) => {
                if (r.ok) void startSpeedDuel(categories, format, 'speed_duel');
                else setPortalNotice(r.message ?? 'スタミナが たりないよ');
              });
            }}
            onBack={() => setGameState('main_menu')}
            lockedUnits={portal.lockedUnitNames}
          />
        );

      case 'monster_duel_setup':
        return (
          <MonsterDuelSetup
            onStart={(uids, size, mode) => {
              if (mode === 'pvp') {
                // クラス対戦: いまはスタミナを使わない（サーバの _duel_cost() = 0。2026-11-19）
                setClassDuel({ uids, size });
                setGameState('class_duel');
                return;
              }
              // かりた なかま（さいしょの3体。data/adventure/starters.ts）も まぜて パーティにする
              const owned = useAdventureStore.getState().save.owned;
              const pool = [...owned, ...rentalMonsters(owned)];
              const party = uids
                .map((u) => pool.find((o) => o.uid === u))
                .map((o) => (o ? toDuelMon(o) : null))
                .filter((m): m is DuelMon => !!m);
              void requestBattle('monster_duel').then((r) => {
                if (!r.ok) { setPortalNotice(r.message ?? 'スタミナが たりないよ'); return; }
                setCpuParty(party);
                setGameState('party_cpu');
              });
            }}
            onBack={() => setGameState('main_menu')}
            pvpReady={!!portal.student}
            cpuOpen={portal.modeOpen('monster')}
            classDuelOpen={portal.modeOpen('class_duel')}
            cpuLockText={portal.modeLockShort('monster')}
            classDuelLockText={portal.modeLockShort('class_duel')}
          />
        );

      case 'class_duel':
        return portal.student && classDuel ? (
          <Suspense fallback={<AdventureLoading />}>
            <ClassDuel
              studentId={portal.student.studentId}
              myNumber={portal.student.number}
              uids={classDuel.uids}
              size={classDuel.size}
              onExit={() => { void portal.refresh(); setGameState('monster_duel_setup'); }}
              onRecord={recordDuelLearning}
              onFinish={finishClassDuel}
              onStaminaChanged={() => { void portal.refresh(); }}
            />
          </Suspense>
        ) : null;

      case 'party_cpu':
        return cpuParty ? (
          <Suspense fallback={<AdventureLoading />}>
            <CpuPartyDuel
              party={cpuParty}
              onRecord={recordDuelLearning}
              onFinish={finishCpuPartyDuel}
              onExit={() => { void portal.refresh(); setGameState('monster_duel_setup'); }}
            />
          </Suspense>
        ) : null;

      case 'speed_duel': {
        return (
          <SpeedDuelBoard
            problem={speedProblems[speedRound - 1] || null}
            playerScore={speedPlayerScore}
            opponentScore={speedOpponentScore}
            round={speedRound}
            totalRounds={speedTotalRounds}
            format={battleFormat}
            phase={speedPhase}
            onAnswer={handleSpeedAnswer}
            onNextRound={handleSpeedNextRound}
            onExit={() => {
              if (speedTimerRef.current) clearInterval(speedTimerRef.current);
              if (speedCpuTimerRef.current) clearTimeout(speedCpuTimerRef.current);
              setGameState('main_menu');
            }}
            roundWinner={speedRoundWinner}
            playerName="あなた"
            opponentName="CPU"
            isPlayerAnswered={speedPlayerAnswered}
            isOpponentAnswered={speedOpponentAnswered}
            timeLeft={speedTimeLeft}
            gameResult={speedGameResult}
          />
        );
      }

      default:
        return null;
    }
  };

  return (
    <main className="w-screen h-screen relative flex flex-col items-center justify-center font-sans">
      <GravityBackground />
      <BackgroundFX background={equippedBackground} />
      <div className="relative z-10 w-full h-full">
        {/* わすれかけ（サーバの期限。名乗っている子だけ。kit の覚え 30分・新しい通信なし） */}
        <DueBridge studentId={portal.student?.studentId ?? null} />
        <Suspense fallback={<ScreenLoading />}>{renderContent()}</Suspense>
        {levelUpInfo && <LevelUpModal {...levelUpInfo} onClose={() => setLevelUpInfo(null)} />}
        {pendingBadge && (
          <BadgeNotification
            badge={pendingBadge}
            onDismiss={() => setPendingBadge(null)}
          />
        )}
        {showWeaknessPanel && (
          <Suspense fallback={null}>
            <WeaknessPanel onClose={() => setShowWeaknessPanel(false)} />
          </Suspense>
        )}
        {showItemShop && (
          <Suspense fallback={null}>
            <ItemShop
              mathPoints={mathPoints}
              ownedItems={ownedShopItems}
              earnedTitleIds={earnedTitleIds}
              equippedTitle={equippedTitle}
              equippedTheme={equippedTheme}
              hintTokens={hintTokens}
              onPurchase={handleShopPurchase}
              onEquipTitle={setEquippedTitle}
              onEquipTheme={setEquippedTheme}
              onClose={() => setShowItemShop(false)}
            />
          </Suspense>
        )}
        {rewardToast && (
          <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[290] pointer-events-none w-[min(92vw,560px)]">
            <div className="hud-panel rounded-xl px-4 py-2 text-sm font-bold text-amber-200 border border-amber-500/40 shadow-lg text-center">{rewardToast}</div>
          </div>
        )}
        {growthToast && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[290] pointer-events-none">
            <div className="hud-panel rounded-xl px-4 py-2 text-sm font-bold text-emerald-200 border border-emerald-500/40 shadow-lg">🐾 {growthToast}</div>
          </div>
        )}
        {/* デモモード（アプリ紹介用）であることを いつも小さく出す。おわるのは はじめの画面から */}
        {isDemo() && (
          <div className="fixed top-2 left-2 z-[280] pointer-events-none rounded-lg border border-amber-400/60 bg-black/70 px-2.5 py-1 text-[10px] font-black tracking-widest text-amber-300">
            DEMO ・ きろくは おくられません
          </div>
        )}
        {/* スタミナが足りない などの お知らせ（window.alert は一部の端末で出ないので アプリ内で出す） */}
        {portalNotice && (
          <div className="fixed inset-0 z-[300] bg-black/60 flex items-center justify-center p-6" onClick={() => setPortalNotice(null)}>
            <div className="hud-panel rounded-2xl p-6 max-w-sm w-full text-center text-white" onClick={(e) => e.stopPropagation()}>
              <p className="text-3xl mb-2">⚡</p>
              <p className="font-bold leading-relaxed mb-4">{portalNotice}</p>
              <button onClick={() => setPortalNotice(null)} className="w-full btn-tactical py-3 rounded-xl font-bold">とじる</button>
            </div>
          </div>
        )}
        {showNewYearPrompt && studentProfile && (
          <Suspense fallback={null}>
            <NewYearPrompt
              profile={studentProfile}
              currentSchoolYear={getCurrentSchoolYear()}
              onConfirm={handleNewYearConfirm}
              onSkip={handleNewYearSkip}
            />
          </Suspense>
        )}
      </div>
    </main>
  );
};

export default App;
