/**
 * AdventureMode.tsx — 3Dアドベンチャー「ナンバーランド」の入口。
 *
 * 画面のきりかえ(フィールド / バトル / 図鑑 / てもち / マップ / ショップ / リーグ)と、
 * NPCとの会話・イベント進行をまとめている。学習データ(問題・採点・SRS・学習記録)は
 * すべて既存のものをそのまま使い、このモードは「入れもの」に徹している。
 */
import { SANMON_RULES, SANMON_UNITS, sanmonTownKeyOf, type SanmonUnitProgress } from 'learning-app-kit/sanmon';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BattleResultSummary, BattleSetup, FieldNpcDef, TownDef,
} from '../../data/adventure/adventureTypes';
import type { ItemId } from '../../data/adventure/adventureTypes';
import { TOWNS, SPAWN, BADGE_NAMES, getTown } from '../../data/adventure/towns';
import { MONSTERS_BY_UNIT, BOSS_BY_UNIT, getMonster, getMonsterSprite } from '../../data/adventure/monsters';
import { battleProblems } from '../../data';
import { ELEMENTS } from '../../data/adventure/elements';
import { CHAMPION, ELITE_FOUR, RIVALS, getNpcSprite } from '../../data/adventure/people';
import {
  useAdventureStore, getPartyMonsters, canChallengeLeague, gymProgress, earnedAdventureTitles,
  shrinesInTown, readyShrineIds, pendingTeamChapter, canEnterHideout, evolvableInParty,
  ambushCondition, kidnappedInTown, pickKidnapCandidate, scaledOpponentLevel, legendOpponentLevel, partyHpTotals,
} from '../../store/adventureStore';
import { missingLines } from '../../data/adventure/gymRequirements';
import { getLegend, legendsInTown } from '../../data/adventure/legends';
import { requestSaveCheckpoint } from '../../services/portal';
import { isLegendHell } from '../../data/adventure/legendHell';
import { GOD_LEGEND_ID, GOD_REWARD, GOD_APPS, GOD_MARK_MULT, godLockedToday, jstDay } from '../../data/adventure/legendGod';
import { prefetchAppRounds } from '../../services/appRounds';
import {
  TEAM_MEMBERS, TEAM_HIDEOUT, TEAM_CHAPTERS,
  AMBUSH_LINES, rescueLines, HIDEOUT_SKIP_SHARD_COST, HIDEOUT_SKIP_LINES,
} from '../../data/adventure/team';
import {
  LEAGUE_TOWN, LEAGUE_SPAWN, buildLeagueNpcs, leagueCorridor, isLeagueBattle, bannedInLeague, leagueBanLines,
} from '../../data/adventure/league';
import { CHAMP_LEVEL, CHAMP_MIN_DIFFICULTY, CHAMP_UNITS, LEAGUE_STREAK } from '../../data/adventure/leagueRun';
import FieldScene, { type FieldControl } from './field/FieldScene';
import { playFieldBgm, muteFieldBgm, stopAllBgm, isBgmMuted, setBgmMuted } from './audio/bgm';
import { ActionButton, VirtualPad } from './ui/VirtualPad';
import { DialogueBox } from './ui/DialogueBox';
import BattleScreen from './BattleScreen';
import TitleScreen from './TitleScreen';
import { DexScreen, MapScreen, PartyScreen, ShopScreen, TrainerCardScreen } from './MenuScreens';
import { GachaScreen } from './GachaScreen';
import { LEARNING_REWARDS } from '../../data/adventure/gacha';
import SaveSlotsModal from './SaveSlotsModal';
import DojoScreen from './DojoScreen';
import { useForgetting } from '../../services/dueState';
import { forgettingByUnit } from '../../services/forgettingCore';
import { unitOfSubtopic } from '../../utils/subtopicUnit';
import { dojoAvailable, prefetchDojo } from '../../services/dojo';
import type { AppMasteryByUnit } from '../../utils/shrineMastery';

interface Props {
  onExit: () => void;
  /** 先生が管理画面でロックした単元 */
  lockedUnits: Set<string>;
  /** 町ごとの「あと どれだけ」（learning-app-kit の sanmonUnits）。マップで 開く条件を見せる */
  unitProgress?: SanmonUnitProgress[];
  /** MPの残高と加算(既存の progressionStore につなぐ) */
  mathPoints: number;
  onAddMathPoints: (n: number) => void;
  onSpendMathPoints: (n: number) => boolean;
  /** 児童のログイン名(なまえの初期値に使う) */
  defaultName?: string;
  /**
   * バトルを始める前に スタミナを使う（学級ポータル）。足りなければ ok=false で、バトルは始めない。
   * 各単元アプリで練習した分がスタミナになる（learning-app-kit/sanmon）。
   */
  onRequestBattle?: (reason: string) => Promise<{ ok: boolean; message?: string }>;
  /**
   * 単元アプリ（＋スタミナ道場）で熟達した割合（単元名 → 割合・項目数）。祠の条件を、SANMON の中の熟達か これのどちらかで満たせる（2026-12-10）。
   * 名乗っていないときは 空（祠は SANMON の中の熟達だけ）。祠の状態を出す所は すべて これを渡す。
   */
  appMastery?: AppMasteryByUnit;
  /**
   * スタミナ（学級ポータルで名乗っているときだけ）。共通と、町ごと（kit の SANMON_UNITS の key → その町で使える分）。
   * 町のバトルは 町 → 共通 の順に使う（2026-11-09）。
   * noCommon：おためし・体験（端末の台帳。2026-11-26）。共通スタミナは無く、町のスタミナだけ。
   */
  stamina?: { common: number; towns: Record<string, number>; costOf?: (townKey: string | null) => number; noCommon?: boolean };
  /** スタミナ道場を とじたとき（スタミナを読みなおす） */
  onStaminaChanged?: () => void;
  /** 地図を開いた（まだ ひらいていない町が あれば、町の条件を 静かに 読みなおす。地図は 待たずに 開く） */
  onOpenMap?: () => void;
}

type Overlay = 'none' | 'dex' | 'party' | 'map' | 'shop' | 'card' | 'save' | 'gacha' | 'dojo';

interface Dialogue {
  speaker?: string;
  portrait?: string;
  lines: string[];
  accent?: string;
  onDone: () => void;
}

/** ジムリーダーに勝った町で、草むらにボスモンスターが出る確率（2026-11-12。10回に1回） */
const BOSS_WILD_RATE = 0.1;

