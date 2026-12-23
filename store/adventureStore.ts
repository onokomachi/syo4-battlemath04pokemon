/**
 * store/adventureStore.ts
 *
 * 3Dアドベンチャーモード「ナンバーランド」のセーブデータ (Zustand)。
 *
 * 方針：ふだんは localStorage に書く(オフラインでも全機能が動く)。
 * サーバへのセーブの送信は services/portal.ts（学級ポータル）が行う。
 * (フィールドを歩くたびに通信するようなことはしない)
 */
import { create } from 'zustand';
import { MONSTER_DEX, MONSTERS_BY_UNIT, getMonster, statsAtLevel, expToNext } from '../data/adventure/monsters';
import { TOWNS, BADGE_NAMES, getTown } from '../data/adventure/towns';
import { requirementFor, type GymProgress } from '../data/adventure/gymRequirements';
import { ADVENTURE_TITLES, rankPoints, trainerRank, type AdventureTitleDef, type RankStatKey } from '../data/adventure/ranks';
import { LEAGUE_RULE_VER, LEAGUE_STREAK, resetOldLeague } from '../data/adventure/leagueRun';
import { ALL_LEGENDS, legendsInTown, type LegendDef } from '../data/adventure/legends';
import { TEAM_CHAPTERS, TEAM_HIDEOUT } from '../data/adventure/team';
import { getAllMastery } from '../services/learningLogService';
import { shrineUnitMastery, type AppMasteryByUnit } from '../utils/shrineMastery';
import type { KidnappedRecord, OwnedMonster, TownDef } from '../data/adventure/adventureTypes';
import { GROWTH_RULES, dailyEffective, levelCapOf, todayKey } from '../data/adventure/growth';
import { GACHA_RULES, LEARNING_REWARDS, migrateOldStickers, rollGacha, type GachaPrize } from '../data/adventure/gacha';
import { ITEMS, type ItemId } from '../data/adventure/adventureTypes';
import { rollPowers, abilityHpMult, abilityExpMult, releaseMp } from '../data/adventure/abilities';

/** アビリティの しくみの版（これでない子は 読みこみ時に きめなおす） */
export const POWER_VER = 2;
const withPowers = <T extends OwnedMonster>(o: T): T => {
  const { powers, shiny } = rollPowers();
  const { power: _old, ...rest } = o;
  return { ...rest, powers, shiny, powerVer: POWER_VER } as T;
};

const KEY = 'bm_adventure_v1';
const SLOTS_KEY = 'bm_adventure_slots_v1';
export const SLOT_COUNT = 5;

export interface AdventureSave {
  /** ゲームを始めたか */
  started: boolean;
  playerName: string;
  appearance: 'boy' | 'girl';
  /** 現在いる町のID */
  townId: string;
  /** 手持ち(最大3体)の uid */
  party: string[];
  /** 所有しているモンスター */
  owned: OwnedMonster[];
  /**
   * 一度でも捕まえたモンスターの defId(図鑑の「捕まえた」欄)。
   * owned とはあえて別に持つ: リリースや誘拐で owned から抜けても、
   * 図鑑の達成度やジムの挑戦条件が巻きもどらないようにするため。
   */
  dexCaught: string[];
  /** テキトウ団の下っ端に さらわれた個体(手持ちからは抜けている) */
  kidnapped: KidnappedRecord[];
  /** 一度でも出会ったモンスターの defId(図鑑の「見た」欄) */
  seen: string[];
  /** 取得したバッジ(町ID) */
  badges: string[];
  /** 倒したトレーナーのNPC ID */
  defeatedNpcs: string[];
  /** 会話ずみのイベントID(導入テキストなどを2回出さないため) */
  seenEvents: string[];
  items: Record<string, number>;
  /** 自分のHP(バトルをまたいで持ちこす) */
  hp: number;
  maxHp: number;
  /** ナンバーリーグ：いま つづけて 勝っている 人数（0〜5。負けたら 0。data/adventure/leagueRun.ts） */
  leagueProgress: number;
  /** 5連戦に 勝ちぬいた ことが あるか */
  champion: boolean;
  /** いちばん 多く つづけて 勝った 人数（称号） */
  leagueBest?: number;
  /** リーグの バトルの さいちゅう（とちゅうで やめると 1人目から） */
  leagueBattle?: boolean;
  /** リーグの きまりの 版・前の きまりの 記録（1回だけ 消した） */
  leagueRule?: number;
  leagueOld?: { progress: number; champion: boolean };
  /** 進化ずみの個体 uid */
  evolved: string[];
  /** 仲間にした伝説・幻の ID */
  legends: string[];
  /** クリアずみのテキトウ団の章 ID */
  teamChapters: string[];
  /** テキトウ団アジトを制覇したか */
  teamCleared: boolean;
  /**
   * フィールドにまれに現れる伝説の「おためし」遭遇で、HPを半分以上けずって
   * みとめられた回数(legendId → 回数)。3回たまると、本来の条件を満たして
   * いなくても祠に挑めるようになる(=野生での実績が本番の近道になる)。
   */
  wildLegendRecognized: Record<string, number>;
  /** 今日、モンスター（defId）ごとに満額でもらった正解の数（growth.ts の1日の上限） */
  growthLog?: { date: string; used: Record<string, number> };
  /** ガチャガチャ（gacha.ts）。コイン・天井までの回数・シール帳・MPで回した回数 */
  gacha?: GachaSave;
  /** 学習でもらうアイテム・コインの、きょうの記録（1日の上限をまもるため） */
  rewardLog?: RewardLog;
  /** 熟達のコインをもらったサブトピック（同じ項目で2回もらわない） */
  masteryCoined?: string[];
  /**
   * 一度でも条件を満たして「挑める」になった祠の伝説 id（2026-12-11 先生と決めた「いちど開いた祠は閉じない」）。
   * 単元アプリの熟達はサーバの記録（まちがえると 0 に戻る）なので、毎回 計算しなおすと 光っていた祠が また 閉じていた。
   * shrineState は 「計算で ready」または「ここに入っている」なら ready。入れるのは markShrinesReady だけ。
   */
  shrineReady?: string[];
  /**
   * ナンバリオン GOD に いどんだ 日づけ（日本時間 YYYY-MM-DD。2026-12-21）。負けたら・やめたら その日は もう いどめない（data/adventure/legendGod.ts）。
   * はじめた とき（バトルが 始まった とき）に 書く。古いセーブには ない（なければ いつでも いどめる）。
   */
  godTryDate?: string;
  updatedAt: number;
}

