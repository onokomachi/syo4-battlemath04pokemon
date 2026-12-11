// このファイルは単元アプリ syo4-kakunoookisa の src/lib/missTypes.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * まちがいの「型」の名前（PRISM が項目ごとに「多いまちがい」として数える）。
 *
 * 問題は毎回ランダムに作られるので、答えの値（350000000 など）を数えても意味がない。
 * ここで「どうまちがえたか」の短い名前にする。名前は PRISM にそのまま出るので、
 * 子どもの答えの値や問題の数字を入れない（10文字ほど・ひらがなと漢字）。
 * 変えるときは PRISM の表示と、すでに集まった記録の名前がずれないよう、足すだけにする。
 *
 * 記録されるのは「その問題の最初のまちがい」だけ（kit の RoundRecorder.mistake）。
 */
export const MISS = {
  lengthBig: '辺の長さで比べた',
  rightCount: '直角のこ数のかぞえまちがい',
  turnMix: '半回転と1回転のとりちがえ',
  inOut: '内がわと外がわの読みちがい',
  zeroLine: '0°の線を辺にあわせていない',
  centerWrong: '中心を頂点にあわせていない',
  alignWrong: '分度器の向きがちがう',
  scalePick: '目もりの内外えらびまちがい',
  supp: '180°以下のほうの角を答えた',
  plusMinus: '180°と360°のとりちがえ',
  exprMix: '式のえらびまちがい',
  drawSide: '反対がわにかいた',
  drawOff: '角度がずれた',
  jougi3060: '30°と60°のとりちがえ',
  jougiSumDiff: 'たす・ひくのとりちがえ',
  oppLine: '向かい合う角を180°からひいた',
  adjEqual: 'となり合う角を同じとした',
  lineMix: '一直線を360°とした',
  aroundMix: '1回転を180°とした',
  clockHour: '短針の動きを見ていない',
  clockBig: '大きいほうの角を答えた',
  addOnly: 'たしただけで答えた',
  stepWrong: '手順のとちゅうでまちがい',
  other: 'その他',
} as const;

/** エラーハンター：どの場面でつまずいたか＋その問題のまちがいの種類（理由の文の先頭） */
export function missErrorHunter(stage: '判定' | '直す' | '理由', reason: string): string {
  return `${stage}：${reason}`.slice(0, 40);
}