const AdventureMode: React.FC<Props> = ({
  onExit, lockedUnits, unitProgress, mathPoints, onAddMathPoints, onSpendMathPoints, defaultName, onRequestBattle, appMastery, stamina, onStaminaChanged, onOpenMap,
}) => {
  const save = useAdventureStore(s => s.save);
  const store = useAdventureStore();
  const partyHp = partyHpTotals(save);
  // わすれかけ（サーバの期限。名乗っている子だけ）：単元ごとの数。町の HUD と 祠に出す
  const { view: dueView } = useForgetting();
  const forgetByUnit = forgettingByUnit(dueView, unitOfSubtopic);

  const [overlay, setOverlay] = useState<Overlay>('none');
  const [bgmMuted, setBgmMutedState] = useState(() => isBgmMuted());
  const toggleBgmMuted = useCallback(() => {
    setBgmMutedState(prev => {
      const next = !prev;
      setBgmMuted(next);
      return next;
    });
  }, []);
  const [battle, setBattle] = useState<BattleSetup | null>(null);
  /** リーグで 負けた回数（かわると 回廊を 作りなおして 入り口に 立つ） */
  const [leagueTry, setLeagueTry] = useState(0);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  /**
   * バトルを始める入口。すべてのバトル（野生・トレーナー・ジム・リーグ・伝説・テキトウ団）はここを通す。
   * スタミナが足りなければ、そのことを ことばで知らせて始めない。
   */
  const requestingRef = useRef(false);
  const startBattle = useCallback((raw: BattleSetup) => {
    // 敵のレベルを 手持ちの育ちぐあい・バッジの数に合わせて引き上げる（2026-11-12。伝説・幻は そのまま）
    // 伝説・幻は「決めてあるレベル」と「手持ちの平均＋10」の高い方（いつも一段えらい。2026-11-12）
    const cur = useAdventureStore.getState().save;
    // ナンバーリーグは 伝説・幻を つかえない（2026-12-23）。スタミナを つかう前に 止めて、てもちの画面を ひらく
    if (isLeagueBattle(raw.kind)) {
      const banned = getPartyMonsters(cur).filter(p => bannedInLeague(p.def.id)).map(p => p.def.name);
      const lines = leagueBanLines(banned, cur.owned.some(o => !bannedInLeague(o.defId)));
      if (lines) {
        setDialogue({ speaker: 'ナンバーリーグの きまり', lines, onDone: () => { setDialogue(null); setOverlay('party'); } });
        return;
      }
    }
    const isLegend = raw.kind === 'legend' || raw.kind === 'legend-wild';
    // ナンバリオン GOD：祠で あらわれる ナンバリオンは いつも GOD（2026-12-21。HELL の さらに上。かさねない）
    const isGod = raw.kind === 'legend' && raw.legendId === GOD_LEGEND_ID;
    const setup: BattleSetup = {
      ...raw,
      god: isGod,
      // 伝説 HELL：祠の伝説で、伝説・幻を5体 なかまにしたあと（2026-11-18。野生の伝説は今のまま）
      hell: raw.kind === 'legend' && !isGod && isLegendHell(cur.legends),
      opponents: raw.opponents.map(o => ({ ...o, level: isLegend ? legendOpponentLevel(cur, o.level) : scaledOpponentLevel(cur, o.level) })),
    };
    // GOD は はじまった とき に 日づけを のこす（負けた・こうさん・とちゅうで やめた、どれでも その日は おしまい）
    const begin = () => {
      if (setup.god) useAdventureStore.getState().markGodTry(jstDay());
      // リーグは しるしを のこす（バトルの とちゅうで 画面を とじても 連勝は とぎれる）
      if (isLeagueBattle(setup.kind)) useAdventureStore.getState().startLeagueBattle();
      setBattle(setup);
    };
    if (!onRequestBattle) { begin(); return; }
    if (requestingRef.current) return;
    requestingRef.current = true;
    // どの町のバトルか（町のスタミナを使う）。リーグ・アジトなど単元の無い所は共通だけ
    const townKey = sanmonTownKeyOf(getTown(setup.townId ?? '')?.unit);
    void onRequestBattle(townKey ? `${setup.kind}@${townKey}` : setup.kind).then((r) => {
      requestingRef.current = false;
      if (r.ok) begin();
      else setDialogue({ speaker: 'スタミナ', lines: [r.message ?? 'スタミナが たりないよ'], onDone: () => setDialogue(null) });
    });
  }, [onRequestBattle]);
  // リーグの バトルの とちゅうで 画面を とじていたら、連勝は とぎれる
  useEffect(() => {
    if (!useAdventureStore.getState().save.leagueBattle) return;
    useAdventureStore.getState().breakLeague();
    setDialogue({ speaker: 'ナンバーリーグの きまり', lines: ['しょうぶの とちゅうで やめたので、連勝は とぎれたよ。', '1人目から もう一度 いどもう！'], onDone: () => setDialogue(null) });
  }, []);
  const [nearNpc, setNearNpc] = useState<FieldNpcDef | null>(null);
  /** テキトウ団の下っ端。フィールドに1体だけ、時間経過でランダムに現れて追ってくる。 */
  const [ambush, setAmbush] = useState<{ id: string; sprite: string; x: number; z: number } | null>(null);
  /** フィールドにまれに現れる、巨大な伝説モンスターの「おためし」遭遇。 */
  const [legendWander, setLegendWander] = useState<
    { id: string; defId: string; color: string; x: number; z: number } | null
  >(null);
  /** 直前に持っていた称号ID。増えたぶんだけ「もらった」と知らせる。 */
  const knownTitles = useRef<Set<string> | null>(null);
  const [titleToast, setTitleToast] = useState<{ icon: string; name: string } | null>(null);
  /** 進化の演出(バトル後にかぶせて出す) */
  const [evolveEffect, setEvolveEffect] =
    useState<{ from: string; to: string; name: string } | null>(null);

  const control = useRef<FieldControl>({
    moveX: 0, moveY: 0, target: null,
    pos: { x: 0, z: 0 }, nearNpc: null, enabled: true,
  });

  // 矢印キーでの移動(バーチャルパッドと同じ control.moveX/moveY を更新する)。
  // 斜め入力(例: ↑+→)はパッドと同じく合成ベクトルの長さを1に正規化し、
  // 斜め移動だけ速くなってしまわないようにする。
  useEffect(() => {
    const ARROW_KEYS: Record<string, true> = {
      ArrowUp: true, ArrowDown: true, ArrowLeft: true, ArrowRight: true,
    };
    const pressed = new Set<string>();
    const applyKeys = () => {
      if (!control.current.enabled) return;
      let dx = (pressed.has('ArrowRight') ? 1 : 0) - (pressed.has('ArrowLeft') ? 1 : 0);
      let dy = (pressed.has('ArrowDown') ? 1 : 0) - (pressed.has('ArrowUp') ? 1 : 0);
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        dx /= len; dy /= len;
        control.current.target = null;
      }
      control.current.moveX = dx;
      control.current.moveY = dy;
    };
    const isTypingTarget = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    const onKeyDown = (e: KeyboardEvent) => {
      if (!ARROW_KEYS[e.key] || isTypingTarget(e.target)) return;
      e.preventDefault();
      pressed.add(e.key);
      applyKeys();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (!ARROW_KEYS[e.key]) return;
      pressed.delete(e.key);
      applyKeys();
    };
    const onBlur = () => { pressed.clear(); applyKeys(); };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // いちど「挑める」になった祠は 閉じない（2026-12-11 先生と決めた）。単元アプリの熟達が まちがいで 0 に戻っても 祠は ひらいたまま。
  // 条件が変わりうるとき（バッジ・つかまえた数・仲間・アプリ側の熟達）だけ 数えなおして、増えた分だけ 覚える（markShrinesReady）
  useEffect(() => {
    if (!save.started) return;
    useAdventureStore.getState().markShrinesReady(readyShrineIds(save, appMastery));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save.started, save.townId, save.badges.length, save.dexCaught.length, save.legends.length, save.champion, appMastery]);

  const town: TownDef = useMemo(
    () => (save.townId === LEAGUE_TOWN.id ? LEAGUE_TOWN : getTown(save.townId) ?? TOWNS[0]),
    [save.townId],
  );
  const inLeague = town.id === LEAGUE_TOWN.id;
  // 町に入って少しあとに、その町の道場で使う解答画面を読みこんでおく（道場を開いたときに待たない。2026-11-20）
  useEffect(() => {
    if (!stamina) return;
    const key = sanmonTownKeyOf(town.unit);
    if (!key) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const run = () => prefetchDojo(key);
    if (w.requestIdleCallback) { const id = w.requestIdleCallback(run, { timeout: 4000 }); return () => w.cancelIdleCallback?.(id); }
    const t = setTimeout(run, 2000);
    return () => clearTimeout(t);
  }, [stamina ? town.unit : null]);

  // 町のBGM。バトル中は鳴らしっぱなしのまま無音にするだけにして、バトルが
  // 終わったとき(battle が null に戻ったとき)に音量をもとに戻す。
  // これで、バトルのたびに町の曲が頭出しされることがなくなる。
  // 野生の伝説が出現しているあいだも、姿を見せた時点で無音にする
  // (バトルが始まる前から「何かがいる」空気を出すため)。
  useEffect(() => {
    if (!save.started) return;
    if (battle || legendWander) { muteFieldBgm(); return; }
    playFieldBgm(town.unit);
  }, [town.unit, battle, save.started, legendWander]);

  // アドベンチャーそのものを抜けるとき(メインメニューに戻るとき)は、
  // 町の曲・バトル曲を問わず必ず止める。
  useEffect(() => () => stopAllBgm(), []);

  /** リーグの回廊のかたち(扉の開き具合)。町にいるときは undefined。 */
  const corridor = useMemo(
    () => (inLeague ? leagueCorridor(save.leagueProgress) : undefined),
    [inLeague, save.leagueProgress],
  );

  // ロックされている町にいたら、行ける町へ移す(先生が途中でロックした場合の保険)
  useEffect(() => {
    if (!save.started || inLeague) return;
    if (lockedUnits.has(town.unit)) {
      const open = TOWNS.find(t => !lockedUnits.has(t.unit));
      if (open) {
        store.setTown(open.id);
        setDialogue({
          lines: [
            'この町は、まだ ひらいていないみたい。単元の アプリで がんばると ひらくよ。',
            `${open.name} に もどってきたよ。`,
          ],
          accent: '#f59e0b',
          onDone: () => setDialogue(null),
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [town.unit, lockedUnits, save.started]);

  // 町に初めて来たときの導入テキスト
  useEffect(() => {
    if (!save.started) return;
    if (store.markEvent(`intro:${town.id}`)) {
      setDialogue({
        speaker: town.name,
        accent: ELEMENTS[town.type].color,
        lines: town.intro,
        onDone: () => setDialogue(null),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [town.id, save.started]);

  // 称号の新規獲得を見つけて知らせる(バトル終了などで実績が動いたとき)
  useEffect(() => {
    const now = earnedAdventureTitles(save);
    const ids = new Set(now.map(t => t.id));
    if (knownTitles.current === null) {
      // 初回はいまの状態を覚えるだけ(過去ぶんを一度に出さない)
      knownTitles.current = ids;
      return;
    }
    const fresh = now.filter(t => !knownTitles.current!.has(t.id));
    knownTitles.current = ids;
    if (fresh.length > 0) {
      const t = fresh[fresh.length - 1];
      setTitleToast({ icon: t.icon, name: t.name });
      window.setTimeout(() => setTitleToast(null), 4200);
    }
  }, [save.badges.length, save.owned.length, save.defeatedNpcs.length, save.leagueProgress, save.champion, save]);

  // 会話中・バトル中・メニュー中は移動できないようにする
  const inputEnabled = !dialogue && !battle && overlay === 'none';
  useEffect(() => {
    control.current.enabled = inputEnabled;
    if (!inputEnabled) { control.current.moveX = 0; control.current.moveY = 0; control.current.target = null; }
  }, [inputEnabled]);

  // ---- テキトウ団の下っ端(待ち伏せ) ----
  // 町を移動したら、いた下っ端はリセットする(前の町を追ってこない)
  useEffect(() => { setAmbush(null); }, [town.id]);

  // タイマーのコールバックは古い save/town を掴んだままにならないよう、
  // 直近の値は ref 経由で読む(store の書きこみのたびにタイマーを作りなおさないため)。
  const ambushDeps = useRef({ save, town, battle, dialogue, overlay, ambush });
  useEffect(() => {
    ambushDeps.current = { save, town, battle, dialogue, overlay, ambush };
  });
  useEffect(() => {
    if (!save.started || inLeague) return;
    const timer = window.setInterval(() => {
      const d = ambushDeps.current;
      if (d.battle || d.dialogue || d.overlay !== 'none' || d.ambush) return;
      if (!ambushCondition(d.save, d.town)) return;
      if (Math.random() > 0.3) return;
      const half = d.town.size / 2;
      const px = control.current.pos.x, pz = control.current.pos.z;
      let x = 0, z = 0;
      for (let i = 0; i < 8; i++) {
        x = (Math.random() * 2 - 1) * (half - 2);
        z = (Math.random() * 2 - 1) * (half - 2);
        if (Math.hypot(x - px, z - pz) > 12) break;
      }
      const id = `ambush-${Date.now()}`;
      setAmbush({ id, sprite: TEAM_MEMBERS.grunt.sprite, x, z });
      // 追いつけないまま長居はさせない(あきらめて立ち去ったことにする)
      window.setTimeout(() => setAmbush(cur => (cur?.id === id ? null : cur)), 50000);
    }, 15000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save.started, inLeague, town.id]);

  // ---- 野生の伝説(まれに現れる、巨大な「おためし」遭遇) ----
  // 町を移動したら、いた伝説はリセットする(前の町を追ってこない)
  useEffect(() => { setLegendWander(null); }, [town.id]);

  const legendDeps = useRef({ save, town, battle, dialogue, overlay, legendWander });
  useEffect(() => {
    legendDeps.current = { save, town, battle, dialogue, overlay, legendWander };
  });
  useEffect(() => {
    if (!save.started || inLeague) return;
    const timer = window.setInterval(() => {
      const d = legendDeps.current;
      if (d.battle || d.dialogue || d.overlay !== 'none' || d.legendWander) return;
      // その町に(祠の)伝説がいて、まだ仲間にしていなければ候補になる
      const candidates = legendsInTown(d.town.id).filter(
        l => l.kind === 'legend' && !d.save.legends.includes(l.id),
      );
      if (candidates.length === 0) return;
      // 下っ端よりずっとまれ(数%)にしか出さない
      if (Math.random() > 0.05) return;
      const legend = candidates[Math.floor(Math.random() * candidates.length)];
      const half = d.town.size / 2;
      const px = control.current.pos.x, pz = control.current.pos.z;
      let x = 0, z = 0;
      for (let i = 0; i < 8; i++) {
        x = (Math.random() * 2 - 1) * (half - 2);
        z = (Math.random() * 2 - 1) * (half - 2);
        if (Math.hypot(x - px, z - pz) > 14) break;
      }
      const id = `legend-wander-${Date.now()}`;
      setLegendWander({ id, defId: legend.id, color: legend.shrine.color, x, z });
      // 巨大なので下っ端より長く居させる。それでも追いつけなければ、あきらめて消える。
      window.setTimeout(() => setLegendWander(cur => (cur?.id === id ? null : cur)), 70000);
    }, 20000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save.started, inLeague, town.id]);

  /** 伝説にプレイヤーが追いついたとき(近づいて調べなくても自動で起きる) */
  const handleLegendCatch = useCallback(() => {
    const wander = legendWander;
    if (!wander || battle || dialogue) return;
    const legend = getLegend(wander.defId);
    setLegendWander(null);
    if (!legend) return;
    setDialogue({
      speaker: legend.name, accent: legend.shrine.color,
      lines: [
        'とつぜん、大地が ふるえた ――',
        ...legend.awakenText,
      ],
      onDone: () => {
        setDialogue(null);
        startBattle({
          kind: 'legend-wild',
          trainerName: legend.name,
          opponents: [{ defId: legend.id, level: legend.level }],
          subtopics: legendSubtopics(legend),
          questionsPerOpponent: 4,
          catchable: false,
          townId: town.id,
          legendId: legend.id,
        });
      },
    });
  }, [legendWander, battle, dialogue, town]);

  // 自動テストから、待ち伏せ・伝説の出現を待たずに強制できるようにしておく口。
  // __adv / __advTeleport と同じく、開発ビルドにしか生えない。
  useEffect(() => {
    if (!(import.meta as any).env?.DEV) return;
    (window as any).__advForceAmbush = (dx = 6, dz = 0) => {
      const px = control.current.pos.x, pz = control.current.pos.z;
      setAmbush({ id: `ambush-test-${Date.now()}`, sprite: TEAM_MEMBERS.grunt.sprite, x: px + dx, z: pz + dz });
    };
    (window as any).__advForceLegend = (defId: string, dx = 6, dz = 0) => {
      const legend = getLegend(defId);
      if (!legend) return;
      const px = control.current.pos.x, pz = control.current.pos.z;
      setLegendWander({
        id: `legend-test-${Date.now()}`, defId: legend.id, color: legend.shrine.color,
        x: px + dx, z: pz + dz,
      });
    };
    (window as any).__advGive = (defId: string, level = 5) => store.catchMonster(defId, level);
    // 祠の伝説と すぐ たたかう・伝説を なかまにした数を ふやす（伝説 HELL の確かめ用。開発ビルドだけ）
    (window as any).__advShrineBattle = (defId: string) => {
      const legend = getLegend(defId);
      if (!legend) return;
      startBattle({
        kind: 'legend', trainerName: legend.name, opponents: [{ defId: legend.id, level: legend.level }],
        subtopics: legendSubtopics(legend), questionsPerOpponent: 5, catchable: false,
        reward: { mp: 1200, balls: 5 }, townId: town.id, legendId: legend.id,
      });
    };
    (window as any).__advAddLegend = (defId: string) => store.addLegend(defId);
    // GOD の確かめ用（開発ビルドだけ）：きょうの 日づけを けす・✦GOD を つける
    (window as any).__advGodReset = () => store.markGodTry('');
    (window as any).__advGodMark = (defId: string = GOD_LEGEND_ID) => store.markGod(defId);
    // 手持ちの先頭に 入れる・進化ずみにする（進化後の絵・伝説の大きさの確かめ用。開発ビルドだけ）
    (window as any).__advLead = (uid: string) => store.setParty([uid]);
    (window as any).__advEvolveMark = (uid: string) => store.markEvolved(uid);
    // バッジをまとめて もらう（制限時間・ボスの野生出現の確かめ用。開発ビルドだけ）
    (window as any).__advBadges = (n: number) => TOWNS.slice(0, n).forEach(t => store.awardBadge(t.id));
    // いまの町で 野生と出会う（開発ビルドだけ）
    (window as any).__advEncounter = () => handleEncounter();
    // ショップの店員さんまで歩かなくても ショップ（ガチャの入り口）を開けるように
    (window as any).__advOverlay = (o: Overlay) => setOverlay(o);
    // 町を うつる（スタミナ道場の確かめなど。ふつうは マップから）
    // リーグの n人目まで 勝った ことに する
    (window as any).__advLeague = (n: number) => { store.breakLeague(); if (n > 0) store.winLeague(n); };
    (window as any).__advTown = (id: string) => store.setTown(id);
    (window as any).__advState = () => ({
      ambush, legendWander, kidnapped: save.kidnapped, badges: save.badges, items: save.items,
      party: save.party, owned: save.owned, townId: save.townId, legends: save.legends,
      wildLegendRecognized: save.wildLegendRecognized, league: { progress: save.leagueProgress, champion: save.champion, best: save.leagueBest, battle: !!save.leagueBattle },
      // 祠・テキトウ団などの位置（テストで そばまで ワープするため）
      npcs: fieldNpcs.map(n => ({ id: n.id, kind: n.kind, x: n.x, z: n.z })),
    });
  });

  /** 下っ端がプレイヤーに追いついたとき(近づいて調べなくても自動で起きる) */
  const handleAmbushCatch = useCallback(() => {
    const grunt = ambush;
    if (!grunt || battle || dialogue) return;
    setAmbush(null);
    const pool = MONSTERS_BY_UNIT[town.unit] ?? [];
    const level = Math.max(3, town.wildLevel + 4);
    setDialogue({
      speaker: TEAM_MEMBERS.grunt.name, portrait: getNpcSprite(grunt.sprite), accent: '#f97316',
      lines: AMBUSH_LINES.encounter,
      onDone: () => {
        setDialogue(null);
        startBattle({
          kind: 'ambush',
          trainerName: TEAM_MEMBERS.grunt.name,
          trainerSprite: grunt.sprite,
          trainerAfterLines: AMBUSH_LINES.win,
          opponents: pool.length
            ? [{ defId: pool[Math.floor(Math.random() * pool.length)].id, level }]
            : [],
          questionsPerOpponent: 3,
          catchable: false,
          reward: { mp: 80 + level * 4 },
          townId: town.id,
        });
      },
    });
  }, [ambush, battle, dialogue, town]);

  // ---- 出題数の調整 ----
  // 筆算シミュレーター(division-hissan / multiplication-hissan / decimal-addsub /
  // decimal-muldiv)は1問あたりの操作数が多い(3けた×3けたなどは1問で30タップ近い)。
  // 野生3〜5問・トレーナー戦3問という一律の出題数だと、この手の単元に当たった
  // だけで1戦が極端に長くなり、子どもの根気を超えてしまう。単元の顔である
  // マスター戦(ジムリーダー)はそのまま、野生・トレーナー戦だけ少なくする。
  const SLOW_GUIDED_KINDS = new Set(['division-hissan', 'multiplication-hissan', 'decimal-addsub', 'decimal-muldiv']);
  const isSlowGuidedSubtopic = useCallback((subtopic: string | undefined): boolean => {
    if (!subtopic) return false;
    // バトルで出す問題（アプリと同じ答え方の問題があれば それ）で見る。アプリの筆算シミュレーターも重い
    const data = battleProblems(subtopic)[0]?.data as { guidedKind?: string; round?: string } | undefined;
    const guidedKind = data?.guidedKind;
    if (guidedKind === 'app-round') return /^hissan-/.test(data?.round ?? '');
    return !!guidedKind && SLOW_GUIDED_KINDS.has(guidedKind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- 野生のエンカウント ----
  const handleEncounter = useCallback(() => {
    if (battle || dialogue) return;
    const pool = MONSTERS_BY_UNIT[town.unit] ?? [];
    if (pool.length === 0) return;
    // ジムリーダー（マスター）に勝った町では、ジムリーダーだけが持っていたボスモンスターも
    // まれに野生で出る（2026-11-12 先生と決めた。BOSS_WILD_RATE）。出題はボスと同じ「その単元でいちばん難しい項目」。
    const boss = BOSS_BY_UNIT[town.unit];
    const bossAppears = !!boss && save.badges.includes(town.id) && Math.random() < BOSS_WILD_RATE;
    const def = bossAppears ? boss : pool[Math.floor(Math.random() * pool.length)];
    const level = bossAppears
      ? town.wildLevel + 5  // マスター戦のボスと同じ基準
      : Math.max(2, town.wildLevel + Math.floor(Math.random() * 3) - 1);  // 手持ち・バッジでの引き上げは startBattle で
    startBattle({
      kind: 'wild',
      opponents: [{ defId: def.id, level }],
      questionsPerOpponent: isSlowGuidedSubtopic(def.subtopic) ? 2 : 3 + Math.floor(Math.random() * 3),  // 3〜5問(重い筆算単元は2問)
      catchable: true,
      townId: town.id,
    });
  }, [battle, dialogue, town, isSlowGuidedSubtopic, save]);

  // ---- NPCに話しかける ----
  const interact = useCallback(() => {
    const npc = control.current.nearNpc;
    if (!npc || !inputEnabled) return;

    const accent = ELEMENTS[town.type].color;
    const portrait = getNpcSprite(npc.sprite);

    if (npc.kind === 'nurse') {
      store.healFull();
      setDialogue({
        speaker: npc.name, portrait, accent: '#f472b6',
        lines: npc.lines,
        onDone: () => setDialogue(null),
      });
      return;
    }
    if (npc.kind === 'shop') {
      setDialogue({
        speaker: npc.name, portrait, accent: '#7c3aed',
        lines: npc.lines,
        onDone: () => { setDialogue(null); setOverlay('shop'); },
      });
      return;
    }
    // --- スタミナ道場（2026-11-20）---
    if (npc.kind === 'training') {
      const key = sanmonTownKeyOf(town.unit);
      const hasApp = !!SANMON_UNITS.find(u => u.key === key)?.appId;
      const lines = !stamina || !dojoAvailable()
        ? [...npc.lines.slice(0, 2), '……おや、まだ 名前（ばんごう）を 入れていないようだ。', 'SOL から 名乗って 来れば、ここで しゅぎょうが できるぞ。']
        : !hasApp
          ? ['この町の もんだいは、SANMON の「れんしゅう」「ふくしゅう」で ノーミスで とくと スタミナが たまるぞ。', 'メニューの れんしゅうモードで しゅぎょうしておいで。']
          : npc.lines;
      setDialogue({
        speaker: npc.name, portrait, accent: '#d97706',
        lines,
        onDone: () => { setDialogue(null); if (stamina && dojoAvailable() && hasApp) setOverlay('dojo'); },
      });
      return;
    }
    if (npc.kind === 'villager') {
      setDialogue({
        speaker: npc.name, portrait, accent,
        lines: npc.lines,
        onDone: () => setDialogue(null),
      });
      return;
    }

    // --- 祠(伝説のモンスター) ---
    if (npc.kind === 'shrine' && npc.legendId) {
      const legend = getLegend(npc.legendId);
      if (!legend) return;
      const st = shrinesInTown(save, town.id, appMastery).find(x => x.legend.id === npc.legendId);
      if (!st) return;
      // この祠の 単元の わすれかけ（名乗っている子だけ。1行だけ足す）
      const shrineForget = legend.units.reduce((n, u) => n + (forgetByUnit[u] ?? 0), 0);
      const forgetLine = shrineForget > 0 ? [`🍂 この祠の 単元に わすれかけが ${shrineForget}こうもく あるよ（ふくしゅうで おもいだそう）`] : [];

      // ナンバリオン：いつも GOD。すでに なかまにした子も、祠で もう一度 GOD に いどめる（✦GOD が まだのとき）
      const isGodShrine = legend.id === GOD_LEGEND_ID;
      const godDone = isGodShrine && save.owned.some(o => o.defId === legend.id && o.god);
      if (isGodShrine && !godDone && (st.ready || st.taken)) {
        if (godLockedToday(save)) {
          setDialogue({
            speaker: `${legend.name}の祠`, accent: legend.shrine.color,
            lines: ['祠の 扉は とざされている ――', 'きょうは もう ちょうせん できない。あした また 来よう。', '(GOD は 負けたら その日は おしまい。日本時間で 日が かわると また いどめるよ。)'],
            onDone: () => setDialogue(null),
          });
          return;
        }
        prefetchAppRounds(GOD_APPS);
        setDialogue({
          speaker: `${legend.name}の祠`, accent: legend.shrine.color,
          lines: [
            ...(st.taken ? ['祠の 奥で、ナンバリオンの 光が ふたたび 目を さました。', 'ナンバリオン「……神の 試練に、もう一度 いどむか。」'] : [...legend.legendText, ...legend.awakenText]),
            '✦ GOD ―― 祠の 気配が HELL とも ぜんぜん ちがう。',
            '14の 町の いちばん むずかしい もんだい。3だんかいに 変身する。ヒントも どうぐも もう一度も ない。30もん こたえないと たおれない。',
            '(まけたら きょうは もう ちょうせん できないよ。ぜんぶ おぼえて いどもう！)',
          ],
          onDone: () => {
            setDialogue(null);
            startBattle({
              kind: 'legend',
              trainerName: legend.name,
              opponents: [{ defId: legend.id, level: legend.level }],
              subtopics: legendSubtopics(legend),
              questionsPerOpponent: 6,
              catchable: false,
              reward: GOD_REWARD,
              townId: town.id,
              legendId: legend.id,
            });
          },
        });
        return;
      }
      if (godDone) {
        setDialogue({
          speaker: `${legend.name}の祠`, accent: legend.shrine.color,
          lines: ['祠は しずかに かがやいている。', `${legend.name}は ✦GOD の しるしを もって、あなたの となりに いる。`, '「ナンバーランドの神」―― もう、この祠に 試練は ない。'],
          onDone: () => setDialogue(null),
        });
        return;
      }
      if (st.taken) {
        setDialogue({
          speaker: `${legend.name}の祠`, accent: legend.shrine.color,
          lines: ['祠は しずかに ねむっている。', `${legend.name}は、いま あなたの となりに いる。`],
          onDone: () => setDialogue(null),
        });
        return;
      }
      if (!st.ready) {
        // 条件未達 — 伝承だけ読める
        setDialogue({
          speaker: `${legend.name}の祠`, accent: legend.shrine.color,
          lines: [
            ...legend.legendText,
            '……しるしは、まだ くすんだままだ。',
            '(ひつような ことは ――)',
            ...st.missing,
            ...forgetLine,
          ],
          onDone: () => setDialogue(null),
        });
        return;
      }
      // 出現
      setDialogue({
        speaker: `${legend.name}の祠`, accent: legend.shrine.color,
        lines: [
          ...legend.legendText, ...legend.awakenText,
          ...(isLegendHell(save.legends)
            ? ['🔥 HELL ―― 祠の 気配が いつもと ちがう。', '正解していても こうげきが くる。苦手な問題ばかり。ヒントも どうぐも つかえない。']
            : []),
        ],
        onDone: () => {
          setDialogue(null);
          startBattle({
            kind: 'legend',
            trainerName: legend.name,
            opponents: [{ defId: legend.id, level: legend.level }],
            // 伝説の MonsterDef は subtopic が空文字(図鑑用にダミーで持たせているだけ)
            // なので、undefined のままだと出題プールが空になり「たたかう」を押しても
            // 問題が一問も出ない詰みバトルになっていた(実際に起きていたバグ)。
            // legend.units(そのタイプ全単元)から実在するサブトピックを集める。
            subtopics: legendSubtopics(legend),
            questionsPerOpponent: legend.kind === 'mythical' ? 6 : 5,
            catchable: false,
            reward: { mp: legend.kind === 'mythical' ? 2500 : 1200, balls: 5 },
            townId: town.id,
            legendId: legend.id,
          });
        },
      });
      return;
    }

    // --- テキトウ団 ---
    if (npc.kind === 'team' && npc.teamChapterId) {
      if (npc.teamChapterId === 'hideout') {
        startHideout();
        return;
      }
      // --- 下っ端の かくれ家(奪還戦) ---
      if (npc.teamChapterId.startsWith('rescue-')) {
        const rescueTownId = npc.teamChapterId.slice('rescue-'.length);
        const stolenNames = kidnappedInTown(save, rescueTownId)
          .map(k => getMonster(k.mon.defId)?.name ?? '???');
        const rescue = rescueLines(stolenNames);
        const pool = MONSTERS_BY_UNIT[town.unit] ?? [];
        const level = Math.max(5, town.wildLevel + 10);
        setDialogue({
          speaker: npc.name, portrait, accent: '#f97316',
          lines: rescue.intro,
          onDone: () => {
            setDialogue(null);
            startBattle({
              kind: 'ambush',
              isRescue: true,
              trainerName: npc.name,
              trainerSprite: npc.sprite,
              trainerAfterLines: rescue.win,
              opponents: Array.from({ length: 2 }, () => pool[Math.floor(Math.random() * pool.length)])
                .filter((m): m is NonNullable<typeof m> => Boolean(m))
                .map(m => ({ defId: m.id, level })),
              questionsPerOpponent: 3,
              catchable: false,
              reward: { mp: 200 },
              townId: rescueTownId,
            });
          },
        });
        return;
      }
      const chapter = TEAM_CHAPTERS.find(c => c.id === npc.teamChapterId);
      if (!chapter) return;
      const member = TEAM_MEMBERS[chapter.opponent];
      setDialogue({
        speaker: member.name, portrait: getNpcSprite(member.sprite), accent: '#f97316',
        lines: chapter.lines,
        onDone: () => {
          setDialogue(null);
          startBattle({
            kind: 'team',
            trainerName: member.name,
            trainerSprite: member.sprite,
            trainerAfterLines: chapter.afterLines,
            opponents: pickTeamParty(member.units, member.level, member.partySize),
            questionsPerOpponent: 3,
            catchable: false,
            reward: chapter.reward,
            townId: town.id,
            teamChapterId: chapter.id,
          });
        },
      });
      return;
    }

    // --- リーグの回廊: 四天王とチャンピオン ---
    if (npc.kind === 'elite') {
      const idx = Number(npc.id.replace('league-elite-', ''));
      const e = ELITE_FOUR[idx];
      if (!e) return;
      const pool = e.units.flatMap(u => MONSTERS_BY_UNIT[u] ?? [])
        .slice().sort((a, b) => b.difficulty - a.difficulty);
      const level = 30 + idx * 3;
      // 5連戦ぶんの 共通スタミナが 足りなければ、1人目の 前に 知らせる（とちゅうで きれると 進めない）
      const need = (stamina?.costOf?.(null) ?? 0) * LEAGUE_STREAK;
      const short = idx === 0 && !!stamina && !stamina.noCommon && stamina.common < need;
      setDialogue({
        speaker: `${e.title} ${e.name}`, portrait, accent: '#7c3aed',
        lines: short ? [...e.lines, `(5連戦には 共通スタミナが ${need} いるよ。いまは ${stamina!.common}。たりなくなったら ためてから つづきが できる。町へは もどらないでね)`] : e.lines,
        onDone: () => {
          setDialogue(null);
          startBattle({
            kind: 'elite',
            trainerName: e.name,
            trainerSprite: e.sprite,
            trainerAfterLines: e.afterLines,
            opponents: pool.slice(0, 3).map(m => ({ defId: m.id, level })),
            questionsPerOpponent: 3,
            catchable: false,
            reward: { mp: 400 + idx * 100 },
            townId: LEAGUE_TOWN.id,
          });
        },
      });
      return;
    }
    if (npc.kind === 'champion') {
      // いちど 勝ちぬいた あと：もう一度は 入り口から 5連戦
      if (save.leagueProgress >= LEAGUE_STREAK) {
        setDialogue({
          speaker: CHAMPION.name, portrait, accent: '#f59e0b',
          lines: ['いい しょうぶ だった。', 'もう一度 やるなら、町へ もどって、また 1人目から 勝ちぬいて おいで。'],
          onDone: () => setDialogue(null),
        });
        return;
      }
      // 単元ボス5体・むずかしい問題の 中の 苦手な 3分の1（数は data/adventure/leagueRun.ts）
      const picks = CHAMP_UNITS.map(u => BOSS_BY_UNIT[u]).filter(Boolean);
      const hard = Object.values(MONSTERS_BY_UNIT).flat().filter(m => m.difficulty >= CHAMP_MIN_DIFFICULTY).map(m => m.subtopic);
      setDialogue({
        speaker: CHAMPION.name, portrait, accent: '#f59e0b',
        lines: save.champion
          ? ['また ここまで 勝ちぬいて きたね。……ぼくも 本気で いくよ。']
          : CHAMPION.lines,
        onDone: () => {
          setDialogue(null);
          startBattle({
            kind: 'champion',
            trainerName: CHAMPION.name,
            trainerSprite: CHAMPION.sprite,
            trainerAfterLines: CHAMPION.afterLines,
            opponents: picks.map(m => ({ defId: m.id, level: CHAMP_LEVEL })),
            subtopics: hard,
            questionsPerOpponent: 4,
            catchable: false,
            reward: { mp: save.champion ? 600 : 2000 },
            townId: LEAGUE_TOWN.id,
          });
        },
      });
      return;
    }

    // 単元マスター(ジムリーダー)は、その町でひととおり遊んでからでないと挑めない
    if (npc.kind === 'master' && !save.defeatedNpcs.includes(npc.id)) {
      const prog = gymProgress(save, town);
      if (!prog.ready) {
        setDialogue({
          speaker: npc.name, portrait, accent,
          lines: [
            `わしに いどむには、まだ 早いようじゃな。`,
            'この町で もう少し 修行してから おいで。',
            'ひつような ことは ―― ',
            ...missingLines(prog),
          ],
          onDone: () => setDialogue(null),
        });
        return;
      }
    }

    // トレーナー・単元マスター
    const beaten = save.defeatedNpcs.includes(npc.id);
    if (beaten) {
      setDialogue({
        speaker: npc.name, portrait, accent,
        lines: npc.afterLines ?? ['また しょうぶ しようね！'],
        onDone: () => setDialogue(null),
      });
      return;
    }
    const trainerSubtopics = npc.subtopics
      ?? (npc.party ?? []).map(o => getMonster(o.defId)?.subtopic).filter((s): s is string => Boolean(s));
    const trainerHasSlowGuided = trainerSubtopics.some(isSlowGuidedSubtopic);
    setDialogue({
      speaker: npc.name, portrait, accent,
      lines: npc.lines,
      onDone: () => {
        setDialogue(null);
        startBattle({
          kind: npc.kind === 'master' ? 'master' : 'trainer',
          trainerName: npc.name,
          trainerSprite: npc.sprite,
          trainerAfterLines: npc.afterLines,
          opponents: npc.party ?? [],  // 手持ち・バッジでの引き上げは startBattle で
          subtopics: npc.subtopics,
          questionsPerOpponent: npc.kind === 'master' ? 4 : trainerHasSlowGuided ? 2 : 3,
          catchable: false,
          reward: npc.reward,
          townId: town.id,
          grantsBadge: npc.grantsBadge,
        });
      },
    });
  }, [inputEnabled, town, save, store, isSlowGuidedSubtopic, stamina, appMastery]);

  /** 伝説の出題プール。担当単元(legend.units)ぜんぶのサブトピックを集める。 */
  const legendSubtopics = useCallback(
    (legend: { units: string[] }) => legend.units.flatMap(u => (MONSTERS_BY_UNIT[u] ?? []).map(m => m.subtopic)),
    [],
  );

  /** テキトウ団の手持ち。担当単元のモンスターから決定的に選ぶ。 */
  const pickTeamParty = useCallback(
    (units: string[], level: number, size: number) => {
      const pool = units.flatMap(u => MONSTERS_BY_UNIT[u] ?? [])
        .slice()
        .sort((a, b) => b.difficulty - a.difficulty);
      if (pool.length === 0) return [];
      return Array.from({ length: size }, (_, i) => ({
        defId: pool[(i * 2) % pool.length].id,
        level,
      }));
    },
    [],
  );

  /** アジト戦: 幹部3人 → ボス の連戦 */
  const hideoutStage = useRef(0);
  const startHideoutBattle = useCallback((stage: number) => {
    if (stage < TEAM_HIDEOUT.guards.length) {
      const key = TEAM_HIDEOUT.guards[stage];
      const member = TEAM_MEMBERS[key];
      setDialogue({
        speaker: member.name, portrait: getNpcSprite(member.sprite), accent: '#f97316',
        lines: TEAM_HIDEOUT.guardLines[key] ?? [],
        onDone: () => {
          setDialogue(null);
          startBattle({
            kind: 'team',
            trainerName: member.name,
            trainerSprite: member.sprite,
            opponents: pickTeamParty(member.units, member.level + 6, member.partySize),
            questionsPerOpponent: 3,
            catchable: false,
            reward: { mp: 500, balls: 2 },
            teamChapterId: `hideout-${stage}`,
          });
        },
      });
    } else {
      const boss = TEAM_MEMBERS.marume;
      setDialogue({
        speaker: boss.name, portrait: getNpcSprite(boss.sprite), accent: '#f97316',
        lines: TEAM_HIDEOUT.bossLines,
        onDone: () => {
          setDialogue(null);
          startBattle({
            kind: 'team',
            trainerName: boss.name,
            trainerSprite: boss.sprite,
            trainerAfterLines: TEAM_HIDEOUT.afterLines,
            opponents: pickTeamParty(boss.units, boss.level, boss.partySize),
            questionsPerOpponent: 4,
            catchable: false,
            reward: TEAM_HIDEOUT.reward,
            teamChapterId: 'hideout-boss',
          });
        },
      });
    }
  }, [pickTeamParty]);

  const startHideout = useCallback(() => {
    hideoutStage.current = 0;
    // かけらを15個貯めていれば、幹部3人との連戦をとばして直接ボスへ挑める
    // (=下っ端との日常的な小競り合いが、ボス戦を有利にする)
    if ((save.items.teamshard ?? 0) >= HIDEOUT_SKIP_SHARD_COST) {
      store.addItem('teamshard', -HIDEOUT_SKIP_SHARD_COST);
      setDialogue({
        accent: '#f97316',
        lines: [...TEAM_HIDEOUT.enterLines, ...HIDEOUT_SKIP_LINES],
        onDone: () => {
          setDialogue(null);
          hideoutStage.current = TEAM_HIDEOUT.guards.length;
          startHideoutBattle(TEAM_HIDEOUT.guards.length);
        },
      });
      return;
    }
    setDialogue({
      accent: '#f97316',
      lines: TEAM_HIDEOUT.enterLines,
      onDone: () => { setDialogue(null); startHideoutBattle(0); },
    });
  }, [startHideoutBattle, save.items.teamshard, store]);

  // ---- バトル終了 ----
  const handleBattleFinish = (result: BattleResultSummary) => {
    const setup = battle;
    setBattle(null);
    if (!setup) return;
    // バトルのおわりは セーブの区切り（経験値・レベル・ごほうびが入ったあとに送る。前に送ってから2分たっていなければ あいたときに1回。services/portal.ts）
    window.setTimeout(requestSaveCheckpoint, 1500);

    if (result.mpGained > 0) onAddMathPoints(result.mpGained);

    const after: Dialogue[] = [];

    // --- 伝説・幻: 勝てば必ず仲間になる ---
    if (setup.kind === 'legend' && setup.legendId) {
      const legend = getLegend(setup.legendId);
      if (result.won && legend && setup.god) {
        // ナンバリオン GOD：すでに いる ナンバリオンには ✦GOD の しるしだけ（2体目は ふやさない）。まだなら なかま＋✦GOD
        const have = useAdventureStore.getState().save.owned.some(o => o.defId === legend.id);
        if (have) store.markGod(legend.id);
        else {
          store.addLegend(legend.id);
          store.catchMonster(legend.id, setup.opponents[0]?.level ?? legend.level, { god: true });
        }
        after.push({
          speaker: legend.name, accent: legend.shrine.color,
          lines: [
            ...(have ? [] : legend.joinText),
            'ナンバリオン「……見事だ。きみは この世界を、ぼくより よく 知っている。」',
            'ナンバリオン「神の 名を、きみに ゆずろう。」',
            `✦ GOD を のりこえた あかし！ ${legend.name}の さいだいHPと こうげきが ${GOD_MARK_MULT}ばいに なった。`,
            '✦ しょうごう「ナンバーランドの神」を 手に入れた！',
          ],
          onDone: () => setDialogue(null),
        });
      } else if (!result.won && legend && setup.god) {
        after.push({
          accent: legend.shrine.color,
          lines: [
            'ナンバリオン「……まだ だ。神の 試練は、そう たやすくない。」',
            `${legend.name}は、光に つつまれて 祠へ もどっていった……`,
            'きょうは もう ちょうせん できない。あした また 来よう。(日本時間で 日が かわると いどめるよ)',
          ],
          onDone: () => setDialogue(null),
        });
      } else if (result.won && legend) {
        store.addLegend(legend.id);
        // たたかったときのレベルのまま 仲間になる（手持ちに合わせて上がっていることがある。2026-11-12）
        store.catchMonster(legend.id, setup.opponents[0]?.level ?? legend.level, { hell: !!setup.hell });
        after.push({
          speaker: legend.name, accent: legend.shrine.color,
          lines: setup.hell
            ? [...legend.joinText, `🔥 HELL を のりこえた あかし！ ${legend.name}の さいだいHPと こうげきが 1.1ばいに なった。`]
            : legend.joinText,
          onDone: () => setDialogue(null),
        });
      } else if (legend) {
        after.push({
          accent: legend.shrine.color,
          lines: [
            `${legend.name}は、しずかに 祠へ もどっていった……`,
            'また いつでも、ちょうせんできる。',
          ],
          onDone: () => setDialogue(null),
        });
      }
    }

    // --- 野生の伝説(フィールドでの「おためし」遭遇) ---
    // 「みとめられた」ときのセリフはバトル画面側ですでに見せている。
    // ここでは、3回たまって祠が開いたときだけ追加で知らせる。
    if (setup.kind === 'legend-wild' && result.recognized && setup.legendId) {
      const legend = getLegend(setup.legendId);
      const newCount = (save.wildLegendRecognized[setup.legendId] ?? 0) + 1;
      store.recognizeLegend(setup.legendId);
      if (legend && newCount >= 3) {
        after.push({
          speaker: `${legend.name}の祠`, accent: legend.shrine.color,
          lines: [
            '―― 祠の しるしが、まぶしく 光りはじめた。',
            `${legend.name}が、あなたを 本物と みとめたようだ。`,
            'いつでも、祠で 本気の しょうぶを いどめる。',
          ],
          onDone: () => setDialogue(null),
        });
      }
    }

    // --- テキトウ団の下っ端(待ち伏せ・奪還) ---
    if (setup.kind === 'ambush' && result.won) {
      store.addItem('teamshard', setup.isRescue ? 2 : 1);
      if (setup.isRescue && setup.townId) {
        const names = kidnappedInTown(save, setup.townId).map(k => getMonster(k.mon.defId)?.name ?? '???');
        store.rescueMonsters(setup.townId);
        if (names.length > 0) {
          after.push({
            accent: '#22c55e',
            lines: [`${names.join('、')} を 取り返した！`, 'てもとに もどってきたよ。'],
            onDone: () => setDialogue(null),
          });
        }
      }
    }
    if (setup.kind === 'ambush' && !setup.isRescue && !result.won && !result.fled && setup.townId) {
      const kidnapUid = pickKidnapCandidate(save, setup.townId);
      if (kidnapUid) {
        const mon = save.owned.find(o => o.uid === kidnapUid);
        const name = mon ? (getMonster(mon.defId)?.name ?? '???') : '???';
        const stolenTownId = setup.townId;
        store.kidnapMonster(kidnapUid, stolenTownId);
        after.push({
          accent: '#ef4444',
          lines: [
            `テキトウだんいんは、そのすきに ${name} を さらって 逃げていった……！`,
            `${BADGE_NAMES[stolenTownId] ?? 'この町'} の バッジを 取れば、取り返しに 行けるはずだ。`,
          ],
          onDone: () => setDialogue(null),
        });
      }
    }

    // --- テキトウ団 ---
    if (setup.kind === 'team' && setup.teamChapterId && result.won) {
      if (setup.teamChapterId.startsWith('hideout')) {
        if (setup.teamChapterId === 'hideout-boss') {
          store.clearTeamHideout();
        } else {
          // 幹部を1人倒したら、つぎの相手へ
          hideoutStage.current += 1;
          const next = hideoutStage.current;
          setBattle(null);
          window.setTimeout(() => startHideoutBattle(next), 400);
          return;
        }
      } else {
        store.clearTeamChapter(setup.teamChapterId);
      }
    }

    if (result.won && setup.kind !== 'wild' && setup.trainerName) {
      const npc = town.npcs.find(n => n.name === setup.trainerName);
      if (npc) store.markNpcDefeated(npc.id);
    }

    if (result.won && setup.grantsBadge && setup.townId) {
      // はじめてバッジをとったときだけ、ガチャコイン（同じマスターに何度勝っても ふえない）
      const firstBadge = !save.badges.includes(setup.townId);
      store.awardBadge(setup.townId);
      if (firstBadge) store.addGachaCoins(LEARNING_REWARDS.coinMasterWin);
      after.push({
        accent: '#facc15',
        lines: [
          `${BADGE_NAMES[setup.townId] ?? 'バッジ'} を 手に入れた！`,
          ...(firstBadge ? [`🪙 ガチャコインを ${LEARNING_REWARDS.coinMasterWin}まい もらった！`] : []),
          `これで バッジは ${new Set([...save.badges, setup.townId]).size} こ。`,
          ...(new Set([...save.badges, setup.townId]).size >= TOWNS.length
            ? [`${TOWNS.length}この バッジが そろった！ ナンバーリーグへ 行こう！`]
            : []),
        ],
        onDone: () => setDialogue(null),
      });
    }

    // --- リーグの回廊：5連戦（data/adventure/leagueRun.ts） ---
    if (isLeagueBattle(setup.kind)) {
      const n = setup.kind === 'champion' ? LEAGUE_STREAK : ELITE_FOUR.findIndex(e => e.name === setup.trainerName) + 1;
      if (!result.won) {
        const had = save.leagueProgress;
        store.breakLeague();
        setLeagueTry(t => t + 1); // 入り口へ もどす
        after.push({
          accent: '#f43f5e',
          lines: [
            setup.kind === 'champion' ? 'チャンピオンには とどかなかった……' : result.fled ? 'しょうぶを おりた……' : 'まけて しまった……',
            had > 0 ? `${had}人 つづけて 勝った。でも 連勝は ここまで。回廊の 扉が しまっていく。` : '回廊の 入り口に もどってきた。',
            'てもちを 育てて、1人目から もう一度 いどもう！',
          ],
          onDone: () => setDialogue(null),
        });
      } else if (n < LEAGUE_STREAK) {
        store.winLeague(n);
        // 扉が開く。フィールドはそのままなので、歩いて奥へ進む。
        after.push({
          accent: '#7c3aed',
          lines: [
            `${n}人 つづけて 勝った！ (${n} / ${LEAGUE_STREAK})`,
            n >= ELITE_FOUR.length
              ? 'おくの 扉が、ゆっくりと ひらいた。この先が ―― チャンピオンの間だ。ここから先は どうぐも ヒントも つかえない。'
              : 'おくの 扉が ひらいた。HPは このまま。「てもち」で 先頭を えらびなおしてから すすもう。',
          ],
          onDone: () => setDialogue(null),
        });
      } else {
        const first = !save.champion;
        store.winLeague(n);
        after.push({
          speaker: CHAMPION.name, portrait: getNpcSprite(CHAMPION.sprite), accent: '#f59e0b',
          lines: CHAMPION.afterLines,
          onDone: () => setDialogue(null),
        });
        if (first) {
          after.push({
            accent: '#f59e0b',
            lines: [
              '―― 5人に つづけて 勝った。ナンバーランド地方に、あたらしい チャンピオンが うまれた。',
              `${save.playerName} の 名前は、この地方の いちばん高い ところに きざまれた。`,
              'でも、ぼうけんは まだ おわらない。',
              'つかまえていない モンスターも、まだ たくさん いるのだから。',
              'おめでとう！',
            ],
            onDone: () => setDialogue(null),
          });
        }
      }
    }

    if (result.caughtDefId) {
      const def = getMonster(result.caughtDefId);
      after.push({
        accent: '#22c55e',
        lines: [
          `${def?.name} が なかまに なった！`,
          `ずかんに ${def?.name} の データが 追加された。`,
        ],
        onDone: () => setDialogue(null),
      });
    }

    // --- 進化: そのサブトピックで熟達(5問連続正解)した手持ちがいれば進化する ---
    for (const { owned, def } of evolvableInParty(save)) {
      if (!def.evolution) continue;
      store.markEvolved(owned.uid);
      after.push({
        accent: '#facc15',
        lines: [
          'おや……? ようすが……!',
          `${def.name}は ${def.evolution.name}に しんかした！`,
          def.evolution.flavor,
          `(「${def.subtopic}」を 5問れんぞくで 正解できるように なったからだ)`,
        ],
        onDone: () => setDialogue(null),
      });
      setEvolveEffect({ from: def.id, to: def.evolution.id, name: def.evolution.name });
      window.setTimeout(() => setEvolveEffect(null), 3200);
    }

    if (after.length > 0) {
      // 続けて出す(1つ目が閉じたら2つ目)
      const chain = (i: number) => {
        if (i >= after.length) { setDialogue(null); return; }
        setDialogue({ ...after[i], onDone: () => chain(i + 1) });
      };
      chain(0);
    }
  };

  // ---- リーグの回廊へ入る ----
  // バトルを連続で流していた以前の方式をやめ、専用フィールドへ「歩いて入る」形にした。
  // 自分の足で扉をくぐるほうが、ここが特別な場所だと伝わるため。
  const enterLeague = () => {
    if (!canChallengeLeague(save)) return;
    store.setTown(LEAGUE_TOWN.id);
  };

  const handleBuy = (item: ItemId, cost: number) => {
    if (!onSpendMathPoints(cost)) return;
    store.addItem(item, 1);
  };

  // 町の常設NPCに、その時点だけ現れるもの(祠・テキトウ団)を足す
  //
  // この useMemo は、以前は「ゲームを始めていないとき」の早期returnより
  // 後ろにあった。すると、タイトル画面(save.started=false)の描画では
  // この行が呼ばれず、ゲームを始めた瞬間(save.started=true)に呼ばれる数が
  // 増えてしまい、「Rendered more hooks than during the previous render」で
  // 落ちていた(実際に起きた)。フックは常に同じ回数・同じ順番で呼ぶ必要があるため、
  // 早期returnより前に置く。
  const fieldNpcs = useMemo<FieldNpcDef[]>(() => {
    // リーグの回廊には、四天王とチャンピオンしかいない
    if (inLeague) return buildLeagueNpcs(save.leagueProgress);

    const extra: FieldNpcDef[] = [];
    const half = town.size / 2;

    // 祠 — 町の東側の、いちばん奥まった角に置く。
    // 以前は x: half*0.55, z: -half*0.25 + i*10 だったが、これはトレーナーB
    // (towns.ts の layout(): x: size*0.28, z: -size*0.16 ≒ half*0.56, -half*0.32)
    // とほぼ同じ位置になってしまい、祠の輪の中にトレーナーが立っている
    // ように見える不具合になっていた(実際に報告があった)。
    shrinesInTown(save, town.id, appMastery).forEach((st, i) => {
      extra.push({
        id: `shrine-${st.legend.id}`,
        kind: 'shrine',
        name: `${st.legend.name}の祠`,
        sprite: '',
        x: half * 0.72,
        z: -half * 0.62 + i * (half * 0.12),
        lines: st.legend.legendText,
        // FieldScene に状態を渡すための小さな約束(見た目の切りかえに使う)
        // ナンバリオンは なかまにしたあとも ✦GOD に いどめるうちは 光る（きょう いどめるときだけ）
        afterLines: [st.taken
          ? (st.legend.id === GOD_LEGEND_ID && !save.owned.some(o => o.defId === st.legend.id && o.god) && !godLockedToday(save) ? 'ready' : 'taken')
          : st.ready ? 'ready' : 'locked'],
        legendId: st.legend.id,
        shrineStyle: st.legend.shrine,
      });
    });

    // テキトウ団 — 発生条件を満たした章があれば、町の入口近くに立たせる
    const chapter = pendingTeamChapter(save, town.id);
    if (chapter) {
      const member = TEAM_MEMBERS[chapter.opponent];
      extra.push({
        id: `team-${chapter.id}`,
        kind: 'team',
        name: member.name,
        sprite: member.sprite,
        x: -half * 0.42,
        z: half * 0.30,
        lines: chapter.lines,
        afterLines: chapter.afterLines,
        teamChapterId: chapter.id,
        reward: chapter.reward,
      });
    }

    // アジトの入口(ハコニワ砂漠)
    if (town.id === TEAM_HIDEOUT.townId && canEnterHideout(save)) {
      extra.push({
        id: 'team-hideout',
        kind: 'team',
        name: 'アジトの 入口',
        sprite: 'team-grunt',
        x: -half * 0.3,
        z: -half * 0.42,
        lines: TEAM_HIDEOUT.enterLines,
        teamChapterId: 'hideout',
      });
    }

    // 下っ端の かくれ家 — この町のバッジを持っていて、さらわれたままの子がいれば、
    // ここで奪還戦に挑める(バッジ14個・最終章まで待たせないため)
    if (save.badges.includes(town.id)) {
      const stolen = kidnappedInTown(save, town.id);
      if (stolen.length > 0) {
        const names = stolen.map(k => getMonster(k.mon.defId)?.name ?? '???');
        extra.push({
          id: `rescue-${town.id}`,
          kind: 'team',
          name: 'テキトウ団 見はり番',
          sprite: TEAM_MEMBERS.watcher.sprite,
          x: -half * 0.55,
          z: half * 0.68,
          lines: rescueLines(names).intro,
          teamChapterId: `rescue-${town.id}`,
        });
      }
    }

    return [...town.npcs, ...extra];
  }, [town, save, inLeague, appMastery]);

  const startAt = inLeague ? LEAGUE_SPAWN : SPAWN(town);
  const rival = RIVALS[save.appearance];
  const gym = gymProgress(save, town);
  const hasBadge = save.badges.includes(town.id);

  // ---- ゲームを始めていないとき ----
  // (フックをすべて呼び終えたあとで分岐する。上の fieldNpcs のコメント参照)
  if (!save.started) {
    return (
      <>
        <TitleScreen
          defaultName={defaultName}
          onExit={onExit}
          onStart={(name, appearance, starterDefId) => {
            store.startGame(name, appearance, starterDefId);
          }}
          onOpenSaveSlots={() => setOverlay('save')}
        />
        {overlay === 'save' && <SaveSlotsModal onClose={() => setOverlay('none')} />}
      </>
    );
  }

  return (
    <div className="fixed inset-0 z-30 bg-black overflow-hidden select-none">
      {/* 3Dフィールド */}
      <FieldScene
        key={inLeague ? `${town.id}-${leagueTry}` : town.id}
        paused={overlay !== 'none'}
        town={town}
        appearance={save.appearance}
        control={control}
        npcs={fieldNpcs}
        defeatedNpcs={save.defeatedNpcs}
        onEncounter={handleEncounter}
        onNearNpcChange={setNearNpc}
        startAt={startAt}
        corridor={corridor}
        ambush={ambush}
        onAmbushCatch={handleAmbushCatch}
        legendWander={legendWander}
        onLegendCatch={handleLegendCatch}
      />

      {/* 野生の伝説が出ているあいだ、画面ぜんたいに気配を感じさせる色をかぶせる */}
      {legendWander && (
        <div
          className="absolute inset-0 pointer-events-none animate-pulse"
          style={{
            background: `radial-gradient(circle at 50% 60%, transparent 35%, ${legendWander.color}33 100%)`,
            boxShadow: `inset 0 0 120px 30px ${legendWander.color}55`,
          }}
        />
      )}

      {/* 上部のHUD */}
      <div className="absolute top-0 inset-x-0 p-2 sm:p-3 flex items-start justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto rounded-2xl bg-white/90 shadow-lg px-3 py-2 sm:px-4 sm:py-2.5 max-w-[16rem] sm:max-w-xs">
          <p className="text-lg sm:text-xl font-black text-slate-800 leading-none">{town.name}</p>
          <p className="text-[11px] sm:text-xs font-bold text-slate-500 mt-0.5">{town.unit}</p>
          {(forgetByUnit[town.unit] ?? 0) > 0 && (
            <p className="text-[11px] sm:text-xs font-black text-amber-700 mt-0.5" data-town-forgetting={forgetByUnit[town.unit]}>
              🍂 わすれかけ {forgetByUnit[town.unit]} こうもく
            </p>
          )}
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-xs font-black text-slate-600">🏅 {save.badges.length}/{TOWNS.length}</span>
            <span className="text-xs font-black text-slate-600">⚪ {save.items.ball ?? 0}</span>
            <span className="text-xs font-black text-amber-600">MP {mathPoints}</span>
            {(save.items.teamshard ?? 0) > 0 && (
              <span className="text-xs font-black text-orange-600">🔶 {save.items.teamshard}</span>
            )}
          </div>
          {stamina && (() => {
            // スタミナを文字で（この町 → 共通 の順に使う。アプリの無い町は共通だけ）
            const key = sanmonTownKeyOf(town.unit);
            // サーバが町のスタミナを返す町（アプリの町＋2026-11-11 からは 大きい数・折れ線グラフ・角も）
            const hasTown = !!key && key in stamina.towns;
            const here = hasTown ? (stamina.towns[key!] ?? 0) : 0;
            // バトル1回のスタミナは 町の達成度で 2〜5（2026-11-11）
            const cost = stamina.costOf ? stamina.costOf(key) : SANMON_RULES.battleCost;
            const battles = Math.floor((here + stamina.common) / cost);
            return (
              <div className="mt-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2 py-1 leading-tight">
                <p className="text-[10px] font-black text-amber-700">スタミナ</p>
                <p className="text-[11px] font-bold text-slate-700 tabular-nums">
                  {hasTown && <>この町 {here}/{SANMON_RULES.townCap}{!stamina.noCommon && ' ・ '}</>}{!stamina.noCommon && <>共通 {stamina.common}/{SANMON_RULES.maxStamina}</>}
                </p>
                <p className={`text-[11px] font-black tabular-nums ${battles > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                  ▶ バトル あと {battles}回<span className="font-bold text-slate-500">（1回 {cost}）</span>
                </p>
              </div>
            );
          })()}
          {/* 手持ち3体の合計HP。1体ずつ戦う方式なので「パーティ全体の元気さ」を出す。 */}
          <div className="mt-1 w-full h-2 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all"
              style={{ width: `${(partyHp.hp / Math.max(1, partyHp.maxHp)) * 100}%` }}
            />
          </div>

          {/* この町の「つぎに やること」。小4が迷わないよう常に出しておく。 */}
          <div className="mt-2 pt-2 border-t-2 border-slate-200">
            {inLeague ? (
              <>
                <p className="text-[11px] font-black text-slate-500 mb-1">さいごの 回廊</p>
                <div className="flex items-center gap-1">
                  {ELITE_FOUR.map((e, i) => (
                    <span
                      key={e.id}
                      className={`px-1.5 py-0.5 rounded-lg text-[10px] font-black ${
                        save.leagueProgress > i
                          ? 'bg-emerald-400 text-white'
                          : save.leagueProgress === i
                            ? 'bg-rose-500 text-white animate-pulse'
                            : 'bg-slate-200 text-slate-400'
                      }`}
                    >
                      {e.name}
                    </span>
                  ))}
                  <span
                    className={`px-1.5 py-0.5 rounded-lg text-[10px] font-black ${
                      save.leagueProgress >= LEAGUE_STREAK
                        ? 'bg-amber-400 text-white'
                        : save.leagueProgress >= ELITE_FOUR.length
                          ? 'bg-rose-500 text-white animate-pulse'
                          : 'bg-slate-200 text-slate-400'
                    }`}
                  >
                    👑
                  </span>
                </div>
                <p className="mt-1 text-[10px] font-bold text-slate-500">
                  {save.leagueProgress >= LEAGUE_STREAK
                    ? 'チャンピオン！ もう一度は 町へ もどって 1人目から。'
                    : `${save.leagueProgress} / ${LEAGUE_STREAK}人 つづけて かった。負けると 1人目から。`}
                </p>
              </>
            ) : hasBadge ? (
              <p className="text-xs font-black text-emerald-600">
                🏅 {BADGE_NAMES[town.id]} かくとくずみ！
              </p>
            ) : gym.ready ? (
              <p className="text-xs font-black text-rose-600 animate-pulse">
                ⚔ どうじょうに いどめる！(北へ)
              </p>
            ) : (
              <>
                <p className="text-[11px] font-black text-slate-500 mb-1">どうじょうに いどむには</p>
                <div className="space-y-0.5">
                  {([
                    ['トレーナー', gym.trainersBeaten, gym.trainersNeeded, '人'],
                    ['つかまえる', gym.caught, gym.caughtNeeded, '体'],
                    ['せいかい', gym.correct, gym.correctNeeded, '問'],
                  ] as const).map(([label, cur, need, unit]) => {
                    const done = cur >= need;
                    return (
                      <div key={label} className="flex items-center gap-1.5">
                        <span className={`text-[10px] font-black w-16 shrink-0 ${done ? 'text-emerald-600' : 'text-slate-500'}`}>
                          {done ? '✓' : '・'}{label}
                        </span>
                        <div className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full ${done ? 'bg-emerald-400' : 'bg-sky-400'}`}
                            style={{ width: `${Math.min(100, (cur / need) * 100)}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-slate-500 w-12 text-right shrink-0">
                          {Math.min(cur, need)}/{need}{unit}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap justify-end gap-1.5 sm:gap-2 max-w-[62%]">
          <button
            onClick={toggleBgmMuted}
            className="px-3 py-2 sm:px-4 sm:py-2.5 rounded-2xl bg-white/90 shadow-lg font-black text-slate-700 text-sm sm:text-base active:scale-95"
          >
            {bgmMuted ? '🔇 BGM' : '🔊 BGM'}
          </button>
          {([
            ['💾 セーブ', () => setOverlay('save')],
            ['🗺 マップ', () => { setOverlay('map'); onOpenMap?.(); }],
            ['📕 ずかん', () => setOverlay('dex')],
            ['🐾 てもち', () => setOverlay('party')],
            ['🪪 カード', () => setOverlay('card')],
            ['🏠 もどる', onExit],
          ] as const).map(([label, fn]) => (
            <button
              key={label}
              onClick={fn}
              className="px-3 py-2 sm:px-4 sm:py-2.5 rounded-2xl bg-white/90 shadow-lg font-black text-slate-700 text-sm sm:text-base active:scale-95"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 操作 */}
      <VirtualPad
        disabled={!inputEnabled}
        onMove={(x, y) => { control.current.moveX = x; control.current.moveY = y; }}
      />
      <div className="absolute right-4 bottom-6">
        <ActionButton
          label={nearNpc ? 'はなす' : 'しらべる'}
          sub={nearNpc ? nearNpc.name : 'ちかくを しらべる'}
          onClick={interact}
          disabled={!inputEnabled || !nearNpc}
          highlight={Boolean(nearNpc) && inputEnabled}
        />
      </div>

      {/* 草むらの案内(はじめの町だけ) */}
      {town.no === 1 && save.owned.length <= 1 && !dialogue && !battle && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-4 pointer-events-none">
          <p className="px-5 py-2.5 rounded-full bg-black/60 text-white font-black text-sm sm:text-base shadow-lg">
            こい色の 草むらを 歩くと、モンスターが 出てくるよ！
          </p>
        </div>
      )}

      {/* 進化の演出。光につつまれて、すがたが 入れかわる。 */}
      {evolveEffect && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 pointer-events-none">
          <div className="relative flex flex-col items-center">
            <div className="absolute inset-0 -m-24 rounded-full bg-amber-200/40 blur-3xl animate-ping" />
            <div className="relative w-56 h-56 sm:w-72 sm:h-72">
              <img
                src={getMonsterSprite(evolveEffect.from)}
                alt=""
                className="absolute inset-0 w-full h-full object-contain evolve-out"
              />
              <img
                src={getMonsterSprite(evolveEffect.to)}
                alt=""
                className="absolute inset-0 w-full h-full object-contain evolve-in"
              />
            </div>
            <p className="relative mt-4 text-3xl sm:text-4xl font-black text-amber-200 drop-shadow-lg">
              ✨ {evolveEffect.name} に しんか！ ✨
            </p>
          </div>
        </div>
      )}

      {/* 称号を手に入れたときの知らせ */}
      {titleToast && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
          <div className="rounded-3xl bg-gradient-to-r from-amber-400 to-yellow-300 px-7 py-3 shadow-2xl border-4 border-white animate-bounce">
            <p className="text-xs font-black text-amber-900">しょうごうを 手に入れた！</p>
            <p className="text-xl font-black text-amber-950">{titleToast.icon} {titleToast.name}</p>
          </div>
        </div>
      )}

      {/* 会話 */}
      {dialogue && (
        <DialogueBox
          // 会話が かわったら 1行目から（続けて 出すと 前の 行の番号を 引きついで はじめの文が とぶ）
          key={`${dialogue.speaker ?? ''}|${dialogue.lines.join('|')}`}
          speaker={dialogue.speaker}
          portrait={dialogue.portrait}
          lines={dialogue.lines}
          accent={dialogue.accent}
          onDone={dialogue.onDone}
        />
      )}

      {/* メニュー */}
      {overlay === 'dex' && <DexScreen onClose={() => setOverlay('none')} />}
      {overlay === 'card' && <TrainerCardScreen onClose={() => setOverlay('none')} />}
      {overlay === 'party' && <PartyScreen onClose={() => setOverlay('none')} onReleaseMp={mp => onAddMathPoints(mp)} />}
      {overlay === 'shop' && (
        <ShopScreen onClose={() => setOverlay('none')} mathPoints={mathPoints} onBuy={handleBuy} onOpenGacha={() => setOverlay('gacha')} />
      )}
      {overlay === 'dojo' && stamina && (() => {
        const key = sanmonTownKeyOf(town.unit) ?? '';
        return (
          <DojoScreen
            townKey={key}
            townName={town.name}
            townStamina={stamina.towns[key] ?? 0}
            commonStamina={stamina.common}
            onClose={() => { setOverlay('none'); onStaminaChanged?.(); }}
          />
        );
      })()}
      {overlay === 'gacha' && (
        // ガチャは ショップの中からだけ。とじたら ショップに もどる
        <GachaScreen onClose={() => setOverlay('shop')} mathPoints={mathPoints} onSpendMathPoints={onSpendMathPoints} />
      )}
      {overlay === 'map' && (
        <MapScreen
          onClose={() => setOverlay('none')}
          onTravel={id => store.setTown(id)}
          onLeague={enterLeague}
          lockedUnits={lockedUnits}
          unitProgress={unitProgress}
          townStamina={stamina?.towns}
          trialLedger={stamina?.noCommon}
        />
      )}
      {overlay === 'save' && <SaveSlotsModal onClose={() => setOverlay('none')} />}

      {/* バトル */}
      {battle && <BattleScreen setup={battle} onFinish={handleBattleFinish} />}

      {/* ライバルの名前は物語で使う(将来のイベント用に保持) */}
      <span className="hidden">{rival.name}</span>
    </div>
  );
};

export default AdventureMode;