export interface GachaSave {
  coins: number;
  /** 前にシールが出てから まわした回数（天井） */
  sinceSticker: number;
  /** シールID → 持っている数 */
  stickers: Record<string, number>;
  /** これまで まわした回数 */
  pulls: number;
  /** きょう MPで まわした回数 */
  mpPulls: { date: string; count: number };
}

export interface RewardLog {
  date: string;
  /** きょう もらった数（hintbook / charm / scroll / coin） */
  got: Record<string, number>;
  /** きょうの ふくしゅうモード・ミックスれんしゅうの正解数 */
  reviewCorrects: number;
  mixCorrects: number;
  /** きょう はじめての正解のコインを もらったか */
  firstCorrectDone: boolean;
}

export const emptyGacha = (): GachaSave => ({
  coins: 0, sinceSticker: 0, stickers: {}, pulls: 0, mpPulls: { date: '', count: 0 },
});

const freshRewardLog = (log: RewardLog | undefined, date: string): RewardLog =>
  log && log.date === date
    ? log
    : { date, got: {}, reviewCorrects: 0, mixCorrects: 0, firstCorrectDone: false };

/** 学習のごほうびが何につながったか（お知らせに出す） */
export type LearningRewardKind = 'review' | 'mix' | 'other';

/** growBySubtopic の結果（育った1体ぶん） */
export interface GrowthResult {
  uid: string;
  defId: string;
  gained: number;
  leveled: boolean;
  newLevel: number;
  /** レベルの上限に とどいている（かけらで上がる） */
  capped: boolean;
  /** 出どころのモンスターだったか（満額） */
  source: boolean;
}

/** いま熟達しているサブトピック（熟達コインの「もらいずみ」の初期値） */
const masteredNow = (): string[] => {
  const mastery = getAllMastery();
  return Object.keys(mastery).filter(k => mastery[k]?.mastered);
};

const emptySave = (): AdventureSave => ({
  started: false,
  playerName: '',
  appearance: 'boy',
  townId: TOWNS[0].id,
  party: [],
  owned: [],
  dexCaught: [],
  kidnapped: [],
  seen: [],
  badges: [],
  defeatedNpcs: [],
  seenEvents: [],
  items: { ball: 5, potion: 2 },
  hp: 60,
  maxHp: 60,
  leagueProgress: 0,
  champion: false,
  leagueBest: 0,
  leagueRule: LEAGUE_RULE_VER,
  evolved: [],
  legends: [],
  teamChapters: [],
  teamCleared: false,
  wildLegendRecognized: {},
  gacha: emptyGacha(),
  masteryCoined: masteredNow(),
  updatedAt: 0,
});

/**
 * 保存データを最新の形に補う。
 *
 * dexCaught はあとから足したフィールドなので、それより前に作られたセーブには
 * 存在しない。空のまま扱うと「もう捕まえたはずのモンスターが図鑑未達成に
 * 巻きもどる」ことになるので、そのときは owned から一度だけ埋めなおす
 * (リリースずみの分までは復元できないが、いま持っている分だけでも
 * 失わないほうがよい)。
 */
const hydrateSave = (partial: Partial<AdventureSave> | null | undefined): AdventureSave => {
  const merged: AdventureSave = { ...emptySave(), ...(partial ?? {}) };
  if (!merged.dexCaught || merged.dexCaught.length === 0) {
    merged.dexCaught = Array.from(new Set(merged.owned.map(o => o.defId)));
  }
  merged.gacha = { ...emptyGacha(), ...(merged.gacha ?? {}) };
  // 前の形のシール（⭐など）は、同じ枚数のモンスターシールにかえる（2026-10-24）
  merged.gacha.stickers = migrateOldStickers(merged.gacha.stickers ?? {});
  // 熟達のコインは「これから熟達したぶん」だけ。この機能より前の熟達を いっぺんにコインにしない
  if (!merged.masteryCoined) {
    const mastery = getAllMastery();
    merged.masteryCoined = Object.keys(mastery).filter(k => mastery[k]?.mastered);
  }
  // アビリティ（種類＋Lv。2026-11-12）が まだの子・前のしくみの子は、1回だけ きめなおす
  if (merged.owned.some(o => o.powerVer !== POWER_VER)) {
    merged.owned = merged.owned.map(o => (o.powerVer !== POWER_VER ? withPowers(o) : o));
  }
  // ナンバーリーグ 5連戦（2026-12-23）：前の きまりの 記録は 1回だけ 消す（祠の ひらきは 消す前に たしかめる）
  if (partial && partial.leagueRule !== LEAGUE_RULE_VER) {
    // ここは 起動の とちゅうで よばれるので、下で 定義する shrineState は 使えない（例外に なると セーブが 空に なる）。条件を じかに 数える
    const number = merged.champion && TOWNS.every(t => merged.badges.includes(t.id))
      && merged.legends.filter(id => id.startsWith('legend-')).length >= 7;
    return resetOldLeague({ ...merged, leagueRule: undefined }, number);
  }
  return merged;
};

const load = (): AdventureSave => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return hydrateSave(JSON.parse(raw));
  } catch { /* 壊れていたら初期状態から始める */ }
  return emptySave();
};

const persist = (save: AdventureSave) => {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 容量超過などは無視 */ }
};

/**
 * セーブスロット(手動で5つまで)。
 *
 * ふだんの自動セーブ(KEY, bm_adventure_v1)とは別に持つ。「いまの進行」と
 * 「手でここまでと決めて残した記録」を分けたいので、スロットは明示的に
 * 保存ボタンを押したときだけ書きかわる。
 */
const loadSlots = (): (AdventureSave | null)[] => {
  try {
    const raw = localStorage.getItem(SLOTS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return Array.from({ length: SLOT_COUNT }, (_, i) => arr[i] ?? null);
      }
    }
  } catch { /* 壊れていたら空きスロットぶんとして扱う */ }
  return Array.from({ length: SLOT_COUNT }, () => null);
};

const persistSlots = (slots: (AdventureSave | null)[]) => {
  try { localStorage.setItem(SLOTS_KEY, JSON.stringify(slots)); } catch { /* 容量超過などは無視 */ }
};

/** プレイヤー自身のHP。手持ちのレベルが上がるほど伸びる。 */
/** 手持ちの平均レベル(いなければ1)。 */
export const partyAverageLevel = (save: AdventureSave): number => {
  const levels = save.party
    .map(uid => save.owned.find(o => o.uid === uid))
    .filter(Boolean)
    .map(o => (o as OwnedMonster).level);
  return levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : 1;
};

export const playerMaxHp = (save: AdventureSave): number =>
  Math.round(50 + partyAverageLevel(save) * 4);

