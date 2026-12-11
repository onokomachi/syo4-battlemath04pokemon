// このファイルは単元アプリ syo4-oresenngurafutohyou の src/lib/missTypes.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * まちがいの「型」の名前（PRISM が項目ごとに「多いまちがい」として数える）。
 *
 * 問題は毎回ランダムに作られるので、答えの値（23 など）を数えても意味がない。
 * ここで「どうまちがえたか」の短い名前にする。名前は PRISM にそのまま出るので、
 * 子どもの答えの値や問題の数字を入れない（10文字ほど・ひらがなと漢字）。
 * 変えるときは PRISM の表示と、すでに集まった記録の名前がずれないよう、足すだけにする。
 *
 * 記録されるのは「その問題の最初のまちがい」だけ（kit の RoundRecorder.mistake）。
 */
export const MISS = {
  /* グラフを読む */
  tickSize: '1目もりの大きさ',
  tickCount: '目もりのかぞえ',
  valueNear: '近い数字だけ読んだ',
  valueSlide: '横のよみちがい',
  valueOff1: '1目もりずれた',
  axisMix: 'たてよこの取りちがえ',
  hiLo: '高い低いがぎゃく',
  diffMix: '差ではなく値を答えた',
  diffAdd: 'たし算にした',
  /* 変わり方 */
  trendReverse: 'ふえるへるがぎゃく',
  trendFlat: '変わらないを見落とし',
  valueBased: '値の大きさで決めた',
  slopeRead: 'かたむきの見かた',
  amountMix: '変わった量の取りちがえ',
  /* かく */
  scaleBig: '目もりが大きすぎる',
  scaleSmall: '目もりが小さすぎる',
  scaleUneven: '目もりがふぞろい',
  baseHigh: 'はじめの数が高すぎる',
  dotOff: '点の位置がずれた',
  dotWrong: '点の高さのまちがい',
  lineOrder: '結ぶ順がちがう',
  titleWrong: '題のえらびちがい',
  unitWrong: '単位のえらびちがい',
  /* くふう */
  waveMissed: '波線を見落とした',
  waveMeaning: '波線の意味',
  omitWrong: '省くところのまちがい',
  twoScale: '目もりのちがいを見ない',
  /* えらぶ・組み合わせ */
  barForChange: '変わり方なのに棒',
  lineForCompare: 'くらべるのに折れ線',
  axisLR: '左右の目もりのとりちがえ',
  explainWrong: '説明のえらびちがい',
  /* 表 */
  cardRow: 'たての見方のまちがい',
  cardCol: '横の見方のまちがい',
  cardBoth: 'たても横もまちがい',
  tallyDouble: '二重に数えた',
  tallyMiss: '数えもらし',
  totalOff: '合計のたしまちがい',
  totalMismatch: 'たてと横の合計がちがう',
  cellMix: 'ますの取りちがえ',
  other: 'その他',
} as const;

/** エラーハンター：どの場面でつまずいたか＋その問題のまちがいの種類（理由の文の先頭） */
export function missErrorHunter(stage: '判定' | '直す' | '理由', reason: string): string {
  return `${stage}：${reason}`.slice(0, 40);
}
