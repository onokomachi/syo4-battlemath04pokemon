/**
 * BattleScreen.tsx — モンスターバトル。
 *
 * 「モンスターの こうげき = 算数の問題」という作りにしてある。問題に正解すると
 * こちらの こうげきが当たり、まちがえると こちらがダメージを受ける。
 *
 * 学習アプリとしていちばん大事な「まちがえたとき」の設計:
 *   ・その場でヒントが出て、もう一度だけ挑戦できる(1回で終わりにしない)
 *   ・やり直しで正解したらダメージは半分入る(直せたことをちゃんと評価する)
 *   ・まちがえた問題は自動で復習モード(SRS)に登録される
 * 問題の見た目と採点は練習モードとまったく同じものを使う(ProblemQuestionView /
 * answerChecker)ので、モードによって答え方が変わることはない。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Problem, ProblemViewRef } from '../../types';
import type { BattleSetup, BattleResultSummary, MonsterDef } from '../../data/adventure/adventureTypes';
import { battleProblems } from '../../data';
import { getMonster, getMonsterSprite, statsAtLevel, MONSTERS_BY_UNIT } from '../../data/adventure/monsters';
import { WEAK_BONUS, expPerCorrect } from '../../data/adventure/growth';
import { ELEMENTS, getTypeMatchupLabel, getTypeMultiplier } from '../../data/adventure/elements';
import { ABILITIES, ITEMS } from '../../data/adventure/adventureTypes';
import { getNpcSprite } from '../../data/adventure/people';
import {
  useAdventureStore, getPartyMonsters, monsterHp, monsterMaxHp, spriteIdFor, displayNameFor,
} from '../../store/adventureStore';
import { checkAnswer as evaluateAnswer } from '../../utils/answerChecker';
import { shuffleDeck } from '../../utils/shuffle';
import { generateSubtopicKeypadLayout } from '../../utils/keypadLayoutGenerator';
import { addIncorrectToSrs } from '../../services/spacedRepetitionService';
import { isWeakNow } from '../../services/dueState';
import { recordProblemLog } from '../../services/learningLogService';
import { recordAttempt } from '../../services/weaknessAnalysisService';
import ProblemQuestionView from '../ProblemQuestionView';
import ProblemAnswerPad from '../ProblemAnswerPad';
import ProblemResultDisplay from '../ProblemResultDisplay';
import FractionText from '../FractionText';
import { DialogueBox } from './ui/DialogueBox';
import { playBattleBgm, playLegendBgm, stopBattleBgm } from './audio/bgm';
import { playHitSfx, playWinSfx, playLevelUpSfx } from './audio/sfx';
import { champHitCap, champMaxHp } from '../../data/adventure/leagueRun';
import { TIME_LIMIT_MIN_BADGES, TIME_ATTACK_EVERY_SEC, TIME_ATTACK_RATIO, timeLimitSec } from '../../data/adventure/battleTimer';
import { abilityAtkMult, powerValue, powerLabel, powerEffect, type PowerId } from '../../data/adventure/abilities';
import { HELL_TIME_MULT, HELL_CLOCK_DIV, HELL_CLOCK_RATIO, HELL_MISS_MULT, HELL_MISS_MIN_RATIO, HELL_MIN_HITS, weakSubtopics } from '../../data/adventure/legendHell';
import { getAllMastery } from '../../services/learningLogService';
import {
  GOD_TIME_MULT, GOD_CLOCK_DIV, GOD_STAGES, GOD_APPS, godStageOf, godMaxHp, godAtk, godClockDamage, godMissDamage,
  godUnitAccuracy, makeGodDeck,
} from '../../data/adventure/legendGod';
import { prefetchAppRounds } from '../../services/appRounds';

type Phase =
  | 'intro'        // 登場のセリフ
  | 'command'      // たたかう/ボール/どうぐ/にげる
  | 'question'     // 問題に答えている
  | 'result'       // 正誤の表示
  | 'catch'        // ボールを投げている
  | 'faint'        // 相手をたおした
  | 'escape'       // 問題を使いきった（相手がにげた・勝負がつかなかった）
  | 'win'
  | 'lose';

interface Props {
  setup: BattleSetup;
  onFinish: (result: BattleResultSummary) => void;
}

/** 相手モンスターのサブトピックから問題を引く（アプリと同じ答え方の問題があれば それだけ: battleProblems）。足りなければ何周でも回す。 */
const pickProblems = (subtopics: string[], count: number): Array<Problem & { subTopic: string }> => {
  const pool = subtopics.flatMap(st =>
    battleProblems(st).map(p => ({ ...p, subTopic: st })),
  );
  if (pool.length === 0) return [];
  const out: Array<Problem & { subTopic: string }> = [];
  let bag = shuffleDeck(pool);
  while (out.length < count) {
    if (bag.length === 0) bag = shuffleDeck(pool);
    out.push(bag.pop()!);
  }
  return out;
};

const hintOf = (p: Problem | null): string | string[] | null => {
  if (!p) return null;
  const d = p.data as any;
  return d?.hint ?? null;
};

// ------------------------------------------------------------