// ---- モンスター1体ごとのHP ----
// バトルは「1体たおれたら次の子が出る、3体ぜんぶたおれたら負け」という
// ポケモン方式にしてあるので、HPはトレーナーではなく個体ごとに持たせる。
// (save.hp / save.maxHp は古いセーブとの互換・フィールドHUDの合計表示用に残してある)

/** その個体の最大HP(レベルから毎回もとめる) */
export const monsterMaxHp = (o: OwnedMonster): number => {
  const def = getMonster(o.defId);
  return def ? Math.round(statsAtLevel(def, o.level).maxHp * abilityHpMult(o)) : 1;
};

/** その個体のいまのHP(未設定なら満タン扱い) */
export const monsterHp = (o: OwnedMonster): number =>
  o.hp === undefined ? monsterMaxHp(o) : Math.max(0, Math.min(o.hp, monsterMaxHp(o)));

/** 手持ち3体ぶんの合計HP。フィールドのHUDに出す「パーティの元気さ」。 */
export const partyHpTotals = (save: AdventureSave): { hp: number; maxHp: number } => {
  const mons = save.party
    .map(uid => save.owned.find(o => o.uid === uid))
    .filter((o): o is OwnedMonster => Boolean(o));
  if (mons.length === 0) return { hp: 0, maxHp: 1 };
  return {
    hp: mons.reduce((sum, o) => sum + monsterHp(o), 0),
    maxHp: mons.reduce((sum, o) => sum + monsterMaxHp(o), 0),
  };
};

/**
 * 敵のレベルを、手持ちの育ちぐあいとバッジの数に合わせて引き上げる（2026-11-12 先生と決めた「強め」）。
 *
 * 町ごとのレベルは固定(単元の並び順で決まる)なので、14の町をどこから回ってもいい設計だと、
 * 先にレベルを上げてから「まだ弱い」町へ戻ると何もかもワンパンで終わってしまう。
 *   - 手持ちの平均レベルが町の基準より高いときは、その差の9割まで追いつく（いつも互角に近い勝負）
 *   - さらにバッジ1こにつき +1（進むほど敵も強くなる）
 * 下方修正はしない（基準より弱いときは町の値＋バッジぶん）。60（MAX_LEVEL）まで。
 * 伝説・幻は そのまま（AdventureMode の scaleOpponents が外す）。
 */
export const OPPONENT_CATCHUP = 0.9;
/** 仲間にした伝説・幻が、担当の単元の正解で もらう けいけんちの わりあい（ふつうのモンスターの半分） */
export const LEGEND_GROWTH_RATE = 0.5;
/**
 * 伝説・幻（敵）のレベル（2026-11-12 先生と決めた「常に一段えらい」）：決めてあるレベルと「手持ちの平均＋10」の高い方（65まで）。
 * バッジの数とは関係なく、伝説戦は いつも制限時間＋こうげき（BattleScreen。こうげきは ふつうの2倍）。
 */
export const legendOpponentLevel = (save: AdventureSave, baseLevel: number): number =>
  Math.min(65, Math.max(baseLevel, Math.round(partyAverageLevel(save)) + 10));
export const scaledOpponentLevel = (save: AdventureSave, baseLevel: number): number => {
  const over = partyAverageLevel(save) - baseLevel;
  const catchUp = over > 0 ? Math.round(over * OPPONENT_CATCHUP) : 0;
  return Math.min(60, baseLevel + catchUp + save.badges.length);
};

let uidCounter = 0;
const newUid = () => `o${Date.now().toString(36)}${(uidCounter++).toString(36)}`;

interface AdventureState {
  save: AdventureSave;
  /** 手動セーブスロット(SLOT_COUNT個ぶん。空きは null) */
  slots: (AdventureSave | null)[];

  // --- 進行 ---
  startGame: (name: string, appearance: 'boy' | 'girl', starterDefId: string) => void;
  resetGame: () => void;
  /** いまの進行をスロットに書きこむ(上書き) */
  saveToSlot: (index: number) => void;
  /** スロットの記録を、いまの進行として読みこむ */
  loadFromSlot: (index: number) => void;
  setTown: (townId: string) => void;
  markEvent: (id: string) => boolean;
  markNpcDefeated: (npcId: string) => void;
  awardBadge: (townId: string) => void;
  /** リーグの バトルが はじまった（とちゅうで やめたら 1人目から に するための しるし） */
  startLeagueBattle: () => void;
  /** リーグで n人目まで つづけて 勝った（5＝チャンピオン） */
  winLeague: (n: number) => void;
  /** 連勝が とぎれた（負け・こうさん・とちゅうで やめた） */
  breakLeague: () => void;
  markEvolved: (uid: string) => void;
  addLegend: (legendId: string) => void;
  clearTeamChapter: (chapterId: string) => void;
  clearTeamHideout: () => void;
  /** 野生の伝説に「みとめられた」ときに1回ぶん記録する */
  recognizeLegend: (legendId: string) => void;
  /** 挑める祠を「いちど開いた」として覚える（足すだけ。増えなければ何もしない・保存しない。2026-12-11） */
  markShrinesReady: (legendIds: string[]) => void;
  /** ナンバリオン GOD に いどんだ 日づけを のこす（日本時間。負けたら・やめたら その日は おしまい。2026-12-21） */
  markGodTry: (day: string) => void;
  /** 今いる ナンバリオンに ✦GOD の しるしを つける（2体目は ふやさない）。つけられたら true */
  markGod: (defId: string) => boolean;

  // --- モンスター ---
  seeMonster: (defId: string) => void;
  catchMonster: (defId: string, level: number, opts?: { hell?: boolean; god?: boolean }) => OwnedMonster;
  /** その子を にがす（MP の量を返す。にがせないときは reason）。図鑑の「つかまえた」は のこる */
  releaseMonster: (uid: string) => { ok: true; mp: number } | { ok: false; reason: string };
  /** テキトウ団の下っ端に負けたとき、手持ちの1体をさらわれた記録にする */
  kidnapMonster: (uid: string, townId: string) => void;
  /** その町の奪還戦に勝ったとき、さらわれていた個体をすべて手持ちに戻す */
  rescueMonsters: (townId: string) => void;
  addExp: (uid: string, exp: number) => { leveled: boolean; newLevel: number; capped: boolean };
  /**
   * 正解した問題の出どころ（サブトピック）のモンスターを育てる（growth.ts）。
   * expFull は出どころのモンスター1体が満額でもらう量。ほかの手持ちには入らない。
   */
  growBySubtopic: (subtopic: string, corrects: number, expFull: number) => GrowthResult[];
  setParty: (uids: string[]) => void;

