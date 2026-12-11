// このファイルは単元アプリ syo4-kakunoookisa の src/lib/protractorLayout.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 分度器の 数字の 置き場（画面と 検査が 同じ 表を 使う）。
 *
 * ローカル座標（右はし＝0°、y は 下向き）。数字は 10°ごとに ならべ、文字の 上が 外がわを 向くように 回す
 * （本物の 分度器と 同じ 向き）。外がわの 目もりは 黒、内がわの 目もりは 青、位置も 外／内で はなれている。
 * 文字の 幅は 3けたで 詰めて（textLength）、となりの 数字と かさならない ように している。
 *
 * 画面での 大きさ: 分度器の 図は 幅 PROTR_VB_W の 窓で 出す。スマホ（390px）では 図が 幅 350px ぐらいに なるので、
 * 数字は 13 × 350 / 360 ＝ 約 12.6px。12px 以上を 保つ（scripts/verify-problems.ts が 確かめる）。
 */
import { PROTR } from './angleGeom';

export const PROTR_FONT = 13;
/** 分度器を 出す 図の 窓の 幅（図の 座標） */
export const PROTR_VB_W = 360;
/** 数字 1けたの 幅（図の 座標）。textLength で この 幅に そろえる */
export const DIGIT_W = PROTR_FONT * 0.43;
export const NUM_H = PROTR_FONT * 0.8;
/** 目もりの 線の 長さ（10°・5°・1°） */
export const tickLen = (v: number, inner: boolean): number => (v % 10 === 0 ? (inner ? 8 : 10) : v % 5 === 0 ? 6 : 4);

export const numWidth = (v: number): number => String(v).length * DIGIT_W;

export interface NumBox {
  scale: 'outer' | 'inner';
  v: number;
  /** 中心 */
  x: number;
  y: number;
  w: number;
  h: number;
  /** SVG の rotate（時計まわり・度） */
  rot: number;
}

const pol = (r: number, deg: number) => ({ x: r * Math.cos((deg * Math.PI) / 180), y: -r * Math.sin((deg * Math.PI) / 180) });

export function numberBoxes(): NumBox[] {
  const out: NumBox[] = [];
  for (let v = 0; v <= 180; v += 10) {
    const w = numWidth(v);
    const o = pol(PROTR.outerNum, v);
    out.push({ scale: 'outer', v, x: o.x, y: o.y, w, h: NUM_H, rot: 90 - v });
    const i = pol(PROTR.innerNum, 180 - v);
    out.push({ scale: 'inner', v, x: i.x, y: i.y, w, h: NUM_H, rot: 90 - (180 - v) });
  }
  return out;
}

/** 回した 長方形の 4つの かど */
export function boxCorners(b: NumBox): { x: number; y: number }[] {
  const t = (b.rot * Math.PI) / 180;
  const ux = { x: Math.cos(t), y: Math.sin(t) };
  const uy = { x: -Math.sin(t), y: Math.cos(t) };
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => ({
    x: b.x + (a! * b.w * ux.x) / 2 + (c! * b.h * uy.x) / 2,
    y: b.y + (a! * b.w * ux.y) / 2 + (c! * b.h * uy.y) / 2,
  }));
}