const HpBar: React.FC<{ hp: number; max: number; label: string; level?: number; small?: boolean; caught?: boolean }> = ({
  hp, max, label, level, small, caught,
}) => {
  const pct = Math.max(0, Math.min(100, (hp / Math.max(1, max)) * 100));
  const color = pct > 50 ? 'bg-emerald-400' : pct > 20 ? 'bg-amber-400' : 'bg-rose-500';
  return (
    <div className={`rounded-2xl bg-white/95 shadow-lg border-4 border-slate-800/10 ${small ? 'px-3 py-1.5' : 'px-4 py-2.5'}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className={`font-black text-slate-800 flex items-center gap-1 ${small ? 'text-sm' : 'text-lg'}`}>
          {label}
          {caught && (
            <span
              title="すでに つかまえた モンスター"
              className={`shrink-0 rounded-full bg-emerald-100 text-emerald-700 font-black leading-none ${small ? 'text-[9px] px-1.5 py-0.5' : 'text-[10px] px-2 py-0.5'}`}
            >
              ⚪ ゲットずみ
            </span>
          )}
        </span>
        {level !== undefined && (
          <span className={`font-bold text-slate-500 ${small ? 'text-[11px]' : 'text-sm'}`}>Lv.{level}</span>
        )}
      </div>
      <div className={`mt-1 w-full ${small ? 'h-2.5' : 'h-3.5'} rounded-full bg-slate-200 overflow-hidden`}>
        <div className={`h-full ${color} transition-all duration-500 rounded-full`} style={{ width: `${pct}%` }} />
      </div>
      {!small && (
        <div className="text-right text-xs font-bold text-slate-500 mt-0.5">
          {Math.max(0, Math.round(hp))} / {max}
        </div>
      )}
    </div>
  );
};

const BattleScreen: React.FC<Props> = ({ setup, onFinish }) => {
  const save = useAdventureStore(s => s.save);
  const store = useAdventureStore();

  // バトル用の <audio> は町のBGMとは別の要素なので、ここで自分の
  // 開始/終了をそのまま面倒みてよい(町のBGM側と競合しない)。
  // 伝説(祠・野生のおためし遭遇どちらも)は専用曲を鳴らす。
  useEffect(() => {
    if (setup.kind === 'legend' || setup.kind === 'legend-wild') playLegendBgm();
    else playBattleBgm();
    return () => stopBattleBgm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- 相手 ----
  const [oppIndex, setOppIndex] = useState(0);
  const opponents = setup.opponents;
  const oppDef: MonsterDef | undefined = getMonster(opponents[oppIndex]?.defId ?? '');
  const oppLevel = opponents[oppIndex]?.level ?? 5;
  /** 伝説 HELL（祠の伝説・伝説と幻を5体 なかまにしたあと。きまりは data/adventure/legendHell.ts） */
  /** ナンバリオン GOD（祠の ナンバリオン。HELL の さらに上。きまりは data/adventure/legendGod.ts）。GOD の とき HELL は 使わない（かさねない） */
  const god = !!setup.god;
  /** ナンバーリーグの チャンピオン（HELL級。5連戦の さいご。きまりは data/adventure/leagueRun.ts） */
  const champ = setup.kind === 'champion';
  const hell = (!!setup.hell || champ) && !god;
  /** ヒント・しおり・どうぐ・おまもり・もう一度なし（HELL と GOD） */
  const strict = hell || god;
  const baseOppStats = oppDef ? statsAtLevel(oppDef, oppLevel) : { maxHp: 30, atk: 8 };
  // HELL・GOD の伝説は、手持ちで いちばん強い子でも 少なくとも 16問・30問 正解しないと たおれない HP にする
  const oppStats = useMemo(() => {
    if (!strict || !oppDef) return baseOppStats;
    const best = Math.max(8, ...getPartyMonsters(save).map(p =>
      statsAtLevel(p.def, p.owned.level).atk * abilityAtkMult(p.owned) * getTypeMultiplier(p.def.type, oppDef.type)));
    if (god) return { maxHp: godMaxHp(baseOppStats.maxHp, best, oppDef.difficulty), atk: godAtk(baseOppStats.atk) };
    if (champ) return { ...baseOppStats, maxHp: champMaxHp(baseOppStats.maxHp, best, oppDef.difficulty) };
    const tough = 1 - Math.min(0.25, (oppDef.difficulty - 1) * 0.05);
    return { ...baseOppStats, maxHp: Math.max(baseOppStats.maxHp, Math.round(best * 1.35 * tough * HELL_MIN_HITS)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strict, god, oppDef, oppLevel]);
  const [oppHp, setOppHp] = useState(oppStats.maxHp);
  /** GOD の いまの変身の段（0・1・2）。HP が へるごとに 上がる（下がらない） */
  const [godStage, setGodStage] = useState<0 | 1 | 2>(0);
  const godStageRef = useRef<0 | 1 | 2>(0);
  /** GOD：単元ごとの 正答率（苦手な単元を 少し多めに 出す）。バトルの はじめに 1回 */
  const godAcc = useMemo(
    () => (god ? godUnitAccuracy(u => (MONSTERS_BY_UNIT[u] ?? []).map(m => m.subtopic), getAllMastery()) : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [god],
  );
  // GOD は 15の 単元アプリの 画面を 使う。読みこみ待ちで 時計が すすまないよう、はじまる前に 先読みする
  useEffect(() => { if (god) prefetchAppRounds(GOD_APPS); }, [god]);
  // 一度でも捕まえたことがあるモンスターかどうか(再会したときに一目でわかるように)
  const oppCaught = oppDef ? save.dexCaught.includes(oppDef.id) : false;

  // 自動テストから、相手のHPを直接いじれるようにしておく口。開発ビルドにしか生えない。
  useEffect(() => {
    if (!(import.meta as any).env?.DEV) return;
    (window as any).__advForceOppHp = (hp: number) => setOppHp(hp);
  });

  // ---- こちら ----
  // 手持ち3体はそれぞれ自分のHPを持つ。1体たおれたら次の子が出てきて、
  // 3体ぜんぶたおれたら負け(交代しても相手は攻撃してこない)。
  const party = getPartyMonsters(save);
  /** こちらの子の 表示名（進化ずみなら 進化後。ニックネームがあれば それ） */
  const nameOf = (p?: { def: { name: string }; owned: Parameters<typeof displayNameFor>[1] }) => (p ? displayNameFor(save, p.owned) : 'なかま');
  const [hps, setHps] = useState<number[]>(() => {
    const initial = party.map(p => monsterHp(p.owned));
    // 全員たおれた状態でバトルに入ってしまったときの保険(詰み防止)
    return initial.some(h => h > 0) ? initial : party.map(p => monsterMaxHp(p.owned));
  });
  const [activeIdx, setActiveIdx] = useState(() => {
    const i = party.findIndex(p => monsterHp(p.owned) > 0);
    return i >= 0 ? i : 0;
  });
  const active = party[activeIdx];
  const lead = active;
  const activeMaxHp = active ? monsterMaxHp(active.owned) : 1;
  const hp = hps[activeIdx] ?? 0;
  /** いま出ている子のHPだけを増減する */
  const setHp = (fn: (v: number) => number) =>
    setHps(prev =>
      prev.map((h, i) => (i === activeIdx ? Math.max(0, Math.min(fn(h), activeMaxHp)) : h)),
    );
  /** いま出ている子の アビリティ（個体ごと。data/adventure/abilities.ts） */
  const activeOwned = active?.owned;
  /** いま出ている子の その アビリティの 効き目（もっていなければ null。Lv で数が変わる） */
  const pv = (id: PowerId): number | null => powerValue(activeOwned, id);
  const myAtk = active ? statsAtLevel(active.def, active.owned.level).atk * abilityAtkMult(activeOwned) : 8;
  // いまのHP（タイマーなど あとから よばれる関数でも 最新を見るため）
  const hpRef = useRef(0);
  hpRef.current = hps[activeIdx] ?? 0;
  /** アビリティ「ねばりごし」を使った子（バトルで1回だけ） */
  const tenacityUsed = useRef<Set<string>>(new Set());
  const [powerNote, setPowerNote] = useState<string | null>(null);
  const notePower = (text: string) => { setPowerNote(text); window.setTimeout(() => setPowerNote(cur => (cur === text ? null : cur)), 1600); };
  /** こちらが ダメージを うける（「ねばりごし」なら 1回だけ HP1で たえる） */
  const hurt = (dmg: number) => {
    const cur = hpRef.current;
    let next = Math.max(0, cur - dmg);
    const uid = active?.owned.uid;
    if (uid && !tenacityUsed.current.has(uid) && cur > 1 && next <= 0 && Math.random() < (pv('tenacity') ?? 0)) {
      tenacityUsed.current.add(uid);
      next = 1;
      notePower(`🦴 ねばりごし！ ${nameOf(active)} は HP1で たえた！`);
    }
    hpRef.current = next;
    setHp(() => next);
  };
  /** まだ戦える手持ちの数 */
  const aliveCount = hps.filter(h => h > 0).length;

  // 自動テストから、手持ちのHPと交代の様子を確認できるようにしておく口。
  // __advForceOppHp と同じく、開発ビルドにしか生えない。
  useEffect(() => {
    if (!(import.meta as any).env?.DEV) return;
    (window as any).__advForceMyHp = (v: number) => setHp(() => v);
    (window as any).__advForceDown = () => handleActiveDown();
    // ガイド付き（単元アプリの）問題に 正解／まちがいを 返す（自動テスト用。開発ビルドだけ）
    (window as any).__advAnswer = (correct: boolean) => handleGuidedComplete(correct);
    (window as any).__advProceed = () => proceed();
    (window as any).__advBattleState = () => ({
      hps, activeIdx, aliveCount, phase, oppHp, oppMaxHp: oppStats.maxHp, hell, god, godStage,
      activeName: active ? nameOf(active) : null,
      partyNames: party.map(p => nameOf(p)),
      // 自動テストで正解を入れるため（開発ビルドだけ）
      answer: problems[qIndex]?.answer ?? null,
      problemType: problems[qIndex]?.type ?? null,
    });
  });

  // ---- 進行 ----
  const [phase, setPhase] = useState<Phase>('intro');
  const [message, setMessage] = useState<string[]>([]);
  const [problems, setProblems] = useState<Array<Problem & { subTopic: string }>>([]);
  const [qIndex, setQIndex] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [showAnswer, setShowAnswer] = useState(false);
  const [wasCorrect, setWasCorrect] = useState(false);
  const [isRetry, setIsRetry] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  // 自分から進んでヒントを見た(まちがえたあとの強制ヒントではない)かどうか。
  // 見た場合は正解しても こうげきが弱くなる(ノーヒントで挑む価値を残すため)。
  const [hintPenalty, setHintPenalty] = useState(false);
  const [flash, setFlash] = useState<'none' | 'hit' | 'hurt'>('none');
  const [shakeOpp, setShakeOpp] = useState(false);
  // 「にげる/こうさんする」は誤タップで即バトルを抜けると悔しいので、
  // window.confirm() ではなくアプリ内モーダルでいちど確認する
  // (window.confirm はスマホ・WebViewで無言失敗することがあるため使わない)。
  const [confirmingGiveUp, setConfirmingGiveUp] = useState(false);
  /** どうぐぶくろ（ボール / どうぐ）を開いているか */
  const [bag, setBag] = useState<'none' | 'ball' | 'tool'>('none');
  /** ふくしゅうのおまもりは、1回のバトルで1こまで（じどうで使う） */
  const usedCharm = useRef(false);
  /** まぜこぜの巻物は、1回のバトルで1まいまで */
  const [scrollUsed, setScrollUsed] = useState(false);
  const problemViewRef = useRef<ProblemViewRef | null>(null);
  const startedAt = useRef(Date.now());

  // とくせい(先頭の1体ぶんだけ使う。小4が把握できる量にするため)
  const ability = lead?.def.ability;
  const usedAbility = useRef({ hint: false, guard: false, first: true });
  const streak = useRef(0);

  const stats = useRef({ correct: 0, incorrect: 0, mp: 0, exp: 0 });
  /** 交代したときに問題を使いきっていたら、交代のセリフのあとで相手がにげる */
  const runOutAfterSwitch = useRef(false);
  /** まぜこぜの巻物を使ったバトルは、けいけんちが ふえる */
  const expMult = useRef(1);
  const leveled = useRef<string[]>([]);
  /** いまの相手に正解した数（分野ごと）。たおしたとき、その分野のモンスターに けいけんちが入る（growth.ts） */
  const correctsByTopic = useRef<Record<string, number>>({});
  const countCorrect = (subTopic: string) => {
    correctsByTopic.current[subTopic] = (correctsByTopic.current[subTopic] ?? 0) + 1;
  };
  const caught = useRef<string | undefined>(undefined);
  /** kind:'legend-wild' で、HPを半分以上けずって「みとめられた」か */
  const recognized = useRef(false);

  const subtopics = useMemo(() => {
    // HELL は 苦手な問題（正答率の低い 3分の1）だけ
    if (setup.subtopics?.length) return hell ? weakSubtopics(setup.subtopics, getAllMastery()) : setup.subtopics;
    return opponents
      .map(o => getMonster(o.defId)?.subtopic)
      .filter((s): s is string => Boolean(s));
  }, [setup.subtopics, opponents]);

  // 相手が変わるたびに、その相手ぶんの問題を用意する
  useEffect(() => {
    // 伝説の MonsterDef は subtopic が空文字(図鑑用のダミー)なので、
    // oppDef が存在する=真、という判定だけだと常に [''] が選ばれてしまい、
    // setup.subtopics で渡した実在のサブトピックが無視されていた
    // (「たたかう」を押しても「問題文の解析に失敗しました」になっていた実際のバグ)。
    // oppDef.subtopic が空でないときだけそちらを優先する。
    // チャンピオンは 出す モンスターの 分野では なく、苦手な問題から
    const st = oppDef?.subtopic && !champ ? [oppDef.subtopic] : subtopics;
    // GOD：1だんめ（数と計算）の 単元を ひとまわり ずつ（アプリの いちばん上のレベル と エラーハンター）
    setProblems(god ? makeGodDeck(0, godAcc) : pickProblems(st.length ? st : subtopics, setup.questionsPerOpponent + 3));
    setQIndex(0);
    setOppHp(oppStats.maxHp);
    if (oppDef) store.seeMonster(oppDef.id);
    // 前の相手を倒したときの結果表示(showAnswer=true)を持ちこすと、
    // こうげきボタンが disabled={showAnswer || ...} で ずっと押せなくなる。
    // トレーナー戦で2体目に切りかわると入力できなくなっていたのはこれが原因。
    setShowAnswer(false);
    setUserAnswer('');
    setWasCorrect(false);
    setIsRetry(false);
    setHintOpen(false);
    setHintPenalty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oppIndex]);

  useEffect(() => {
    const name = oppDef?.name ?? 'モンスター';
    if (setup.kind === 'wild') {
      setMessage([`やせいの ${name} が とびだしてきた！`]);
    } else if (setup.trainerLines?.length) {
      setMessage([...setup.trainerLines, `${setup.trainerName} は ${name} をくりだした！`]);
    } else if (god) {
      setMessage(GOD_STAGES[0].lines);
    } else if (champ) {
      setMessage([
        `👑 チャンピオンの ${setup.trainerName} が しょうぶを しかけてきた！`,
        '正解していても、時間が たつと こうげきが くる。苦手な問題が 中心。ヒントも どうぐも もう一度も ない。',
        `${setup.trainerName} は ${name} をくりだした！ (5体)`,
      ]);
    } else if (hell) {
      setMessage([
        `🔥 HELL ―― ${name} が 本気を だした！`,
        '正解していても、時間が たつと こうげきが くる。苦手な問題ばかり。ヒントと どうぐは つかえない。',
      ]);
    } else {
      setMessage([`${setup.trainerName} は ${name} をくりだした！`]);
    }
    setPhase('intro');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const problem = problems[qIndex] ?? null;
  const problemData = (problem?.data ?? {}) as any;

  // マスターモード: ヒントを出さず、最後にまとめて答え合わせする自己選択モード。
  // 判定条件・データの渡し方は ProblemScreen とまったく同じ。
  const [masterModeOn, setMasterModeOn] = useState(false);
  const supportsMasterMode = ['division-hissan', 'decimal-addsub', 'decimal-muldiv', 'multiplication-hissan'].includes(
    (problemData as { guidedKind?: string } | undefined)?.guidedKind || '',
  );
  const guidedDisplayProblem = useMemo(() => {
    if (!problem || problem.type !== 'guided' || !supportsMasterMode) return problem;
    return { ...problem, data: { ...problem.data, masterMode: masterModeOn } };
  }, [problem, supportsMasterMode, masterModeOn]);
  // キーパッドは、この相手が出しうる問題ぜんぶから共通のキーを作る
  // (問題ごとにキーの位置が動くと小4が混乱するため)
  const keypadLayout = useMemo(() => {
    if (problems.length === 0) return [['0']];
    return generateSubtopicKeypadLayout(problems, problems[0]?.type || 'text');
  }, [problems]);
  const hint = hintOf(problem);

  /**
   * 自分から進んでヒントを見るときの処理。
   *
   * とくせい「ものしり」は「バトル中に1回だけ、ヒントをタダで見られる」と
   * 説明していたが、実際には呼び出す場所がどこにも無く、常にヒントは
   * 無条件でタダで見られてしまっていた(バトル中1回という制限も、
   * 見ることじたいのペナルティも、どちらも存在しなかった)。
   * ここで初めて実際の分岐にする: 「ものしり」の1回ぶんはペナルティなし、
   * それ以外(または使いきったあと)はこの問題のこうげきが弱くなる。
   */
  /** ヒントのしおりを1まい使って、ペナルティなしでヒントを見る */
  const openHintWithBook = () => {
    if (!store.useItem('hintbook')) return;
    setHintOpen(true);
  };
  /** いまヒントを見ると こうげきが弱くなるか（しおりを出すかどうか） */
  const hintWouldPenalize = !hintPenalty && !isRetry && !(ability === 'hint' && !usedAbility.current.hint);

  const openHintVoluntarily = () => {
    if (ability === 'hint' && !usedAbility.current.hint) {
      usedAbility.current.hint = true;
    } else if (!isRetry) {
      // まちがえたあとの強制ヒント(isRetry中)は、すでに isRetry 側で
      // ダメージが半分になっているので、二重にペナルティを課さない。
      setHintPenalty(true);
    }
    setHintOpen(true);
  };

  const typeMult = useMemo(() => {
    if (!lead?.def || !oppDef) return 1;
    return getTypeMultiplier(lead.def.type, oppDef.type);
  }, [lead?.def, oppDef]);

  /**
   * 問題を使いきっても終わらないバトル（野生・野生の伝説 いがい）。どちらかが たおれるまで 続ける（2026-11-11）。
   * 野生は「にげていった」、野生の伝説は「HPを半分けずって みとめられる」が 終わり方なので そのまま。
   */
  const keepsGoing = setup.kind !== 'wild' && setup.kind !== 'legend-wild';
  /** いまの相手と同じ分野の問題を 足す（使いきったとき） */
  const addMoreProblems = () => {
    if (god) {
      // GOD：いまの変身の段の 単元を また ひとまわり
      setProblems((prev) => [...prev, ...makeGodDeck(godStageRef.current, godAcc, 2)]);
      return;
    }
    const st = oppDef?.subtopic && !champ ? [oppDef.subtopic] : subtopics;
    const more = pickProblems(st.length ? st : subtopics, setup.questionsPerOpponent + 3);
    setProblems((prev) => [...prev, ...more]);
  };

  // ---- ダメージ計算 ----
  const damageToOpponent = (half: boolean): number => {
    let d = myAtk * 1.35 * typeMult;
    if (ability === 'power') d *= 1.3;
    if (ability === 'first' && usedAbility.current.first) {
      d *= 2;
      usedAbility.current.first = false;
    }
    if (half) d *= 0.5;
    // アビリティ（個体ごと）
    if (streak.current >= 2 && pv('combo')) d *= 1 + (pv('combo') ?? 0);
    if (pv('keeneye') && Math.random() < (pv('keeneye') ?? 0)) { d *= 2; notePower('🎯 きゅうしょのめ！ こうげき 2ばい！'); }
    // 相手の難易度が高いほど、少しだけタフにする
    d *= 1 - Math.min(0.25, ((oppDef?.difficulty ?? 2) - 1) * 0.05);
    if (champ) d = Math.min(d, champHitCap(oppStats.maxHp));
    return Math.max(4, Math.round(d));
  };

  /** charmOk = 自分で答えてまちがえたとき（「わからない」では おまもりを使わない） */
  const damageToPlayer = (charmOk = false): number => {
    if (ability === 'guard' && !usedAbility.current.guard) {
      usedAbility.current.guard = true;
      return 0;
    }
    if (charmOk && !strict && !usedCharm.current && store.useItem('charm')) {
      usedCharm.current = true;
      charmFired.current = true;
      return 0;
    }
    // アビリティ「まもりのこころ」：まちがえたときの ダメージ 2わり へる
    const base = oppStats.atk * 0.8 * (1 - (pv('shield') ?? 0));
    // GOD は もっと重い（段ごとに 大きくなる。data/adventure/legendGod.ts）
    if (god) return godMissDamage(oppStats.atk, 1 - (pv('shield') ?? 0), activeMaxHp, godStageRef.current);
    // HELL は まちがいが重い（1.5倍。いま出ている子の 最大HPの 35％ より 小さくはしない）
    if (hell) return Math.max(3, Math.round(Math.max(base * HELL_MISS_MULT, activeMaxHp * HELL_MISS_MIN_RATIO)));
    return Math.max(3, Math.round(base));
  };
  /** この答えで おまもりが ダメージを ふせいだか（結果の表示に使う） */
  const charmFired = useRef(false);

  // ---- 採点 ----
  const submit = useCallback(() => {
    if (!problem || showAnswer) return;
    const correct = evaluateAnswer(userAnswer, problem.answer, {
      multiple: !!problemData?.multiple,
      requireForm: problemData?.requireForm,
    });
    setWasCorrect(correct);
    setShowAnswer(true);

    const timeSec = Math.round((Date.now() - startedAt.current) / 1000);
    recordProblemLog({
      mode: 'battle',
      subTopic: problem.subTopic,
      question: (problem.data as any)?.question ?? problem.subTopic,
      userAnswer,
      correct,
      timeSec,
    });
    recordAttempt(problem.subTopic, correct);

    if (correct) {
      stats.current.correct += 1;
      countCorrect(problem.subTopic);
      streak.current += 1;
      // まちがえたあとの強制ヒントと同じあつかいで、自分から見た
      // ヒントも こうげきを弱くする(ノーヒントで挑む理由を残すため)。
      const dmg = damageToOpponent(isRetry || hintPenalty);
      setOppHp(v => Math.max(0, v - dmg));
      playHitSfx();
      setFlash('hit');
      setShakeOpp(true);
      window.setTimeout(() => { setFlash('none'); setShakeOpp(false); }, 520);
      // とくせい「いやし」: 2問れんぞく正解でHPが少し回復
      if (ability === 'heal' && streak.current % 2 === 0) {
        setHp(v => v + 8);
      }
      // アビリティ「いやしのかぜ」: せいかいするたび さいだいHPの5% もどる
      if (pv('healwind')) setHp(v => v + Math.max(1, Math.round(activeMaxHp * (pv('healwind') ?? 0))));
    } else {
      streak.current = 0;
      if (!isRetry) {
        // 1回目のまちがい: ヒントを出してもう一度だけ挑戦させる
        stats.current.incorrect += 1;
        addIncorrectToSrs(
          problem.subTopic,
          (problem.data as any)?.question ?? problem.subTopic,
          problem.answer,
          problem.type,
        );
      }
      charmFired.current = false;
      const dmg = damageToPlayer(true);
      hurt(dmg);
      setFlash('hurt');
      window.setTimeout(() => setFlash('none'), 520);
    }
    setPhase('result');
  }, [problem, userAnswer, showAnswer, isRetry, hintPenalty, ability, save.maxHp]);

  /**
   * 「わからない」— どうしても分からない問題を、その場であきらめる。
   * 不正解あつかい(ふくしゅうモードに登録・ダメージを受ける)にはなるが、
   * ヒントを出してもう一度…という手順を飛ばして、すぐに正解と解説を見せる。
   * isRetry を true にしておくことで、以降は submit() の「まちがえたら
   * もう一度」の分岐に入らず、そのまま次の問題に進む既存の流れをそのまま使う。
   */
  const giveUp = useCallback(() => {
    if (!problem || showAnswer) return;
    setWasCorrect(false);
    setUserAnswer('');
    setIsRetry(true);
    setShowAnswer(true);

    const timeSec = Math.round((Date.now() - startedAt.current) / 1000);
    recordProblemLog({
      mode: 'battle',
      subTopic: problem.subTopic,
      question: (problem.data as any)?.question ?? problem.subTopic,
      userAnswer: '(わからない)',
      correct: false,
      timeSec,
    });
    recordAttempt(problem.subTopic, false);
    streak.current = 0;
    stats.current.incorrect += 1;
    addIncorrectToSrs(
      problem.subTopic,
      (problem.data as any)?.question ?? problem.subTopic,
      problem.answer,
      problem.type,
    );

    const dmg = damageToPlayer();
    hurt(dmg);
    setFlash('hurt');
    window.setTimeout(() => setFlash('none'), 520);
    setPhase('result');
  }, [problem, showAnswer]);

  /** ガイド付き問題(筆算シミュレーターなど)は自分で正誤を返してくる */
  const handleGuidedComplete = (correct: boolean) => {
    if (showAnswer) return;
    setUserAnswer(correct ? problem?.answer ?? '' : '');
    window.setTimeout(() => {
      setWasCorrect(correct);
      setShowAnswer(true);
      if (problem) {
        recordProblemLog({
          mode: 'battle',
          subTopic: problem.subTopic,
          question: (problem.data as any)?.question ?? problem.subTopic,
          userAnswer: correct ? problem.answer : '(みちびき)',
          correct,
        });
        recordAttempt(problem.subTopic, correct);
      }
      if (correct) {
        stats.current.correct += 1;
        if (problem) countCorrect(problem.subTopic);
        const dmg = damageToOpponent(false);
        setOppHp(v => Math.max(0, v - dmg));
        if (pv('healwind')) setHp(v => v + Math.max(1, Math.round(activeMaxHp * (pv('healwind') ?? 0))));
        playHitSfx();
        setFlash('hit'); setShakeOpp(true);
        window.setTimeout(() => { setFlash('none'); setShakeOpp(false); }, 520);
      } else {
        stats.current.incorrect += 1;
        if (problem) {
          addIncorrectToSrs(problem.subTopic, (problem.data as any)?.question ?? problem.subTopic, problem.answer, problem.type);
        }
        charmFired.current = false;
        hurt(damageToPlayer(true));
        setFlash('hurt');
        window.setTimeout(() => setFlash('none'), 520);
      }
      setPhase('result');
    }, 350);
  };

  // ---- 次へ ----
  const proceed = () => {
    if (hp <= 0) { handleActiveDown(); return; }
    // 野生の伝説は、たおすためのバトルではない。HPを半分以上けずったら、
    // そこで「みとめられた」ことにして終える(全滅させても仲間にはならない)。
    if (setup.kind === 'legend-wild' && oppHp <= oppStats.maxHp * 0.5) {
      handleRecognized();
      return;
    }
    if (oppHp <= 0) { handleFaint(); return; }

    // GOD：HP が へったら 変身（つぎの問題から 新しい段の 単元。見た目も かわる）
    if (god) {
      const ns = godStageOf(oppHp / oppStats.maxHp);
      if (ns > godStageRef.current) {
        godStageRef.current = ns;
        setGodStage(ns);
        setIsRetry(false);
        setShowAnswer(false);
        setUserAnswer('');
        setHintPenalty(false);
        const next = qIndex + 1;
        setProblems(prev => [...prev.slice(0, next), ...makeGodDeck(ns, godAcc, 3)]);
        setQIndex(next);
        setMessage(GOD_STAGES[ns].lines);
        playLevelUpSfx();
        setPhase('faint');
        return;
      }
    }

    if (!wasCorrect && !isRetry && !strict) {
      // ヒントを見せて、もう一度おなじ問題に挑戦（HELL は もう一度なし。答えを見て 次へ）
      setIsRetry(true);
      setShowAnswer(false);
      setUserAnswer('');
      setHintOpen(true);
      setPhase('question');
      startedAt.current = Date.now();
      return;
    }
    // つぎの問題へ
    setIsRetry(false);
    setShowAnswer(false);
    setUserAnswer('');
    setHintPenalty(false);
    const next = qIndex + 1;
    if (next >= problems.length && keepsGoing) {
      // トレーナー・伝説などは、どちらかが たおれるまで 続ける（2026-11-11 先生と決めた）。
      // 前は 問題（3〜6問＋3）を使いきると「きょうは ここまで」で終わり、伝説は 全問正解でも 勝てなかった。
      addMoreProblems();
      setQIndex(next);
      setPhase('command');
      return;
    }
    if (next >= problems.length) {
      // 問題を使いきっても、勝ちにはしない（相手がにげる）。
      // 以前は「しのぎきった」として勝ち扱いにしていたが、ダメージが小さいので
      // 「わからない」を押しつづけるだけで野生・トレーナー戦に勝て、けいけんちとMPが入っていた。
      // 正解したぶんのけいけんちは finish() で必ず入る。
      handleRunOut();
      return;
    }
    setQIndex(next);
    setPhase('command');
  };

  /**
   * 野生の伝説に、たおさずして「みとめられた」ことにする。
   * 経験値・MPは渡さない(仲間になったわけではないため)。
   */
  const handleRecognized = () => {
    recognized.current = true;
    setMessage([
      `${oppDef?.name ?? '伝説のモンスター'} は、しずかに あなたを 見つめた……`,
      'そのちからは 本物だ、と みとめたようだ。',
      'いつか また、本気で 挑みに 来るだろう ―― そう つげて、雲のかなたへ 消えていった。',
    ]);
    playWinSfx();
    setPhase('win');
  };

  /**
   * いま出ている子がたおれたときの処理。
   * まだ戦える子がいれば交代し、いなければ(3体ぜんぶたおれたら)負け。
   * 交代しても相手は攻撃してこない ―― 小4向けに理不尽さを減らすため。
   * 戻り値 true = ここで処理を打ち切ってよい(交代した、または負けた)。
   */
  const handleActiveDown = (): boolean => {
    if (hp > 0) return false;
    const nextIdx = hps.findIndex((h, i) => i !== activeIdx && h > 0);
    if (nextIdx < 0) {
      setPhase('lose');
      return true;
    }
    const downName = nameOf(active);
    const nextMon = party[nextIdx];
    setActiveIdx(nextIdx);
    // まちがえて たおれたときは、その問題の「答えを見せている」状態が残っている。
    // そのまま次の子で問題に入ると、こうげき・わからない が ずっと押せなくなっていた
    // （showAnswer=true のまま。トレーナー戦の2体目で入力できなくなったのと同じ型）。
    // 答えを見た問題には もどらず、つぎの問題へ進める。
    if (showAnswer) {
      setShowAnswer(false);
      setUserAnswer('');
      setWasCorrect(false);
      setIsRetry(false);
      setHintPenalty(false);
      setHintOpen(false);
      if (qIndex + 1 < problems.length) setQIndex(qIndex + 1);
      else if (keepsGoing) { addMoreProblems(); setQIndex(qIndex + 1); }
      else runOutAfterSwitch.current = true;
    }
    // 交代したら「1回だけ」系のとくせいは次の子のぶんとして復活させる
    usedAbility.current = { hint: false, guard: false, first: true };
    setMessage([
      `${downName} は たおれてしまった！`,
      `いけっ、${nameOf(nextMon)}！`,
    ]);
    setPhase('faint');
    return true;
  };

  /** 問題を使いきって、相手のHPが残っているとき */
  const handleRunOut = () => {
    const name = oppDef?.name ?? 'あいて';
    const gotSome = Object.keys(correctsByTopic.current).length > 0;
    setMessage([
      setup.kind === 'wild'
        ? `${name} は にげていった……`
        : `${setup.trainerName ?? 'あいて'}「きょうは ここまで！ また しょうぶしよう」`,
      gotSome
        ? 'せいかいした ぶんの けいけんちは もらえたよ。'
        : 'つぎは 1もんでも せいかいして、こうげきを あてよう！',
    ]);
    setPhase('escape');
  };

  /**
   * まだ たおしていない相手に正解したぶんを、けいけんちにする（にげた・負けた・使いきったとき）。
   * 正解1問ぶんは、れんしゅうモードと同じ expPerCorrect。正解0問なら何も入らない。
   */
  const growPendingCorrects = () => {
    const byTopic = Object.entries(correctsByTopic.current);
    correctsByTopic.current = {};
    for (const [sub, n] of byTopic) {
      const def = getMonster(opponents.find(o => getMonster(o.defId)?.subtopic === sub)?.defId ?? '')
        ?? oppDef;
      // 苦手ボーナス（前に まちがえた項目の正解は 1.5倍）
      const exp = Math.round(n * expPerCorrect(def?.difficulty ?? 2) * expMult.current * (isWeakNow(sub) ? WEAK_BONUS : 1));
      // その分野のモンスターだけが育つ（ほかの手持ちには入らない。2026-10-24 先生と決めた）
      const results = store.growBySubtopic(sub, n, exp);
      for (const r of results) {
        stats.current.exp += r.gained;
        if (r.leveled && !leveled.current.includes(r.uid)) leveled.current.push(r.uid);
      }
    }
  };

  const handleFaint = () => {
    const gained = Math.round(12 + oppLevel * 3.5 + (oppDef?.difficulty ?? 2) * 4);
    const leveledBefore = leveled.current.length;
    // けいけんちは、正解した問題の出どころのモンスター（同じ種類）だけに入る（growth.ts）。ほかの手持ちには入らない
    const beforeMax = party.map(p => monsterMaxHp(p.owned));
    // 正解0問なら、だれにも けいけんちは入らない（以前は相手の分野に1問ぶん足していた）
    const byTopic = Object.entries(correctsByTopic.current);
    const totalCorrect = byTopic.reduce((a, [, n]) => a + n, 0);
    correctsByTopic.current = {};
    // 苦手ボーナス：前に まちがえた項目で正解して たおしたら、MP も 1.5倍
    const weakHit = byTopic.some(([sub]) => isWeakNow(sub));
    // アビリティ「こがねのつめ」：たおしたときの MP +30%
    stats.current.mp += Math.round((8 + oppLevel * 1.5) * (weakHit ? WEAK_BONUS : 1) * (1 + (pv('fortune') ?? 0)));
    const results = totalCorrect === 0
      ? []
      : byTopic.flatMap(([sub, n]) => store.growBySubtopic(
        sub, n, Math.round(((gained * expMult.current * n) / totalCorrect) * (isWeakNow(sub) ? WEAK_BONUS : 1)),
      ));
    stats.current.exp += results.reduce((a, r) => a + r.gained, 0);
    party.forEach((p, i) => {
      const r = results.find(x => x.uid === p.owned.uid);
      if (!r?.leveled) return;
      leveled.current.push(p.owned.uid);
      // レベルが上がって最大HPが伸びたぶんを、バトル中のHPにも反映する
      // (たおれている子は0のまま。ここで復活させない)
      const grew = monsterMaxHp({ ...p.owned, level: r.newLevel }) - beforeMax[i]!;
      if (grew > 0) setHps(prev => prev.map((h, j) => (j === i && h > 0 ? h + grew : h)));
    });
    if (leveled.current.length > leveledBefore) playLevelUpSfx();
    const sourceMon = results.find(r => r.source);
    const cappedMon = results.find(r => r.source && r.capped);
    setMessage([
      `${oppDef?.name ?? 'あいて'} を たおした！`,
      sourceMon
        ? `おなじ なかまの ${getMonster(sourceMon.defId)?.name ?? ''} が けいけんちを たくさん もらった！`
        : `この もんだいの モンスターを もっていないので、けいけんちは もらえなかった（つかまえると そだつよ）`,
      ...(cappedMon ? [`${getMonster(cappedMon.defId)?.name ?? ''} は レベルの じょうげん！ 単元アプリで「かけら」を あつめよう`] : []),
    ]);
    setPhase('faint');
  };

  const advanceOpponent = () => {
    if (oppIndex + 1 < opponents.length) {
      setOppIndex(oppIndex + 1);
      setPhase('intro');
      const nextDef = getMonster(opponents[oppIndex + 1].defId);
      setMessage([`${setup.trainerName ?? 'あいて'} は ${nextDef?.name ?? '???'} をくりだした！`]);
    } else {
      finishWin();
    }
  };

  const finishWin = () => {
    const reward = setup.reward;
    if (reward) {
      stats.current.mp += reward.mp;
      if (reward.balls) store.addItem('ball', reward.balls);
    }
    const lines: string[] = [];
    if (setup.kind !== 'wild' && setup.trainerAfterLines?.length) {
      lines.push(...setup.trainerAfterLines);
    }
    if (reward?.mp) lines.push(`MPを ${reward.mp} もらった！`);
    if (reward?.balls) lines.push(`サンスウボールを ${reward.balls}こ もらった！`);
    setMessage(lines.length ? lines : ['バトルに かった！']);
    playWinSfx();
    setPhase('win');
  };

  // ---- ボールを投げる ----
  const throwBall = (itemId: 'ball' | 'greatball') => {
    if (!oppDef || !setup.catchable) return;
    if (!store.useItem(itemId)) {
      setMessage(['ボールを もっていない…']);
      setPhase('faint');
      return;
    }
    const power = ITEMS[itemId].catchPower ?? 1;
    // 削った割合の2乗でカーブを付ける。ノーダメ(削ってすぐ投げる)だと
    // ほぼ捕まらず、半分以上削って はじめてそこそこ捕まりやすくなる。
    // 「たたかわずにボールだけ投げてゲットできてしまう」を防ぐための設計。
    const hpRatio = oppHp / oppStats.maxHp;
    const damageRatio = 1 - hpRatio;
    let rate = (0.04 + damageRatio * damageRatio * 0.9) * power;
    if (ability === 'lucky') rate += 0.12;
    rate = Math.min(0.95, rate);
    const ok = Math.random() < rate;
    setPhase('catch');
    window.setTimeout(() => {
      if (ok) {
        const got = store.catchMonster(oppDef.id, oppLevel);
        caught.current = oppDef.id;
        const gotPowers = got.powers ?? [];
        setMessage([
          `やった！ ${oppDef.name} を つかまえた！`,
          `${oppDef.name} は 「${oppDef.subtopic}」の モンスターだ。`,
          ...(got.shiny ? ['✦ からだが 光っている！ めずらしい「ひかりのこ」だ！'] : []),
          ...(gotPowers.length >= 2 ? [`す、すごい！ アビリティを ${gotPowers.length}つも もっている！`] : []),
          ...gotPowers.map(p => `${p.lv >= 4 ? 'すごい！ ' : ''}アビリティ「${powerLabel(p)}」（${powerEffect(p)}）`),
        ]);
        playWinSfx();
        setPhase('win');
      } else {
        setMessage([`ああっ！ ${oppDef.name} が でてきてしまった！`]);
        hurt(Math.round(oppStats.atk * 0.4));
        setPhase('faint');
      }
    }, 1400);
  };

  /** バトル中に使う どうぐ（ドリンク・かけら・巻物）。target は げんきのかけらで ふっかつさせる子 */
  const useTool = (id: 'potion' | 'revive' | 'scroll', target?: number) => {
    if (id === 'potion' && hp >= activeMaxHp) return;
    if (id === 'revive' && (target === undefined || (hps[target] ?? 1) > 0)) return;
    if (id === 'scroll' && scrollUsed) return;
    if (!store.useItem(id)) return;
    setBag('none');
    if (id === 'potion') {
      // いま出ている1体だけを回復する(全員まとめて回復するのは町のかいふく所)
      setHp(v => v + 30);
      setMessage([`げんきドリンクを つかった！ ${nameOf(active)} の HPが かいふくした。`]);
    } else if (id === 'revive' && target !== undefined) {
      const mon = party[target];
      const half = Math.max(1, Math.round(monsterMaxHp(mon.owned) / 2));
      setHps(prev => prev.map((h, i) => (i === target ? half : h)));
      setMessage([`げんきのかけらを つかった！ ${nameOf(mon)} が ふっかつした！`]);
    } else {
      expMult.current = 1.5;
      setScrollUsed(true);
      setMessage(['まぜこぜの巻物を ひらいた！', 'このバトルで もらう けいけんちが 1.5ばいに なる。']);
    }
    setPhase('faint');
  };

  const flee = () => {
    finish(false, true);
  };

  /**
   * バトルを終える。escaped = 問題を使いきって相手がにげた（自分からにげたのではないので、たおした相手のMPは残す）。
   * どの終わり方でも、まだ たおしていない相手に正解したぶんの けいけんちは入る。
   */
  const finish = (won: boolean, fled = false, healAll = false, escaped = false) => {
    growPendingCorrects();
    if (healAll) {
      // 負けたときは かいふく所に運ばれる扱いで、手持ち全員を全回復する
      store.healFull();
    } else {
      // バトルで減ったHPは1体ずつ持ちこす(かいふく所で回復する)
      const hpMap: Record<string, number> = {};
      party.forEach((p, i) => { hpMap[p.owned.uid] = hps[i] ?? monsterHp(p.owned); });
      store.setMonsterHps(hpMap);
    }
    if (stats.current.mp > 0) { /* MPは呼び出し側で progressionStore に加算する */ }
    onFinish({
      won,
      correct: stats.current.correct,
      incorrect: stats.current.incorrect,
      caughtDefId: caught.current,
      mpGained: fled && !escaped ? 0 : stats.current.mp,
      expGained: stats.current.exp,
      leveledUp: leveled.current,
      // 使いきって終わったときも「にげた」と同じあつかい（テキトウ団にさらわれない・負けの回復もしない）
      fled: fled || escaped,
      recognized: recognized.current,
    });
  };

  // 相手を倒したあとの分岐(ダイアログを閉じたとき)
  const afterFaint = () => {
    if (hp <= 0) { handleActiveDown(); return; }
    if (runOutAfterSwitch.current) { runOutAfterSwitch.current = false; handleRunOut(); return; }
    if (oppHp <= 0) { advanceOpponent(); return; }
    setPhase('command');
  };

  // ---- 制限時間（バッジ7こから・すべてのバトル。2026-11-12 先生と決めた。きまりは data/adventure/battleTimer.ts） ----
  // 問題ごとの制限時間を超えると、3秒ごとに 相手が こうげきしてくる（いま出ている子の 最大HPの4％）。
  // 答えを見ているあいだ・「こうさん/にげる」の確認中は止める（時間は「問題を考えている時間」だけ数える）。
  // 伝説・幻とのバトルは、バッジの数に関係なく いつも制限時間＋こうげき。こうげきは ふつうの2倍（2026-11-12）
  const legendFight = setup.kind === 'legend' || setup.kind === 'legend-wild';
  const timeLimitOn = legendFight || save.badges.length >= TIME_LIMIT_MIN_BADGES;
  const attackRatio = TIME_ATTACK_RATIO * (legendFight ? 2 : 1);
  // アビリティ：おちつき（+びょう）・ときのまもり（ばい）。Lv で数が変わる
  const limitSec = Math.round(
    (timeLimitSec(problem?.subTopic, problem?.data) + (pv('patient') ?? 0)) * (pv('timeguard') ?? 1) * (god ? GOD_TIME_MULT : hell ? HELL_TIME_MULT : 1),
  );
  const timerRunning = timeLimitOn && phase === 'question' && !showAnswer && !confirmingGiveUp && !!problem;
  const elapsedMs = useRef(0);
  const timerHits = useRef(0);
  /** HELL：制限時間の うちに きた 時計の こうげきの 回数（制限時間の 3分の1 ごと） */
  const clockHits = useRef(0);
  const [elapsedView, setElapsedView] = useState(0);
  const [attackFx, setAttackFx] = useState<{ n: number; dmg: number; clock?: boolean } | null>(null);
  useEffect(() => {
    elapsedMs.current = 0;
    timerHits.current = 0;
    clockHits.current = 0;
    setElapsedView(0);
  }, [qIndex, isRetry, oppIndex, activeIdx]);
  useEffect(() => {
    if (!timerRunning) return;
    let last = Date.now();
    const id = window.setInterval(() => {
      const t = Date.now();
      elapsedMs.current += t - last;
      last = t;
      setElapsedView(elapsedMs.current);
      const over = elapsedMs.current / 1000 - limitSec;
      // HELL：正解していても、制限時間の 3分の1 ごとに こうげきしてくる（時間を超えたあとは ふつうの こうげき）
      const clockStep = limitSec / (god ? GOD_CLOCK_DIV : HELL_CLOCK_DIV);
      if (strict && over < 0 && elapsedMs.current / 1000 >= (clockHits.current + 1) * clockStep) {
        clockHits.current += 1;
        // GOD は 変身の段ごとに 強くなる
        const dmg = god ? godClockDamage(activeMaxHp, godStageRef.current) : Math.max(1, Math.round(activeMaxHp * HELL_CLOCK_RATIO));
        hurt(dmg);
        playHitSfx();
        setFlash('hurt');
        setAttackFx({ n: t, dmg, clock: true });
        window.setTimeout(() => setFlash('none'), 520);
        window.setTimeout(() => setAttackFx(cur => (cur && cur.n === t ? null : cur)), 950);
      } else if (over >= 0 && over >= timerHits.current * TIME_ATTACK_EVERY_SEC) {
        timerHits.current += 1;
        const dmg = Math.max(1, Math.round(activeMaxHp * attackRatio));
        hurt(dmg);
        playHitSfx();
        setFlash('hurt');
        setAttackFx({ n: t, dmg });
        window.setTimeout(() => setFlash('none'), 520);
        window.setTimeout(() => setAttackFx(cur => (cur && cur.n === t ? null : cur)), 950);
      }
    }, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerRunning, limitSec, activeIdx, activeMaxHp, attackRatio, strict, god]);
  // 時間の こうげきで たおれたら、ふつうと同じく 次の子に交代（ぜんぶ たおれたら負け）
  useEffect(() => {
    if (phase === 'question' && !showAnswer && hp <= 0) handleActiveDown();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hp, phase, showAnswer]);
  const remainSec = Math.max(0, limitSec - elapsedView / 1000);

  const accent = oppDef ? ELEMENTS[oppDef.type].color : '#38bdf8';
  const oppSprite = oppDef ? getMonsterSprite(oppDef.id) : '';
  // 伝説(祠・野生のおためし遭遇どちらも)は、ふだんの相手の絵より
  // ひとまわり大きく見せる。せっかくの一枚絵が小さすぎるという声があったため。
  const isLegendBattle = setup.kind === 'legend' || setup.kind === 'legend-wild';
  /** こちらの先頭が 伝説・幻なら、相手の伝説と同じように 大きく見せる */
  const leadIsLegend = !!lead?.def.rarity;


  // ============================================================
  // 見た目
  // ============================================================

  // 手持ち3体の生き残りをドットで示す(●=元気 ○=たおれた、白ふちが いま出ている子)
  const PartyDots = (
    <span className="flex items-center gap-1 pr-0.5" title={`たたかえる なかま: のこり ${aliveCount}体`}>
      {hps.map((h, i) => (
        <span
          key={party[i]?.owned.uid ?? i}
          className={`rounded-full transition-all ${i === activeIdx ? 'w-2.5 h-2.5 ring-2 ring-white' : 'w-2 h-2'} ${
            h > 0 ? 'bg-emerald-400' : 'bg-slate-400/70'
          }`}
        />
      ))}
    </span>
  );

  /** こちらのHPバー(いま出ている1体ぶん) */
  const MyHpBar = (
    <div className="flex flex-col items-end gap-1">
      <HpBar hp={hp} max={activeMaxHp} label={active ? nameOf(active) : 'じぶん'} level={active?.owned.level} small />
      {hps.length > 1 && PartyDots}
    </div>
  );

  const StatusBar = (
    <div className="absolute inset-x-0 top-0 z-20 flex items-start justify-between p-2 sm:p-3 gap-2 pointer-events-none">
      <HpBar
        hp={oppHp}
        max={oppStats.maxHp}
        label={oppDef?.name ?? 'あいて'}
        level={oppLevel}
        caught={oppCaught}
        small
      />
      <div className="flex items-center gap-2">
        {typeMult !== 1 && (
          <span
            className={`px-3 py-1 rounded-full text-xs font-black text-white shadow ${typeMult > 1 ? 'bg-emerald-500' : 'bg-slate-500'}`}
          >
            {typeMult > 1 ? 'こうかばつぐん' : 'いまひとつ'}
          </span>
        )}
        {MyHpBar}
      </div>
    </div>
  );

  const Stage = (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        background: `radial-gradient(circle at 50% 30%, ${god ? GOD_STAGES[godStage].color : accent}33, transparent 60%),
                     linear-gradient(180deg, #dff1ff 0%, #eafbe9 60%, #cfe9c8 100%)`,
      }}
    >
      {/* 足元の土俵。ここが無いと2体が空中に浮いて見える */}
      <div
        className="absolute right-[6%] top-[38%] w-[42%] max-w-[360px] aspect-[3/1] rounded-[50%] opacity-70"
        style={{ background: `radial-gradient(ellipse at center, ${accent}66 0%, ${accent}22 60%, transparent 72%)` }}
      />
      <div
        className="absolute left-[4%] bottom-[4%] w-[40%] max-w-[330px] aspect-[3/1] rounded-[50%] opacity-70"
        style={{ background: 'radial-gradient(ellipse at center, #ffffffaa 0%, #ffffff44 60%, transparent 72%)' }}
      />

      {/* 相手 */}
      <div
        className={`absolute transition-transform ${shakeOpp ? 'animate-bounce' : ''} ${
          isLegendBattle ? 'right-[6%] top-[4%] w-[62%] max-w-[520px]' : 'right-[10%] top-[12%] w-[34%] max-w-[280px]'
        }`}
        style={{ filter: flash === 'hit' ? 'brightness(2.2)' : god ? GOD_STAGES[godStage].filter : 'none' }}
      >
        <div className="relative">
          {/* GOD：変身の段ごとの 光の輪（絵は 上書きしない。CSS だけ） */}
          {god && (
            <div
              data-testid="god-aura"
              className="pointer-events-none absolute inset-[-8%] rounded-full opacity-60 animate-pulse"
              style={{ background: `radial-gradient(circle, ${GOD_STAGES[godStage].color}88 0%, ${GOD_STAGES[godStage].color}22 55%, transparent 72%)` }}
            />
          )}
          <img
            src={oppSprite}
            alt={oppDef?.name}
            className="w-full drop-shadow-2xl"
            style={{ imageRendering: 'auto' }}
            onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0.25'; }}
          />
          <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-[70%] h-4 rounded-[50%] bg-black/20 blur-[2px]" />
        </div>
      </div>

      {/* こちらの先頭モンスター */}
      {lead && (
        <div
          className={`absolute left-[8%] bottom-[6%] ${leadIsLegend ? 'w-[46%] max-w-[400px]' : 'w-[30%] max-w-[240px]'}`}
          style={{
            filter: flash === 'hurt'
              ? 'brightness(0.55) saturate(0.4)'
              : activeOwned?.shiny ? 'drop-shadow(0 0 14px #fde68a) drop-shadow(0 0 28px #facc15)' : 'none',
          }}
        >
          <div className="relative">
            <img
              src={getMonsterSprite(spriteIdFor(save, lead.owned))}
              alt={nameOf(lead)}
              className="w-full drop-shadow-2xl"
              onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0.25'; }}
            />
            <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-[70%] h-4 rounded-[50%] bg-black/20 blur-[2px]" />
          </div>
          <div className="mt-1 text-center">
            <span className="inline-block px-3 py-0.5 rounded-full bg-white/90 text-xs font-black text-slate-700 shadow">
              {nameOf(lead)} Lv.{lead.owned.level}
            </span>
            {lead.owned.shiny && (
              <span className="ml-1 inline-block px-2 py-0.5 rounded-full bg-yellow-200/95 text-[10px] font-black text-yellow-800 shadow">✦ ひかりのこ</span>
            )}
            {lead.owned.god ? (
              <span className="ml-1 inline-block px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 via-fuchsia-500 to-sky-500 text-[10px] font-black text-white shadow">✦ GOD</span>
            ) : lead.owned.hell && (
              <span className="ml-1 inline-block px-2 py-0.5 rounded-full bg-red-600/95 text-[10px] font-black text-white shadow">🔥 HELL</span>
            )}
            {(lead.owned.powers ?? []).map(p => (
              <span key={p.id} className="ml-1 mt-0.5 inline-block px-2 py-0.5 rounded-full bg-amber-100/95 text-[10px] font-black text-amber-800 shadow" title={powerEffect(p)}>
                {powerLabel(p)}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* トレーナー */}
      {setup.kind !== 'wild' && setup.trainerSprite && phase === 'intro' && (
        <img
          src={getNpcSprite(setup.trainerSprite)}
          alt={setup.trainerName}
          className="absolute right-[6%] bottom-[8%] w-[26%] max-w-[210px] drop-shadow-2xl"
          onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0'; }}
        />
      )}

      {flash === 'hit' && (
        <div className="absolute inset-0 bg-white/45 pointer-events-none animate-ping" />
      )}
      {powerNote && (
        <div className="pointer-events-none absolute left-1/2 top-3 z-[100] -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-4 py-1.5 text-sm font-black text-amber-950 shadow-lg">
          {powerNote}
        </div>
      )}
      {flash === 'hurt' && (
        <div className="absolute inset-0 bg-rose-500/25 pointer-events-none" />
      )}
      {god && (
        <div
          data-testid="god-badge"
          className="pointer-events-none absolute left-1/2 top-14 z-[30] -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-white px-4 py-1 text-xs font-black text-white shadow-lg sm:text-sm"
          style={{ background: GOD_STAGES[godStage].color }}
        >
          {GOD_STAGES[godStage].badge} ―― {GOD_STAGES[godStage].name}
        </div>
      )}
    </div>
  );

  const ballCount = (save.items.ball ?? 0) + (save.items.greatball ?? 0);
  const toolCount = (save.items.potion ?? 0) + (save.items.revive ?? 0) + (save.items.scroll ?? 0);
  const downIdx = hps.map((h, i) => (h <= 0 ? i : -1)).filter(i => i >= 0);

  /** どうぐぶくろ（ボールを えらぶ / どうぐを えらぶ） */
  const BagPanel = bag === 'none' ? null : (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-3" onClick={() => setBag('none')}>
      <div className="w-full max-w-xl rounded-3xl bg-white p-4 sm:p-5 shadow-2xl space-y-3" onClick={e => e.stopPropagation()}>
        <h3 className="text-xl font-black text-slate-800">{bag === 'ball' ? '⚪ どのボールを なげる？' : '🎒 どうぐを えらぶ'}</h3>
        {bag === 'ball' && (['ball', 'greatball'] as const).map(id => (
          <button
            key={id}
            onClick={() => { setBag('none'); throwBall(id); }}
            disabled={(save.items[id] ?? 0) <= 0}
            className="w-full flex items-center gap-3 rounded-2xl border-4 border-amber-200 bg-amber-50 disabled:opacity-40 p-3 text-left active:scale-[0.98]"
          >
            <span className="text-3xl">{ITEMS[id].icon}</span>
            <span className="flex-1 min-w-0">
              <span className="block font-black text-slate-800">{ITEMS[id].name}（{save.items[id] ?? 0}こ）</span>
              <span className="block text-xs font-bold text-slate-500">{id === 'greatball' ? 'サンスウボールより つかまえやすい' : 'いちばん ふつうの ボール'}</span>
            </span>
          </button>
        ))}
        {bag === 'tool' && (
          <>
            <button
              onClick={() => useTool('potion')}
              disabled={(save.items.potion ?? 0) <= 0 || hp >= activeMaxHp}
              className="w-full flex items-center gap-3 rounded-2xl border-4 border-emerald-200 bg-emerald-50 disabled:opacity-40 p-3 text-left active:scale-[0.98]"
            >
              <span className="text-3xl">{ITEMS.potion.icon}</span>
              <span className="flex-1 min-w-0">
                <span className="block font-black text-slate-800">{ITEMS.potion.name}（{save.items.potion ?? 0}こ）</span>
                <span className="block text-xs font-bold text-slate-500">{hp >= activeMaxHp ? 'HPは まんたんだよ' : `${nameOf(active)} の HPを 30 かいふく`}</span>
              </span>
            </button>
            {downIdx.length === 0 ? (
              <div className="flex items-center gap-3 rounded-2xl border-4 border-sky-100 bg-sky-50 opacity-40 p-3">
                <span className="text-3xl">{ITEMS.revive.icon}</span>
                <span className="font-black text-slate-800">{ITEMS.revive.name}（{save.items.revive ?? 0}こ）— たおれた なかまが いない</span>
              </div>
            ) : downIdx.map(i => (
              <button
                key={i}
                onClick={() => useTool('revive', i)}
                disabled={(save.items.revive ?? 0) <= 0}
                className="w-full flex items-center gap-3 rounded-2xl border-4 border-sky-200 bg-sky-50 disabled:opacity-40 p-3 text-left active:scale-[0.98]"
              >
                <span className="text-3xl">{ITEMS.revive.icon}</span>
                <span className="flex-1 min-w-0">
                  <span className="block font-black text-slate-800">{ITEMS.revive.name}（{save.items.revive ?? 0}こ）</span>
                  <span className="block text-xs font-bold text-slate-500">{nameOf(party[i])} を HP はんぶんで ふっかつ</span>
                </span>
              </button>
            ))}
            <button
              onClick={() => useTool('scroll')}
              disabled={(save.items.scroll ?? 0) <= 0 || scrollUsed}
              className="w-full flex items-center gap-3 rounded-2xl border-4 border-violet-200 bg-violet-50 disabled:opacity-40 p-3 text-left active:scale-[0.98]"
            >
              <span className="text-3xl">{ITEMS.scroll.icon}</span>
              <span className="flex-1 min-w-0">
                <span className="block font-black text-slate-800">{ITEMS.scroll.name}（{save.items.scroll ?? 0}こ）</span>
                <span className="block text-xs font-bold text-slate-500">{scrollUsed ? 'このバトルでは もう つかった' : 'このバトルの けいけんちが 1.5ばい'}</span>
              </span>
            </button>
            {(save.items.charm ?? 0) > 0 && (
              <p className="text-xs font-bold text-slate-500">🧿 ふくしゅうのおまもり {save.items.charm}こ：まちがえたとき じどうで 1回 まもってくれるよ</p>
            )}
          </>
        )}
        <button onClick={() => setBag('none')} className="w-full py-3 rounded-2xl bg-slate-200 font-black text-slate-700">もどる</button>
      </div>
    </div>
  );

  const CommandMenu = (
    <div className="grid grid-cols-2 gap-3 p-3 sm:p-4">
      <button
        onClick={() => { setPhase('question'); startedAt.current = Date.now(); }}
        className="rounded-2xl bg-rose-500 hover:bg-rose-400 active:scale-95 transition text-white font-black text-2xl sm:text-3xl py-5 shadow-lg border-4 border-white/70"
      >
        ⚔ たたかう
        <span className="block text-xs font-bold opacity-90 mt-1">もんだいに こたえる</span>
      </button>
      <button
        onClick={() => setBag('ball')}
        disabled={!setup.catchable || ballCount <= 0}
        className="rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:bg-slate-300 disabled:text-slate-500 active:scale-95 transition text-amber-950 font-black text-2xl sm:text-3xl py-5 shadow-lg border-4 border-white/70"
      >
        ⚪ ボール
        <span className="block text-xs font-bold opacity-90 mt-1">
          {setup.catchable ? `のこり ${ballCount}こ` : 'ここでは つかえない'}
        </span>
      </button>
      <button
        onClick={() => setBag('tool')}
        disabled={toolCount <= 0 || strict}
        className="rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-300 disabled:text-slate-500 active:scale-95 transition text-white font-black text-xl sm:text-2xl py-4 shadow-lg border-4 border-white/70"
      >
        🧃 どうぐ
        <span className="block text-xs font-bold opacity-90 mt-1">
          {god ? '✦ GOD では つかえない' : champ ? '👑 チャンピオン戦では つかえない' : hell ? '🔥 HELL では つかえない' : toolCount > 0 ? `${toolCount}こ もっている` : 'どうぐが ない'}
        </span>
      </button>
      <button
        onClick={() => setConfirmingGiveUp(true)}
        className="rounded-2xl bg-slate-500 hover:bg-slate-400 active:scale-95 transition text-white font-black text-xl sm:text-2xl py-4 shadow-lg border-4 border-white/70"
      >
        {setup.kind === 'wild' ? '🏃 にげる' : '🏳 こうさんする'}
        <span className="block text-xs font-bold opacity-90 mt-1">フィールドに もどる</span>
      </button>
    </div>
  );

  const QuestionPanel = (
    <div className={`relative flex flex-col h-full min-h-0 bg-slate-900 ${attackFx ? 'adv-shake' : ''}`}>
      {/* 制限時間を超えたときの「こうげきされた」演出（赤い光・ゆれ・相手がとびかかる・文字） */}
      {attackFx && (
        <>
          {/* 問題の画面は作り直さない（筆算の とちゅうの入力を消さないため）。演出の部品だけ key で毎回やり直す */}
          <div key={`f-${attackFx.n}`} className="adv-attack-flash pointer-events-none absolute inset-0 z-[90] bg-rose-500/35" />
          <div key={`b-${attackFx.n}`} className="adv-attack-banner pointer-events-none absolute left-1/2 top-1/2 z-[100] whitespace-nowrap rounded-2xl border-4 border-white bg-rose-600 px-5 py-3 text-center text-xl font-black text-white shadow-2xl sm:text-3xl">
            {attackFx.clock ? '🔥' : '💥'} {oppDef?.name ?? 'あいて'} の こうげき！
            <span className="ml-2 text-amber-200">−{attackFx.dmg}</span>
          </div>
        </>
      )}
      {powerNote && (
        <div className="pointer-events-none absolute left-1/2 top-14 z-[100] -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-4 py-1.5 text-sm font-black text-amber-950 shadow-lg">
          {powerNote}
        </div>
      )}
      {/* 上: この問題を出しているモンスター */}
      <div className="flex items-center gap-3 px-3 py-2 bg-slate-800/90 border-b-2 border-white/10 shrink-0">
        <img
          src={oppSprite}
          alt=""
          className={`w-12 h-12 object-contain shrink-0 relative z-20 ${attackFx ? 'adv-lunge' : ''}`}
          onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0'; }}
        />
        <div className="min-w-0 flex-1">
          <p className="text-white font-black text-sm sm:text-base truncate flex items-center gap-1.5">
            <span className="truncate">{oppDef?.name} が もんだいを だしてきた！</span>
            {god && (
              <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black leading-none text-white" style={{ background: GOD_STAGES[godStage].color }}>
                {GOD_STAGES[godStage].badge}
              </span>
            )}
            {oppCaught && (
              <span
                title="すでに つかまえた モンスター"
                className="shrink-0 rounded-full bg-emerald-400 text-emerald-950 text-[9px] sm:text-[10px] font-black px-1.5 py-0.5 leading-none"
              >
                ⚪ ゲットずみ
              </span>
            )}
          </p>
          <p className="text-white/60 text-[11px] sm:text-xs truncate">
            {problem?.subTopic}
          </p>
        </div>
        {isRetry && (
          <span className="px-3 py-1 rounded-full bg-amber-400 text-amber-950 text-xs font-black shrink-0">
            もういちど チャレンジ
          </span>
        )}
        {!isRetry && hintPenalty && (
          <span className="px-3 py-1 rounded-full bg-amber-400 text-amber-950 text-xs font-black shrink-0">
            💡 ヒントずみ(こうげき ひかえめ)
          </span>
        )}
        <div className="w-28 sm:w-40 shrink-0">
          {MyHpBar}
        </div>
      </div>

      {/* 制限時間（バッジ7こから） */}
      {timeLimitOn && !showAnswer && (
        <div className="shrink-0 px-3 pt-2">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-black">
            <span className={remainSec > 0 ? 'text-white/80' : 'text-rose-300'}>
              {remainSec > 0
                ? `${god ? `${GOD_STAGES[godStage].badge} ` : champ ? '👑 ' : hell ? '🔥 HELL ' : ''}⏱ のこり ${Math.ceil(remainSec)}びょう`
                : `⏱ じかんぎれ！ ${oppDef?.name ?? 'あいて'}が ${TIME_ATTACK_EVERY_SEC}びょうごとに こうげきしてくる`}
            </span>
            <span className="text-white/50">せいげん {limitSec}びょう</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-white/15 overflow-hidden">
            <div
              className={`h-full rounded-full transition-[width] duration-200 ${
                remainSec / limitSec > 0.5 ? 'bg-emerald-400' : remainSec / limitSec > 0.2 ? 'bg-amber-400' : 'bg-rose-500'
              }`}
              style={{ width: `${Math.max(0, Math.min(100, (remainSec / limitSec) * 100))}%` }}
            />
          </div>
        </div>
      )}

      {/* 中: iPadを横に持ったとき、左に問題・右に入力が並ぶようにする。
          縦に細長い端末では自動的に上下に積まれる。 */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:gap-3 p-2 sm:p-3 text-white">
        {/* 問題 */}
        {/* 上下中央ぞろえ(items-center)を、スクロールする枠そのものではなく
            内側の min-h-full なラッパーに掛けている。枠に直接 items-center を
            付けると、問題文が枠より高いときに はみ出した「上側」へスクロールで
            到達できなくなる(実際に問題文の先頭が読めない不具合が出ていた)。
            この形なら、短い問題は中央ぞろえのまま・長い問題は上から表示される。 */}
        <div className="flex-1 min-h-0 overflow-y-auto rounded-2xl bg-slate-950/50">
          <div className="min-h-full p-3 sm:p-4 flex items-center justify-center">
          {/* 小4が読みやすいよう、バトル中の問題文は練習モードより一回り大きくする */}
            <div className="mx-auto w-full max-w-3xl battle-question">
              <ProblemQuestionView
                currentProblem={problem}
                problemData={problemData}
                userAnswer={userAnswer}
                setUserAnswer={setUserAnswer}
                showAnswer={showAnswer}
                problemViewRef={problemViewRef}
                guidedDisplayProblem={guidedDisplayProblem}
                handleGuidedComplete={handleGuidedComplete}
                guidedKey={`${oppIndex}-${qIndex}-${isRetry}-${masterModeOn}`}
              />
            </div>
          </div>
        </div>

        {/* 解答らんとキーパッド。練習モードとまったく同じ入力経路を使う。 */}
        <div className="shrink-0 lg:w-[380px] xl:w-[420px] mt-2 lg:mt-0 flex flex-col gap-2 overflow-y-auto">
          <ProblemAnswerPad
            currentProblem={problem}
            problemData={problemData}
            userAnswer={userAnswer}
            setUserAnswer={setUserAnswer}
            showAnswer={showAnswer}
            keypadLayout={keypadLayout}
            problemViewRef={problemViewRef}
            theme="battle"
            onSubmit={submit}
          />
          {/* 筆算などの「マスターモード」。練習モードと同じ切りかえを出す。 */}
          {supportsMasterMode && (
            <button
              onClick={() => setMasterModeOn(v => !v)}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl border-2 font-black text-sm transition ${
                masterModeOn
                  ? 'bg-amber-400 border-amber-200 text-amber-950'
                  : 'bg-slate-800 border-slate-600 text-slate-300'
              }`}
              title="ONにするとヒントなしで、最後にまとめて答え合わせします"
            >
              👑 マスターモード {masterModeOn ? 'ON' : 'OFF'}
            </button>
          )}
        </div>
      </div>

      {/* 下: 決定ボタン */}
      <div className="shrink-0 p-2 sm:p-3 bg-slate-800/90 border-t-2 border-white/10 flex items-center gap-2">
        {hint && !strict && (
          <button
            onClick={openHintVoluntarily}
            title={
              hintPenalty
                ? 'ヒントを見たので、せいかいしても こうげきが 弱くなるよ'
                : ability === 'hint' && !usedAbility.current.hint
                  ? 'とくせい「ものしり」で 1回だけ タダで 見られるよ'
                  : 'ヒントを見ると、せいかいしても こうげきが 弱くなるよ'
            }
            className="px-5 py-3 rounded-xl bg-amber-400 text-amber-950 font-black text-sm sm:text-base shadow active:scale-95 shrink-0"
          >
            💡 ヒント{hintPenalty ? '(使用ずみ)' : ''}
          </button>
        )}
        {hint && !strict && hintWouldPenalize && (save.items.hintbook ?? 0) > 0 && (
          <button
            onClick={openHintWithBook}
            title="ヒントのしおりを 1まい つかうと、こうげきが よわくならないよ"
            className="px-3 py-3 rounded-xl bg-emerald-400 text-emerald-950 font-black text-xs sm:text-sm shadow active:scale-95 shrink-0"
          >
            🔖 しおりで ヒント（{save.items.hintbook}）
          </button>
        )}
        {problem?.type !== 'guided' && (
          <button
            onClick={submit}
            disabled={showAnswer || (!userAnswer && problem?.type !== 'proof')}
            className="flex-1 py-3 sm:py-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-600 disabled:text-slate-400 text-white font-black text-xl sm:text-2xl shadow-lg active:scale-95 transition"
          >
            ⚔ こうげき！
          </button>
        )}
        {problem?.type !== 'guided' && (
          <button
            onClick={giveUp}
            disabled={showAnswer}
            title="正解と 解説を 見る(不正解あつかいになるよ)"
            className="px-4 py-3 rounded-xl bg-slate-600 hover:bg-slate-500 disabled:bg-slate-700 disabled:text-slate-500 text-slate-100 font-black text-xs sm:text-sm shadow active:scale-95 shrink-0"
          >
            🤔 わからない
          </button>
        )}
      </div>
    </div>
  );

  /**
   * 正誤の表示。まちがえたときは、練習モードとまったく同じ解説パネル
   * (ProblemResultDisplay)をそのまま出す。ここを自前の簡易表示にすると
   * 「バトルだと解説が出ない」という学習上いちばん困る差が生まれる。
   */
  const ResultOverlay = (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-3 sm:p-4 overflow-y-auto">
      <div
        className={`w-full max-w-3xl rounded-3xl border-8 bg-white p-4 sm:p-6 shadow-2xl ${wasCorrect ? 'border-emerald-400' : 'border-rose-400'}`}
      >
        <p className={`text-3xl sm:text-4xl font-black text-center ${wasCorrect ? 'text-emerald-500' : 'text-rose-500'}`}>
          {wasCorrect ? 'せいかい！' : 'ざんねん…'}
        </p>
        <p className="mt-1 text-base sm:text-lg font-bold text-slate-700 text-center">
          {wasCorrect
            ? `${oppDef?.name} に こうげきが ヒット！`
            : isRetry || strict
              ? 'つぎの もんだいへ いこう。'
              : 'かいせつを 見て、もういちど やってみよう！'}
        </p>
        {wasCorrect && typeMult !== 1 && (
          <p className={`mt-1 text-center text-base font-black ${typeMult > 1 ? 'text-emerald-600' : 'text-slate-500'}`}>
            {getTypeMatchupLabel(typeMult)}
          </p>
        )}
        {wasCorrect && (isRetry || hintPenalty) && (
          <p className="mt-1 text-center text-sm font-black text-amber-600">
            {hintPenalty && !isRetry
              ? '💡 ヒントを見たので、こうげきが 弱くなったよ。'
              : '🔄 もういちどの ちょうせんなので、こうげきが 弱くなったよ。'}
          </p>
        )}
        {!wasCorrect && charmFired.current && (
          <p className="mt-1 text-center text-sm font-black text-sky-600">
            🧿 ふくしゅうのおまもりが まもってくれた！ ダメージを うけなかったよ。
          </p>
        )}

        {/* 練習モードと同じ、正解・自分の解答・解説の一覧 */}
        <div className="mt-4 max-h-[45vh] overflow-y-auto rounded-2xl bg-slate-900 p-2">
          <ProblemResultDisplay
            showAnswer={showAnswer}
            problemData={problem}
            result={wasCorrect ? 'correct' : 'incorrect'}
            userAnswer={userAnswer}
            timeTaken={null}
            score={null}
            hint={hint ?? undefined}
            hideAnswerGrid={problem?.type === 'guided'}
            getResultRingColor={() => (wasCorrect ? 'border-emerald-400' : 'border-red-500')}
          />
        </div>

        {!wasCorrect && (isRetry || strict) && (
          <p className="mt-3 text-sm font-bold text-slate-500 text-center">
            この もんだいは「ふくしゅうモード」に 入れておいたよ。
          </p>
        )}
        <button
          onClick={proceed}
          className="mt-5 w-full py-4 rounded-2xl bg-slate-800 text-white font-black text-xl sm:text-2xl shadow active:scale-95"
        >
          {wasCorrect || isRetry || strict ? 'つぎへ ▶' : 'もういちど やってみる ▶'}
        </button>
      </div>
    </div>
  );

  // 相手モンスターのとくせい・タイプを見せる小さなカード
  const InfoChip = oppDef && (
    <div className="absolute left-2 bottom-2 z-20 flex items-center gap-2">
      <span
        className="px-3 py-1 rounded-full text-white text-xs font-black shadow"
        style={{ backgroundColor: ELEMENTS[oppDef.type].color }}
      >
        {ELEMENTS[oppDef.type].icon} {ELEMENTS[oppDef.type].name}タイプ
      </span>
      {lead && (
        <span className="px-3 py-1 rounded-full bg-white/90 text-slate-700 text-xs font-black shadow">
          とくせい {ABILITIES[lead.def.ability].icon} {ABILITIES[lead.def.ability].name}
        </span>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 bg-slate-900 flex flex-col">
      {phase === 'question' ? (
        QuestionPanel
      ) : (
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div className="relative flex-1 min-h-0">
            {Stage}
            {StatusBar}
            {InfoChip}
            {phase === 'catch' && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/40">
                <div className="text-7xl animate-bounce">⚪</div>
              </div>
            )}
          </div>
          <div className="shrink-0 bg-slate-800">
            {phase === 'command' && CommandMenu}
          </div>
        </div>
      )}

      {phase === 'result' && ResultOverlay}
      {phase === 'command' && BagPanel}

      {phase === 'intro' && (
        <DialogueBox
          lines={message}
          speaker={setup.kind === 'wild' ? undefined : setup.trainerName}
          portrait={setup.trainerSprite ? getNpcSprite(setup.trainerSprite) : undefined}
          accent={accent}
          onDone={() => setPhase('command')}
        />
      )}
      {phase === 'faint' && (
        <DialogueBox lines={message} accent={accent} onDone={afterFaint} />
      )}
      {phase === 'escape' && (
        <DialogueBox
          lines={message}
          speaker={setup.kind === 'wild' ? undefined : setup.trainerName}
          portrait={setup.trainerSprite ? getNpcSprite(setup.trainerSprite) : undefined}
          accent={accent}
          onDone={() => finish(false, false, false, true)}
        />
      )}
      {phase === 'win' && (
        <DialogueBox
          lines={message}
          speaker={setup.kind === 'wild' ? undefined : setup.trainerName}
          portrait={setup.trainerSprite ? getNpcSprite(setup.trainerSprite) : undefined}
          accent="#22c55e"
          onDone={() => finish(true)}
        />
      )}
      {phase === 'lose' && (
        <DialogueBox
          lines={[
            'めのまえが まっくらに なった……',
            'いちばん近い かいふく所まで もどってきた。',
            'だいじょうぶ。なんども ちょうせんできるよ！',
          ]}
          accent="#f43f5e"
          onDone={() => finish(false, false, true)}
        />
      )}

      {hintOpen && hint && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setHintOpen(false)}
        >
          <div className="w-full max-w-2xl rounded-3xl bg-white border-8 border-amber-400 p-6 shadow-2xl">
            <h3 className="text-2xl font-black text-amber-600 mb-3">💡 ヒント</h3>
            <div className="space-y-2 text-lg font-bold text-slate-700 leading-relaxed">
              {(Array.isArray(hint) ? hint : [hint]).map((h, i) => (
                <p key={i}><FractionText text={h} /></p>
              ))}
            </div>
            <button className="mt-5 w-full py-3 rounded-2xl bg-amber-400 text-amber-950 font-black text-xl">
              とじる
            </button>
          </div>
        </div>
      )}

      {confirmingGiveUp && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setConfirmingGiveUp(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white border-8 border-slate-400 p-6 shadow-2xl text-center"
            onClick={e => e.stopPropagation()}
          >
            <p className="text-2xl mb-2">
              {setup.kind === 'wild' ? '🏃' : '🏳'}
            </p>
            <h3 className="text-xl font-black text-slate-800 mb-2">
              {setup.kind === 'wild' ? 'にげますか？' : 'こうさんしますか？'}
            </h3>
            <p className="text-sm font-bold text-slate-500 mb-5">
              ごほうびは もらえないけど、いつでも また ちょうせんできるよ。
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setConfirmingGiveUp(false)}
                className="py-3 rounded-2xl bg-slate-200 text-slate-700 font-black text-lg active:scale-95 transition"
              >
                もどる
              </button>
              <button
                onClick={() => { setConfirmingGiveUp(false); flee(); }}
                className="py-3 rounded-2xl bg-rose-500 text-white font-black text-lg active:scale-95 transition"
              >
                {setup.kind === 'wild' ? 'にげる' : 'こうさんする'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BattleScreen;