  // --- HP・アイテム ---
  damage: (n: number) => void;
  healFull: () => void;
  heal: (n: number) => void;
  /** バトルが終わったとき、手持ちそれぞれの残りHPをまとめて保存する */
  setMonsterHps: (hps: Record<string, number>) => void;
  addItem: (id: string, n: number) => void;
  useItem: (id: string) => boolean;

  // --- ガチャ・学習のごほうび ---
  addGachaCoins: (n: number) => void;
  /** 1回まわす。method='mp' のときは、MPを払うのは呼び出し側（払えたあとに呼ぶ） */
  pullGacha: (method: 'coin' | 'mp') => { ok: true; prize: GachaPrize } | { ok: false; reason: string };
  /** きょう あと何回 MPで まわせるか */
  mpPullsLeft: () => number;
  /**
   * 1問正解したときのごほうび（ガチャコイン・ふくしゅうのアイテム）。もらったものの説明を返す。
   * subTopic はその問題の分野（はじめて熟達したかを見る）。
   */
  rewardForCorrect: (kind: LearningRewardKind, subTopic: string) => string[];
}

export const useAdventureStore = create<AdventureState>((set, get) => {
  /** 変更を1か所でまとめて localStorage へ書く */
  const update = (fn: (s: AdventureSave) => AdventureSave) => {
    set(state => {
      const next = { ...fn(state.save), updatedAt: Date.now() };
      persist(next);
      return { save: next };
    });
  };

  return {
    save: load(),
    slots: loadSlots(),

    saveToSlot: index => {
      const { save, slots } = get();
      const next = slots.slice();
      next[index] = { ...save, updatedAt: Date.now() };
      persistSlots(next);
      set({ slots: next });
    },

    loadFromSlot: index => {
      const { slots } = get();
      const slot = slots[index];
      if (!slot) return;
      // 連勝は スロットから もどせない（負けるたびに 読みこみなおす 近道を 作らない）
      const next = { ...hydrateSave(slot), leagueProgress: 0, leagueBattle: false, updatedAt: Date.now() };
      persist(next);
      set({ save: next });
    },

    startGame: (playerName, appearance, starterDefId) => {
      const starter: OwnedMonster = withPowers({
        uid: newUid(), defId: starterDefId, level: 5, exp: 0, caughtAt: Date.now(),
      });
      const base = emptySave();
      // ぼうけんを始める前に れんしゅう・ふくしゅうで もらったコインと道具は、なくさずに持っていく
      const before = get().save;
      const earned: Record<string, number> = {};
      for (const id of ['hintbook', 'charm', 'scroll'] as const) {
        if ((before.items[id] ?? 0) > 0) earned[id] = before.items[id];
      }
      const next: AdventureSave = {
        ...base,
        items: { ...base.items, ...earned },
        gacha: { ...emptyGacha(), ...(before.gacha ?? {}) },
        rewardLog: before.rewardLog,
        masteryCoined: before.masteryCoined ?? base.masteryCoined,
        started: true,
        playerName,
        appearance,
        owned: [starter],
        party: [starter.uid],
        seen: [starterDefId],
        dexCaught: [starterDefId],
      };
      next.maxHp = playerMaxHp(next);
      next.hp = next.maxHp;
      persist(next);
      set({ save: next });
    },

    resetGame: () => {
      const next = emptySave();
      persist(next);
      set({ save: next });
    },

    // 回廊から 出たら 連勝は おわり（かいふく所へ 行って もどる 近道を 作らない）
    setTown: townId => update(s => ({ ...s, townId, ...(s.townId === 'league' && townId !== 'league' ? { leagueProgress: 0, leagueBattle: false } : {}) })),

    markShrinesReady: legendIds => {
      const have = new Set(get().save.shrineReady ?? []);
      const add = legendIds.filter(id => !have.has(id));
      if (add.length === 0) return;
      update(s => ({ ...s, shrineReady: [...(s.shrineReady ?? []), ...add] }));
    },

    markGodTry: day => update(s => (s.godTryDate === day ? s : { ...s, godTryDate: day })),

    markGod: defId => {
      const target = get().save.owned.find(o => o.defId === defId);
      if (!target) return false;
      update(s => ({ ...s, owned: s.owned.map(o => (o.uid === target.uid ? { ...o, god: true } : o)) }));
      return true;
    },

    /** はじめて見るイベントなら true を返し、記録する */
    markEvent: id => {
      const { save } = get();
      if (save.seenEvents.includes(id)) return false;
      update(s => ({ ...s, seenEvents: [...s.seenEvents, id] }));
      return true;
    },

    markNpcDefeated: npcId =>
      update(s =>
        s.defeatedNpcs.includes(npcId) ? s : { ...s, defeatedNpcs: [...s.defeatedNpcs, npcId] },
      ),

    awardBadge: townId =>
      update(s => (s.badges.includes(townId) ? s : { ...s, badges: [...s.badges, townId] })),

    startLeagueBattle: () => update(s => ({ ...s, leagueBattle: true })),

    winLeague: n => update(s => ({
      ...s, leagueBattle: false, leagueProgress: n, leagueBest: Math.max(s.leagueBest ?? 0, n),
      champion: s.champion || n >= LEAGUE_STREAK,
    })),

    breakLeague: () => update(s => ({ ...s, leagueBattle: false, leagueProgress: 0 })),

    markEvolved: uid =>
      update(s => (s.evolved.includes(uid) ? s : { ...s, evolved: [...s.evolved, uid] })),

    addLegend: legendId =>
      update(s => (s.legends.includes(legendId) ? s : { ...s, legends: [...s.legends, legendId] })),

    clearTeamChapter: chapterId =>
      update(s =>
        s.teamChapters.includes(chapterId) ? s : { ...s, teamChapters: [...s.teamChapters, chapterId] },
      ),

    clearTeamHideout: () => update(s => ({ ...s, teamCleared: true })),

    recognizeLegend: legendId =>
      update(s => ({
        ...s,
        wildLegendRecognized: {
          ...s.wildLegendRecognized,
          [legendId]: (s.wildLegendRecognized[legendId] ?? 0) + 1,
        },
      })),

    seeMonster: defId =>
      update(s => (s.seen.includes(defId) ? s : { ...s, seen: [...s.seen, defId] })),

    releaseMonster: uid => {
      const s0 = get().save;
      const o = s0.owned.find(x => x.uid === uid);
      if (!o) return { ok: false, reason: 'その子は いないよ' };
      if (s0.owned.length <= 1) return { ok: false, reason: 'さいごの 1体は にがせないよ' };
      if (s0.legends.includes(o.defId)) return { ok: false, reason: '伝説・幻の モンスターは にがせないよ' };
      const mp = releaseMp(o);
      update(s => {
        const owned = s.owned.filter(x => x.uid !== uid);
        let party = s.party.filter(x => x !== uid);
        // 手持ちが いなくなったら、のこっている子から 1体 入れる
        if (party.length === 0 && owned.length > 0) party = [owned[0].uid];
        return { ...s, owned, party };
      });
      return { ok: true, mp };
    },

    catchMonster: (defId, level, opts) => {
      // つかまえた子は元気な状態で仲間になる(弱らせてから捕まえる都合上、
      // 捕獲時のHPをそのまま引きつぐと瀕死のまま加入してしまうため)
      const mon: OwnedMonster = withPowers({ uid: newUid(), defId, level, exp: 0, caughtAt: Date.now(), ...(opts?.hell && !opts?.god ? { hell: true } : {}), ...(opts?.god ? { god: true } : {}) });
      mon.hp = monsterMaxHp(mon);
      update(s => {
        const party = s.party.length < 3 ? [...s.party, mon.uid] : s.party;
        const seen = s.seen.includes(defId) ? s.seen : [...s.seen, defId];
        const dexCaught = s.dexCaught.includes(defId) ? s.dexCaught : [...s.dexCaught, defId];
        return { ...s, owned: [...s.owned, mon], party, seen, dexCaught };
      });
      return mon;
    },

    kidnapMonster: (uid, townId) =>
      update(s => {
        const mon = s.owned.find(o => o.uid === uid);
        if (!mon) return s;
        return {
          ...s,
          owned: s.owned.filter(o => o.uid !== uid),
          party: s.party.filter(p => p !== uid),
          kidnapped: [...s.kidnapped, { mon, townId }],
        };
      }),

    rescueMonsters: townId =>
      update(s => {
        const back = s.kidnapped.filter(k => k.townId === townId);
        if (back.length === 0) return s;
        const kidnapped = s.kidnapped.filter(k => k.townId !== townId);
        let party = s.party;
        for (const k of back) {
          if (party.length < 3) party = [...party, k.mon.uid];
        }
        return { ...s, owned: [...s.owned, ...back.map(k => k.mon)], party, kidnapped };
      }),

    addExp: (uid, exp) => {
      let leveled = false;
      let newLevel = 1;
      let capped = false;
      update(s => {
        const owned = s.owned.map(o => {
          if (o.uid !== uid) return o;
          const beforeMax = monsterMaxHp(o);
          const beforeHp = monsterHp(o);
          // レベルの上限は単元のかけらで上がる。上限では、つぎのレベルの手前までためておく（上限が上がったら すぐ1つ上がる）
          const cap = levelCapOf(getMonster(o.defId));
          let lv = o.level;
          // アビリティ「まなびのたね」は けいけんち +20%
          let ex = o.exp + Math.round(exp * abilityExpMult(o));
          while (ex >= expToNext(lv) && lv < cap) {
            ex -= expToNext(lv);
            lv += 1;
            leveled = true;
          }
          if (lv >= cap) {
            capped = true;
            ex = Math.min(ex, expToNext(lv) - 1);
          }
          newLevel = lv;
          const grown = { ...o, level: lv, exp: ex };
          // レベルが上がって最大HPが伸びたぶんは、いまのHPにもそのまま足す。
          // ただし たおれている子(HP0)が レベルアップで勝手に復活しないようにする。
          const gainedMax = monsterMaxHp(grown) - beforeMax;
          return {
            ...grown,
            hp: beforeHp <= 0 ? 0 : Math.min(beforeHp + gainedMax, monsterMaxHp(grown)),
          };
        });
        const next = { ...s, owned };
        // 手持ちが育つとプレイヤーのHP上限も上がる
        const maxHp = playerMaxHp(next);
        return { ...next, maxHp, hp: Math.min(next.hp + (maxHp - s.maxHp), maxHp) };
      });
      return { leveled, newLevel, capped };
    },

    growBySubtopic: (subtopic, corrects, expFull) => {
      const results: GrowthResult[] = [];
      if (!subtopic || corrects <= 0 || expFull <= 0) return results;
      const s0 = get().save;
      const date = todayKey();
      const log = s0.growthLog?.date === date ? { ...s0.growthLog.used } : {};
      const gains: { uid: string; defId: string; exp: number; source: boolean }[] = [];
      // 出どころのモンスター（同じ種類を何体か持っていれば、どれも育つ。1日の数は種類ごと）
      const sources = s0.owned.filter(o => getMonster(o.defId)?.subtopic === subtopic);
      const defIds = Array.from(new Set(sources.map(o => o.defId)));
      for (const defId of defIds) {
        const d = dailyEffective(log[defId] ?? 0, corrects);
        log[defId] = d.used;
        const exp = Math.round(expFull * (d.effective / corrects));
        for (const o of sources.filter(x => x.defId === defId)) gains.push({ uid: o.uid, defId, exp, source: true });
      }
      // 仲間にした伝説・幻は 分野が無いので、担当の単元（legend.units）の正解で 半分ずつ育つ（2026-11-12 先生と決めた）
      const unit = MONSTER_DEX.find(m => m.subtopic === subtopic)?.unit;
      const legendOwned = unit
        ? s0.owned.filter(o => ALL_LEGENDS.some(l => l.id === o.defId && l.units.includes(unit)))
        : [];
      const legendIds = Array.from(new Set(legendOwned.map(o => o.defId)));
      for (const defId of legendIds) {
        const d = dailyEffective(log[defId] ?? 0, corrects);
        log[defId] = d.used;
        const exp = Math.round(expFull * LEGEND_GROWTH_RATE * (d.effective / corrects));
        for (const o of legendOwned.filter(x => x.defId === defId)) gains.push({ uid: o.uid, defId, exp, source: true });
      }
      if (defIds.length || legendIds.length) update(s => ({ ...s, growthLog: { date, used: log } }));
      for (const g of gains) {
        if (g.exp <= 0) continue;
        const r = get().addExp(g.uid, g.exp);
        results.push({ uid: g.uid, defId: g.defId, gained: g.exp, source: g.source, ...r });
      }
      return results;
    },

    setParty: uids => update(s => ({ ...s, party: uids.slice(0, 3) })),

    damage: n => update(s => ({ ...s, hp: Math.max(0, s.hp - n) })),

    /** かいふく所: 手持ちも預けている子もふくめて、ぜんいん全回復にする */
    healFull: () =>
      update(s => ({
        ...s,
        owned: s.owned.map(o => ({ ...o, hp: monsterMaxHp(o) })),
        hp: playerMaxHp(s),
        maxHp: playerMaxHp(s),
      })),

    heal: n => update(s => ({ ...s, hp: Math.min(s.maxHp, s.hp + n) })),

    setMonsterHps: hps =>
      update(s => ({
        ...s,
        owned: s.owned.map(o =>
          hps[o.uid] === undefined
            ? o
            : { ...o, hp: Math.max(0, Math.min(hps[o.uid], monsterMaxHp(o))) },
        ),
      })),

    addItem: (id, n) =>
      update(s => ({ ...s, items: { ...s.items, [id]: (s.items[id] ?? 0) + n } })),

    useItem: id => {
      const { save } = get();
      if ((save.items[id] ?? 0) <= 0) return false;
      update(s => ({ ...s, items: { ...s.items, [id]: (s.items[id] ?? 0) - 1 } }));
      return true;
    },

    addGachaCoins: n => update(s => {
      const g = { ...emptyGacha(), ...(s.gacha ?? {}) };
      return { ...s, gacha: { ...g, coins: Math.max(0, g.coins + n) } };
    }),

    mpPullsLeft: () => {
      const g = get().save.gacha ?? emptyGacha();
      const used = g.mpPulls.date === todayKey() ? g.mpPulls.count : 0;
      return Math.max(0, GACHA_RULES.mpPullsPerDay - used);
    },

    pullGacha: method => {
      const s0 = get().save;
      const g0 = { ...emptyGacha(), ...(s0.gacha ?? {}) };
      const date = todayKey();
      if (method === 'coin' && g0.coins <= 0) return { ok: false, reason: 'コインが ないよ' };
      if (method === 'mp' && get().mpPullsLeft() <= 0) return { ok: false, reason: 'MPで まわせるのは 1日 3回までだよ' };
      const prize = rollGacha(g0.sinceSticker, g0.stickers);
      update(s => {
        const g = { ...emptyGacha(), ...(s.gacha ?? {}) };
        const next: GachaSave = {
          ...g,
          coins: method === 'coin' ? g.coins - 1 : g.coins,
          pulls: g.pulls + 1,
          sinceSticker: prize.kind === 'sticker' ? 0 : g.sinceSticker + 1,
          stickers: prize.kind === 'sticker'
            ? { ...g.stickers, [prize.sticker.id]: (g.stickers[prize.sticker.id] ?? 0) + 1 }
            : g.stickers,
          mpPulls: method === 'mp'
            ? { date, count: (g.mpPulls.date === date ? g.mpPulls.count : 0) + 1 }
            : g.mpPulls,
        };
        const items = prize.kind === 'item'
          ? { ...s.items, [prize.item]: (s.items[prize.item] ?? 0) + prize.count }
          : s.items;
        return { ...s, gacha: next, items };
      });
      return { ok: true, prize };
    },

    rewardForCorrect: (kind, subTopic) => {
      const messages: string[] = [];
      const date = todayKey();
      update(s => {
        const log = { ...freshRewardLog(s.rewardLog, date) };
        const got = { ...log.got };
        const items = { ...s.items };
        let coins = 0;
        const room = (key: keyof typeof LEARNING_REWARDS.dailyMax) =>
          (got[key] ?? 0) < LEARNING_REWARDS.dailyMax[key];
        const giveItem = (id: ItemId) => {
          if (!room(id as keyof typeof LEARNING_REWARDS.dailyMax)) return;
          got[id] = (got[id] ?? 0) + 1;
          items[id] = (items[id] ?? 0) + 1;
          messages.push(`${ITEMS[id].icon} ${ITEMS[id].name}を もらった！`);
        };
        const giveCoin = (n: number, why: string) => {
          const can = Math.min(n, LEARNING_REWARDS.dailyMax.coin - (got.coin ?? 0));
          if (can <= 0) return;
          got.coin = (got.coin ?? 0) + can;
          coins += can;
          messages.push(`🪙 ガチャコインを ${can}まい もらった！（${why}）`);
        };

        if (!log.firstCorrectDone) {
          log.firstCorrectDone = true;
          giveCoin(LEARNING_REWARDS.coinFirstCorrectOfDay, 'きょう はじめての せいかい');
        }
        let masteryCoined = s.masteryCoined ?? [];
        if (subTopic && getAllMastery()[subTopic]?.mastered && !masteryCoined.includes(subTopic)) {
          masteryCoined = [...masteryCoined, subTopic];
          giveCoin(LEARNING_REWARDS.coinNewMastery, `「${subTopic}」を 熟達`);
        }
        if (kind === 'review') {
          log.reviewCorrects += 1;
          if (log.reviewCorrects % LEARNING_REWARDS.reviewPerHintbook === 0) giveItem('hintbook');
          if (log.reviewCorrects % LEARNING_REWARDS.reviewPerCharm === 0) giveItem('charm');
        }
        if (kind === 'mix') {
          log.mixCorrects += 1;
          if (log.mixCorrects % LEARNING_REWARDS.mixPerScroll === 0) giveItem('scroll');
        }
        const g = { ...emptyGacha(), ...(s.gacha ?? {}) };
        return {
          ...s, items, masteryCoined,
          rewardLog: { ...log, got },
          gacha: coins ? { ...g, coins: g.coins + coins } : g,
        };
      });
      return messages;
    },
  };
});

