/**
 * ナンバーリーグ 5連戦（2026-12-23 先生と決めた）。数と きまりは ここの 1か所。
 *
 *  - 四天王4人 → チャンピオンに **つづけて** 勝つと チャンピオン。1回でも 負けたら 1人目から。
 *    こうさん・バトルの とちゅうで やめる・回廊から 町へ 出る も 同じ（1人目から）。
 *    バトルの 外で 画面を とじるのは だいじょうぶ（回廊の 中なら つづきから）。
 *  - あいだの 回復は なし（HPは もちこす）。どうぐは 四天王まで 使える。
 *  - チャンピオンは HELL級：5体・苦手な問題が 中心・時間 0.6倍・時計の こうげき・ヒント／どうぐ／もう一度なし。
 *    1体は 少なくとも 4問（1問で へるのは さいだいHPの 4分の1まで）＝ぜんぶで **20問いじょう** 正解しないと 勝てない。
 *  - 前の きまりの 記録（四天王の 進み・チャンピオン）は ぜんいん 1回だけ 消した（`resetOldLeague`。前の 値は `leagueOld` に のこる）。
 * 数を かえたら `node scripts/sim-league.mjs` と `node scripts/verify-league-run.mjs`。くわしくは docs/BATTLE.md。
 */

/** つづけて 勝つ 人数（四天王4＋チャンピオン） */
export const LEAGUE_STREAK = 5;
/** セーブの きまりの 版（これより 古い セーブは 1回だけ 記録を 消す） */
export const LEAGUE_RULE_VER = 2;

/** チャンピオンの モンスターの 数・レベル */
export const CHAMP_LEVEL = 60;
/** くり出す 単元ボス（この 順。タイプが ばらける ように） */
export const CHAMP_UNITS: readonly string[] = ['わり算の筆算(÷2けた)', '面積', '分数', '倍の見方', '大きい数のしくみ'];
/** 1体を たおすのに いる 正解の数（少なくとも） */
export const CHAMP_MIN_HITS = 4;
/** 出す 問題の むずかしさの 下限（この中から 苦手な 3分の1） */
export const CHAMP_MIN_DIFFICULTY = 3;

/** チャンピオンの モンスターの さいだいHP（手持ちで いちばん つよい子でも CHAMP_MIN_HITS 回） */
export const champMaxHp = (baseMaxHp: number, bestHit: number, difficulty: number): number => {
  const tough = 1 - Math.min(0.25, (difficulty - 1) * 0.05);
  return Math.max(baseMaxHp, Math.round(bestHit * 1.35 * tough * CHAMP_MIN_HITS));
};
/** 1問で へる HP の 上限（会心・とくせいが かさなっても 4問より はやく たおれない） */
export const champHitCap = (maxHp: number): number => Math.ceil(maxHp / CHAMP_MIN_HITS);

interface LeagueSave {
  leagueProgress: number;
  champion: boolean;
  leagueRule?: number;
  leagueBest?: number;
  leagueBattle?: boolean;
  leagueOld?: { progress: number; champion: boolean };
  shrineReady?: string[];
  badges: string[];
  legends: string[];
}
/** 前の きまりの 記録を 1回だけ 消す。いちど ひらいた ナンバリオンの 祠は とじない（さきに 覚えさせる） */
export const resetOldLeague = <T extends LeagueSave>(s: T, mythicalReady: boolean): T => {
  if (s.leagueRule === LEAGUE_RULE_VER) return s;
  const ready = s.shrineReady ?? [];
  return {
    ...s,
    leagueRule: LEAGUE_RULE_VER,
    leagueOld: { progress: s.leagueProgress, champion: s.champion },
    leagueProgress: 0, leagueBest: 0, leagueBattle: false, champion: false,
    ...(mythicalReady && !ready.includes('mythical-number') ? { shrineReady: [...ready, 'mythical-number'] } : {}),
  };
};
