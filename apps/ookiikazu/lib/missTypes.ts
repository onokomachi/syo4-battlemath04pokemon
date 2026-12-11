// このファイルは単元アプリ syo4-ookiikazunosikumi の src/lib/missTypes.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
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
  zeroDropped: '0をぬかした',
  zeroTooMany: '0が多い',
  zeroNumber: '0の数ちがい',
  groupShift: '4けた区切りのずれ',
  unitMix: '単位のとりちがえ',
  place1: '位が1つずれた',
  countMix: '10こ100この取りちがえ',
  tickSize: '1目もりの大きさ',
  tickCount: '目もりのかぞえ',
  tickSide: '左右がぎゃく',
  dirReverse: '位をずらす向きが逆',
  leadingOnly: '先頭の数字だけで比べた',
  digitCount: 'けた数を見ない',
  sameThought: '同じだと思った',
  leadingZero: '先頭に0をおいた',
  orderReverse: '大小の順がぎゃく',
  condForgot: '条件をわすれた',
  nearMiss: '目標に近くない',
  opMix: '計算のとりちがえ',
  shiftForgot: '部分積をずらさない',
  cellWrong: 'マスの数ちがい',
  stepWrong: '手順のとちゅうでまちがい',
  other: 'その他',
} as const;

/** エラーハンター：どの場面でつまずいたか＋その問題のまちがいの種類（理由の文の先頭） */
export function missErrorHunter(stage: '判定' | '直す' | '理由', reason: string): string {
  return `${stage}：${reason}`.slice(0, 40);
}