// ============================================================
// 参照ヘルパー
// ============================================================

export const getOwned = (save: AdventureSave, uid: string): OwnedMonster | undefined =>
  save.owned.find(o => o.uid === uid);

export const getPartyMonsters = (save: AdventureSave) =>
  save.party
    .map(uid => save.owned.find(o => o.uid === uid))
    .filter((o): o is OwnedMonster => Boolean(o))
    .map(o => ({ owned: o, def: getMonster(o.defId)! }))
    .filter(x => Boolean(x.def));

/** 手持ちの合計こうげき力。バトルのダメージ計算に使う。 */
export const partyAttack = (save: AdventureSave): number => {
  const party = getPartyMonsters(save);
  if (party.length === 0) return 8;
  return party.reduce((sum, p) => sum + statsAtLevel(p.def, p.owned.level).atk, 0) / party.length;
};

/** 図鑑の達成率(ゲットした数 / 全151体) */
export const dexProgress = (save: AdventureSave) => {
  const caught = new Set(save.dexCaught);
  const total = MONSTER_DEX.length;
  return {
    caught: MONSTER_DEX.filter(m => caught.has(m.id)).length,
    seen: MONSTER_DEX.filter(m => save.seen.includes(m.id)).length,
    total,
  };
};

/** バッジ名の一覧(獲得順ではなく町の順) */
export const badgeList = (save: AdventureSave) =>
  TOWNS.filter(t => save.badges.includes(t.id)).map(t => ({
    townId: t.id, name: BADGE_NAMES[t.id] ?? t.name, type: t.type,
  }));

