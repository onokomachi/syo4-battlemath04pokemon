// このファイルは単元アプリ syo4-ookiikazunosikumi の src/lib/jpnum.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 大きい数の 書き表し方・読み方の 道具（純粋関数。画面にも検証スクリプトにも使う）。
 *
 * 数は JavaScript の number（2^53 未満）で持つ。このアプリの数は 千兆（10^15）の 手前までに 収める
 * （いちばん上の 4けたの まとまりは 999 まで。MAX_N を こえない）。
 */

export const MAX_N = 999_999_999_999_999; // 999兆9999億9999万9999

const K = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const SUFFIX = ['', '万', '億', '兆'];

/** 一の位から 数えた 位の名前（0=一の位 … 15=千兆の位） */
export const PLACE_NAMES = [
  '一の位', '十の位', '百の位', '千の位',
  '一万の位', '十万の位', '百万の位', '千万の位',
  '一億の位', '十億の位', '百億の位', '千億の位',
  '一兆の位', '十兆の位', '百兆の位', '千兆の位',
];

/** 10のp乗 の 呼び方（1万・10万・1000万・1億・1000億・1兆 …） */
export function unitName(p: number): string {
  const g = Math.floor(p / 4);
  const r = p % 4;
  const head = String(10 ** r);
  return g === 0 ? head : `${head}${SUFFIX[g]}`;
}

/** 4けた（1〜9999）を 漢字で。千・百・十の 前の「一」は つけない（千万・百億）。 */
function kanji4(g: number): string {
  const t = Math.floor(g / 1000);
  const h = Math.floor(g / 100) % 10;
  const te = Math.floor(g / 10) % 10;
  const o = g % 10;
  const part = (d: number, u: string) => (d === 0 ? '' : d === 1 ? u : K[d] + u);
  return part(t, '千') + part(h, '百') + part(te, '十') + (o === 0 ? '' : K[o]);
}

/** 数の 漢字の 読み方（30520000 → 三千五十二万） */
export function toKanjiReading(n: number): string {
  if (n === 0) return '〇';
  let out = '';
  for (let gi = 3; gi >= 0; gi--) {
    const g = Math.floor(n / 10 ** (4 * gi)) % 10000;
    if (g === 0) continue;
    out += kanji4(g) + SUFFIX[gi];
  }
  return out;
}

/** 数字と 単位の まじった 書き方（350000000 → 3億5000万、2000000000000 → 2兆） */
export function fmtJP(n: number): string {
  if (n === 0) return '0';
  let out = '';
  for (let gi = 3; gi >= 0; gi--) {
    const g = Math.floor(n / 10 ** (4 * gi)) % 10000;
    if (g === 0) continue;
    out += String(g) + SUFFIX[gi];
  }
  return out;
}

/** 4けたごとに すきまを あけた 数字（答えの 入力の 表示に つかう）。入力の途中（文字列）も 受ける。 */
export function groupDigits(s: string | number): string {
  const str = String(s);
  const out: string[] = [];
  for (let i = str.length; i > 0; i -= 4) out.unshift(str.slice(Math.max(0, i - 4), i));
  return out.join(' ');
}

/** 位の数（けた数） */
export const digitCount = (n: number): number => String(n).length;

/** 数字の 並びから 数に（先頭の 0 も ゆるす）。 */
export const fromDigits = (ds: readonly number[]): number => Number(ds.join(''));

/** n の p番目の 位（0=一の位）の 数字 */
export const digitAt = (n: number, p: number): number => Math.floor(n / 10 ** p) % 10;
