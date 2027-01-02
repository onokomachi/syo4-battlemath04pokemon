// 作りものの 進みぐあい（おためし。学級コード・番号・子どもの 記録は ない）
const KEYS = ['bignum','graph','div1','angle','suihei','decimal','div2','rounding','calcrules','area','decmuldiv','fraction','change','solid','ratio'];
const LINES = ['barbarian','archer','giant','magic','speed','flying','healer','bomber','boss_titan','boss_artillery','boss_overlord'];
export const GUIDES = ['sortie','base','formation','army','collect','expedition','friend','versus','training','welcome','battle','territory','research','legends','patrol','stage','home'];
export function storage({ level = 22, cleared = 7, flags = 0, formation = ['barbarian','archer','giant','magic','speed'], layouts = {} } = {}) {
  const army = Object.fromEntries(LINES.map((id) => [id, { level, xp: 0, totalBattles: 10 }]));
  const ch = (n) => Array.from({ length: n }, (_, i) => 'ch' + (i + 1));
  const wrap = (state) => JSON.stringify({ state, version: 0 });
  return {
    'catwars-guide-seen-v1': JSON.stringify(GUIDES),
    'neo-academia-army': wrap({ army, formation }),
    'catwars-campaign': wrap({ clearedChapters: ch(cleared), tierCleared: [], lossStreak: {}, attempts: {}, stars: Object.fromEntries(ch(cleared).map((c) => [c, 3])), masteryMet: ch(8), lastChapterId: 'ch8', settledBattleId: null }),
    'catwars-base-v2': wrap({ owned: { WALL: 12, CANNON: 4, HIDDEN_TESLA: 2, ARMY_CAMP: 2, BARRACKS: 3, GOLD_MINE: 2 }, levels: { CANNON: 4, HIDDEN_TESLA: 4, WALL: 3 }, layouts }),
    'catwars-study': wrap({ perfect: {}, todayPerfect: 60, todayDate: '2027-01-08' }),
    'catwars-territory-v1': wrap({ open: KEYS, wins: Object.fromEntries(KEYS.map((k, i) => [k, i < flags ? 3 : 1])), flags: KEYS.slice(0, flags).map((k) => 'b:' + k), settledBattleId: null }),
    'catwars-pinch-hint-v1': '1',
    'catwars-popvideo-v1': JSON.stringify({ day: '2027-01-08', seen: ['sortie'] }),
  };
}