/** リーグに挑戦できるか(14バッジすべて) */
export const canChallengeLeague = (save: AdventureSave): boolean =>
  TOWNS.every(t => save.badges.includes(t.id));


// ============================================================
// ジム(単元マスター)への挑戦条件
// ============================================================

/**
 * その町のマスターに挑めるか。
 *
 * 「正解数」は学習記録(learningLogService)の単元別集計をそのまま見るので、
 * 練習モードでその単元をやりこんだ子は、バトルをしなくても条件を満たせる。
 * 学習の実績とゲームの進行を別々にしないための設計。
 */
export const gymProgress = (save: AdventureSave, town: TownDef): GymProgress => {
  // リーグの回廊など、14の町にない場所でも落ちないようにその場で計算する
  // 持っているバッジが ふえるほど きびしくなる（その町のバッジは数えない。2026-11-12）
  const badgesElsewhere = save.badges.filter(id => id !== town.id).length;
  const req = requirementFor(town, badgesElsewhere);
  const trainersBeaten = req.trainerIds.filter(id => save.defeatedNpcs.includes(id)).length;

  const unitDefIds = new Set((MONSTERS_BY_UNIT[town.unit] ?? []).map(m => m.id));
  const caught = save.dexCaught.filter(id => unitDefIds.has(id)).length;

  const mastery = getAllMastery();
  const correct = (MONSTERS_BY_UNIT[town.unit] ?? []).reduce(
    (sum, m) => sum + (mastery[m.subtopic]?.corrects ?? 0),
    0,
  );

  return {
    trainersBeaten,
    trainersNeeded: req.trainerIds.length,
    caught,
    caughtNeeded: req.catchCount,
    correct,
    correctNeeded: req.correctCount,
    ready:
      trainersBeaten >= req.trainerIds.length &&
      caught >= req.catchCount &&
      correct >= req.correctCount,
  };
};

