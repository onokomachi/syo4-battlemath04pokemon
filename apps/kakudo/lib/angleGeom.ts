// このファイルは単元アプリ syo4-kakunoookisa の src/lib/angleGeom.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 角度の 計算の 土台。図の 座標（SVG）と 角度の 行き来は ぜんぶ ここを 通す。
 *
 * 向きは「見た目の 反時計まわり」を 正とした 度（0° ＝ 右、90° ＝ 上）。SVG は y が 下向きなので
 * dirVec で y を 反転している。scripts/verify-problems.ts は、図の 座標から ここの dirOf で
 * 角度を 計算しなおして 正答と くらべる（図と 答えが ずれていないかの 検査）。
 */
export interface Pt { x: number; y: number }

export const rad = (d: number): number => (d * Math.PI) / 180;
export const norm360 = (d: number): number => ((d % 360) + 360) % 360;

/** 向き d（度）の 単位ベクトル（SVG 座標） */
export const dirVec = (d: number): Pt => ({ x: Math.cos(rad(d)), y: -Math.sin(rad(d)) });
/** 点 o から 向き d に len だけ 進んだ 点 */
export const at = (o: Pt, d: number, len: number): Pt => ({ x: o.x + len * Math.cos(rad(d)), y: o.y - len * Math.sin(rad(d)) });
/** 点 o から 見た 点 p の 向き（度。0〜360） */
export const dirOf = (o: Pt, p: Pt): number => norm360((Math.atan2(-(p.y - o.y), p.x - o.x) * 180) / Math.PI);
/** 向き a から 反時計まわりに b まで 回した 角（0〜360） */
export const ccw = (a: number, b: number): number => norm360(b - a);
/** 点 o で 点 p・q が つくる 角（0〜180） */
export const angleBetween = (o: Pt, p: Pt, q: Pt): number => {
  const d = ccw(dirOf(o, p), dirOf(o, q));
  return d > 180 ? 360 - d : d;
};
export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
export const round1 = (n: number): number => Math.round(n * 10) / 10;
export const f2 = (n: number): string => (Math.round(n * 100) / 100).toString();

/** 2本の 半直線（o から 向き d1・d2）の ちょうど まんなかの 向き（反時計まわりに d1 → d2 の 角の 二等分） */
export const bisect = (from: number, size: number): number => norm360(from + size / 2);

/* ============================ 分度器 ============================ */
/**
 * 分度器の ひな型（画面と 検査で おなじ 決まり）。
 *  theta … 分度器の「右はし」の 向き（度）。半円は theta 〜 theta+180（反時計まわり）の 側。
 *  外がわの 目もり … 右はし が 0°（反時計まわりに ふえる）。内がわの 目もり … 左はし が 0°（時計まわりに ふえる）。
 * 向き phi の 半直線が 分度器の 半円の 中に あるとき、読める 目もりは
 *   外がわ ＝ ccw(theta, phi)　　内がわ ＝ 180 − 外がわ
 */
export const PROTR = { R: 165, outerNum: 141, innerTick: 123, innerNum: 114 } as const;

/** その向きが 分度器の 半円の 中か（はしを ふくむ） */
export const onProtractor = (theta: number, phi: number): boolean => { const c = ccw(theta, phi); return c <= 180 + 1e-6 || c >= 360 - 1e-6; };
export const readOuter = (theta: number, phi: number): number => ccw(theta, phi);
export const readInner = (theta: number, phi: number): number => 180 - ccw(theta, phi);
export type Scale = 'outer' | 'inner';