export const gymProgressById = (save: AdventureSave, townId: string): GymProgress | null => {
  const town = getTown(townId);
  return town ? gymProgress(save, town) : null;
};


// ============================================================
// ステータス(トレーナーカード)と称号
// ============================================================

export interface AdventureStats extends Record<RankStatKey, number> {
  /** 図鑑の総数(151) */
  dexTotal: number;
}

/**
 * 冒険の実績をまとめて数える。
 * すべてセーブと学習記録から毎回計算するだけなので、条件を後から変えても
 * 過去のプレイに さかのぼって反映される(別に集計を持たないための設計)。
 */
export const adventureStats = (save: AdventureSave): AdventureStats => {
  const mastery = getAllMastery();
  const correct = MONSTER_DEX.reduce(
    (sum, m) => sum + (mastery[m.subtopic]?.corrects ?? 0),
    0,
  );
  const caught = new Set(save.dexCaught);
  const visited = new Set(
    save.seenEvents.filter(e => e.startsWith('intro:')).map(e => e.slice(6)),
  );
  // 現在いる町は必ず訪問ずみとして数える
  visited.add(save.townId);

  return {
    badges: save.badges.length,
    caught: MONSTER_DEX.filter(m => caught.has(m.id)).length,
    seen: MONSTER_DEX.filter(m => save.seen.includes(m.id)).length,
    trainersBeaten: save.defeatedNpcs.length,
    correct,
    maxLevel: save.owned.reduce((mx, o) => Math.max(mx, o.level), 0),
    towns: visited.size,
    league: Math.max(save.champion ? LEAGUE_STREAK : 0, save.leagueBest ?? 0),
    god: save.owned.filter(o => o.god).length,
    dexTotal: MONSTER_DEX.length,
  };
};

/** いま獲得している称号 */
export const earnedAdventureTitles = (save: AdventureSave): AdventureTitleDef[] => {
  const st = adventureStats(save);
  return ADVENTURE_TITLES.filter(t => st[t.stat] >= t.value);
};

/** つぎに手が届きそうな称号(達成率の高い順に3つ) */
export const nextAdventureTitles = (save: AdventureSave, count = 3) => {
  const st = adventureStats(save);
  return ADVENTURE_TITLES
    .filter(t => st[t.stat] < t.value)
    .map(t => ({ def: t, current: st[t.stat], ratio: st[t.stat] / t.value }))
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, count);
};

export const adventureRank = (save: AdventureSave) => {
  const st = adventureStats(save);
  return trainerRank(rankPoints(st));
};


// ============================================================
// 進化(熟達したときだけ起きる)
// ============================================================

/**
 * その個体が進化できるか。条件は「そのサブトピックで5問連続正解(熟達)」で、
 * 判定は learningLogService の mastered をそのまま見る。
 * 根拠: マスタリー・ラーニングのメタ分析(エビデンスレベル1a)。
 * ゲームでいちばん嬉しい瞬間を、学習の到達点と同じタイミングにするための設計。
 */
export const canEvolve = (save: AdventureSave, owned: OwnedMonster): boolean => {
  if (save.evolved.includes(owned.uid)) return false;
  const def = getMonster(owned.defId);
  if (!def?.evolution) return false;
  return Boolean(getAllMastery()[def.subtopic]?.mastered);
};

/** いま進化できる手持ちを返す(バトル終了後にまとめて演出するため) */
export const evolvableInParty = (save: AdventureSave) =>
  save.party
    .map(uid => save.owned.find(o => o.uid === uid))
    .filter((o): o is OwnedMonster => Boolean(o))
    .filter(o => canEvolve(save, o))
    .map(o => ({ owned: o, def: getMonster(o.defId)! }));

/** 表示に使うスプライトID(進化ずみなら進化後) */
export const spriteIdFor = (save: AdventureSave, owned: OwnedMonster): string => {
  const def = getMonster(owned.defId);
  if (!def) return owned.defId;
  return save.evolved.includes(owned.uid) && def.evolution ? def.evolution.id : def.id;
};

/** 表示に使う名前(進化ずみなら進化後) */
export const displayNameFor = (save: AdventureSave, owned: OwnedMonster): string => {
  if (owned.nickname) return owned.nickname;
  const def = getMonster(owned.defId);
  if (!def) return '???';
  return save.evolved.includes(owned.uid) && def.evolution ? def.evolution.name : def.name;
};

// ============================================================
// 伝説の祠
// ============================================================

export interface ShrineState {
  legend: LegendDef;
  /** 条件を満たして挑戦できるか */
  ready: boolean;
  /** すでに仲間にしたか */
  taken: boolean;
  /** あと何が足りないか(表示用) */
  missing: string[];
}

/**
 * 祠の状態。「その単元を制覇した」ことを条件にしている。
 * バッジを取っただけでは足りず、図鑑を8割埋め、問題で熟達している必要がある。
 * = その単元を本当に使いこなせた人にだけ姿を見せる。
 *
 * 熟達は、単元ごとに「SANMON の中の熟達」か「単元アプリ（＋スタミナ道場）の熟達」のどちらかで満たせる（2026-12-10。
 * 判定は utils/shrineMastery.ts）。単元アプリ側はサーバの記録なので appMastery で渡す（名乗っていないときは渡さない＝SANMON の中だけ）。
 * 画面で祠の状態を出す所は、すべて同じ appMastery を渡すこと（食いちがうと「光っているのに入れない」が起きる）。
 */
export const shrineState = (save: AdventureSave, legend: LegendDef, appMastery?: AppMasteryByUnit | null): ShrineState => {
  const taken = save.legends.includes(legend.id);
  // いちど開いた祠は 閉じない（2026-12-11）。単元アプリの熟達が まちがいで 0 に戻っても、ready のまま
  if (save.shrineReady?.includes(legend.id)) return { legend, taken, ready: true, missing: [] };
  const missing: string[] = [];

  if (legend.kind === 'mythical') {
    // 幻は地方ぜんたいの達成が条件
    if (legend.id === 'mythical-zero') {
      const caught = dexProgress(save).caught;
      if (caught < 100) missing.push(`モンスターを 100しゅるい つかまえる (${caught} / 100)`);
    } else {
      if (!save.champion) missing.push('ナンバーリーグで 5人に つづけて かつ');
      const badges = save.badges.length;
      if (badges < TOWNS.length) missing.push(`${TOWNS.length}この バッジを 集める (${badges} / ${TOWNS.length})`);
      const legendCount = save.legends.filter(id => id.startsWith('legend-')).length;
      if (legendCount < 7) missing.push(`7体の 伝説を 仲間にする (${legendCount} / 7)`);
    }
    return { legend, taken, ready: missing.length === 0, missing };
  }

  // 野生の「おためし」遭遇で3回みとめられていれば、本来の条件を待たず挑める
  if ((save.wildLegendRecognized[legend.id] ?? 0) >= 3) {
    return { legend, taken, ready: true, missing: [] };
  }

  // 伝説はそのタイプの全単元を「制覇」していること
  const mastery = getAllMastery();
  for (const unit of legend.units) {
    const town = TOWNS.find(t => t.unit === unit);
    if (town && !save.badges.includes(town.id)) {
      missing.push(`${town.name}の バッジを 取る`);
    }
    const pool = MONSTERS_BY_UNIT[unit] ?? [];
    const caughtIds = new Set(save.dexCaught);
    const caught = pool.filter(m => caughtIds.has(m.id)).length;
    const need = Math.ceil(pool.length * 0.8);
    if (caught < need) {
      missing.push(`${unit}の モンスターを あと${need - caught}体 つかまえる`);
    }
    const mastered = pool.filter(m => mastery[m.subtopic]?.mastered).length;
    const unitMastery = shrineUnitMastery(unit, pool.length, mastered, appMastery);
    if (unitMastery.message) missing.push(unitMastery.message);
  }

  return { legend, taken, ready: missing.length === 0, missing };
};

/** その町にある祠の状態一覧 */
export const shrinesInTown = (save: AdventureSave, townId: string, appMastery?: AppMasteryByUnit | null): ShrineState[] =>
  legendsInTown(townId).map(l => shrineState(save, l, appMastery));

/**
 * いま「挑める」祠の伝説 id（すべての町・幻もふくむ）。markShrinesReady に渡して「いちど開いた祠」として覚える（2026-12-11）。
 * 祠の状態は shrinesInTown だけで出す（appMastery を渡す。ここも同じ）。
 */
export const readyShrineIds = (save: AdventureSave, appMastery?: AppMasteryByUnit | null): string[] =>
  Array.from(new Set(ALL_LEGENDS.map(l => l.townId)))
    .flatMap(townId => shrinesInTown(save, townId, appMastery))
    .filter(st => st.ready)
    .map(st => st.legend.id);

// ============================================================
// テキトウ団
// ============================================================

/** その町で発生すべき章(バッジ数の条件を満たし、未クリアのもの) */
export const pendingTeamChapter = (save: AdventureSave, townId: string) =>
  TEAM_CHAPTERS.find(
    c =>
      c.townId === townId &&
      save.badges.length >= c.requiredBadges &&
      !save.teamChapters.includes(c.id),
  ) ?? null;

/** アジトに入れるか(5章すべてクリア + 14バッジ) */
export const canEnterHideout = (save: AdventureSave): boolean =>
  !save.teamCleared &&
  save.badges.length >= TEAM_HIDEOUT.requiredBadges &&
  TEAM_CHAPTERS.every(c => save.teamChapters.includes(c.id));

/** 伝説をまだ仲間にしていない数(図鑑表示用) */
export const legendProgress = (save: AdventureSave) => ({
  taken: save.legends.length,
  total: ALL_LEGENDS.length,
});

// ============================================================
// テキトウ団の下っ端(待ち伏せ・奪還)
// ============================================================

/**
 * その町で下っ端が待ち伏せしはじめる条件。
 * 「その町のモンスターを3体捕まえた」か「その町のサブトピックを1つ熟達した」の
 * どちらか一方で成立する(捕獲派・練習派、どちらの遊び方でも起きるように)。
 */
export const ambushCondition = (save: AdventureSave, town: TownDef): boolean => {
  const pool = MONSTERS_BY_UNIT[town.unit] ?? [];
  const unitIds = new Set(pool.map(m => m.id));
  const caught = save.dexCaught.filter(id => unitIds.has(id)).length;
  if (caught >= 3) return true;
  const mastery = getAllMastery();
  return pool.some(m => mastery[m.subtopic]?.mastered);
};

/** その町でさらわれたままの個体一覧 */
export const kidnappedInTown = (save: AdventureSave, townId: string): KidnappedRecord[] =>
  save.kidnapped.filter(k => k.townId === townId);

/**
 * 下っ端に負けたとき、手持ちからさらう1体を選ぶ。
 * その町のモンスターを優先し、手持ちが1体だけなら詰まないよう何もさらわない。
 */
export const pickKidnapCandidate = (save: AdventureSave, townId: string): string | null => {
  if (save.party.length <= 1) return null;
  const town = getTown(townId);
  const unitIds = new Set((town ? MONSTERS_BY_UNIT[town.unit] : undefined)?.map(m => m.id) ?? []);
  const inUnit = save.party.filter(uid => {
    const o = save.owned.find(x => x.uid === uid);
    return o && unitIds.has(o.defId);
  });
  return inUnit[0] ?? save.party[Math.floor(Math.random() * save.party.length)] ?? null;
};
