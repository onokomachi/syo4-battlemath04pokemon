// このファイルは単元アプリ syo4-kakunoookisa の src/lib/figs.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 図の 仕様（Fig）と、その 座標の 計算（layout）。
 *
 * 画面（components/figs/FigView.tsx）は layout が 返した 座標を そのまま 描く。
 * scripts/verify-problems.ts も 同じ layout の 座標から 角度を 計算しなおして、
 * 「図に かいた 角度」と「正答」が ずれていないかを 1万回 確かめる。
 * 答えの 角度は 図の ラベルに 出さない（unknown の ラベルは「あ」などの 記号だけ）。
 */
import { Pt, at, dirOf, ccw, dist } from './angleGeom';

export interface RaySpec { dir: number; len: number; dashed?: boolean }
/** from の 半直線から 反時計まわりに to の 半直線までの 角（from === to は 1回転） */
export interface Sector {
  from: number;
  to: number;
  /** 図に 出す ことば（「130°」「あ」） */
  text: string;
  /** その 角の ほんとうの 大きさ（図には 出さない。検査用） */
  value: number;
  unknown?: boolean;
  /** 直角の 四角い しるし */
  right?: boolean;
  /** 弧の 半径（ふつうは 自動） */
  r?: number;
  /** 弧だけ かいて ことばを 出さない */
  silent?: boolean;
}
/** 三角じょうぎ（A＝30°・60°・90°／B＝45°・45°・90°）の 三角形。O を 頂点に、向き a・b の 2辺 */
export interface TriSpec { a: number; la: number; b: number; lb: number; corner: number; kind: 'A' | 'B'; tone?: 0 | 1 }

export interface AngleSpec { from: number; open: number; l1: number; l2: number; name: string }

export interface TriItem {
  kind: 'A' | 'B';
  rot: number;
  mirror: boolean;
  u: number;
  /** 3つの かどの ことば（右・P・Q の じゅん）。null は 出さない */
  labels: (string | null)[];
  /** 直角の しるしを 出さない（直角の かどが 「あ」の とき） */
  noMark?: boolean;
}

export type Fig =
  | { t: 'rays'; rays: RaySpec[]; sectors: Sector[]; tris?: TriSpec[] }
  | { t: 'two'; a: AngleSpec; b: AngleSpec }
  | { t: 'protr'; rays: RaySpec[]; theta: number; sectors?: Sector[] }
  | { t: 'tri'; items: TriItem[] }
  | { t: 'poly'; pts: Pt[]; names: string[]; angText: (string | null)[]; sideText?: { a: number; b: number; text: string }[] }
  | { t: 'clock'; hAngle?: number; mAngle: number; ghost?: number; wedge?: { from: number; to: number; text: string; value: number } };

export const VB_RAYS = { w: 300, h: 220 };
export const VB_TWO = { w: 400, h: 190 };
export const VB_PROTR = { w: 360, h: 360 };
export const VB_CLOCK = { w: 240, h: 240 };

/** 点の まとまりを、箱の まんなかに よせる ための ずらし量 */
function centerShift(pts: Pt[], vw: number, vh: number): Pt {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return { x: vw / 2 - cx, y: vh / 2 - cy };
}
const sh = (p: Pt, d: Pt): Pt => ({ x: p.x + d.x, y: p.y + d.y });

/* ============================ rays ============================ */
export interface RaysGeom {
  vb: { w: number; h: number };
  o: Pt;
  ends: Pt[];
  tris: { pts: [Pt, Pt, Pt]; spec: TriSpec }[];
}

export function layoutRays(f: Extract<Fig, { t: 'rays' }>): RaysGeom {
  const O: Pt = { x: 0, y: 0 };
  const ends = f.rays.map((r) => at(O, r.dir, r.len));
  const tris = (f.tris ?? []).map((s) => ({ pts: [O, at(O, s.a, s.la), at(O, s.b, s.lb)] as [Pt, Pt, Pt], spec: s }));
  const all: Pt[] = [O, ...ends, ...tris.flatMap((t) => t.pts)];
  // ことばと 弧の ぶんの よゆう
  const pad = f.sectors.length > 0 ? 34 : 0;
  const bb = [...all, { x: -pad, y: -pad }, { x: pad, y: pad }];
  const d = centerShift(bb, VB_RAYS.w, VB_RAYS.h);
  return { vb: VB_RAYS, o: sh(O, d), ends: ends.map((p) => sh(p, d)), tris: tris.map((t) => ({ pts: t.pts.map((p) => sh(p, d)) as [Pt, Pt, Pt], spec: t.spec })) };
}

/** 図の 座標から、この 角（from → to）の 大きさを 計算する（検査用） */
export function sectorFromGeom(g: { o: Pt; ends: Pt[] }, s: Sector): number {
  if (s.from === s.to) return 360;
  return ccw(dirOf(g.o, g.ends[s.from]!), dirOf(g.o, g.ends[s.to]!));
}

/* ============================ two ============================ */
export interface TwoGeom {
  vb: { w: number; h: number };
  panels: { o: Pt; p1: Pt; p2: Pt; spec: AngleSpec }[];
}
export function layoutTwo(f: Extract<Fig, { t: 'two' }>): TwoGeom {
  const panels = [f.a, f.b].map((spec, i) => {
    const O: Pt = { x: 0, y: 0 };
    const p1 = at(O, spec.from, spec.l1);
    const p2 = at(O, spec.from + spec.open, spec.l2);
    const d = centerShift([O, p1, p2, { x: -22, y: -22 }, { x: 22, y: 22 }], VB_TWO.w / 2, VB_TWO.h - 20);
    const dx = i * (VB_TWO.w / 2);
    const mv = (p: Pt): Pt => ({ x: p.x + d.x + dx, y: p.y + d.y + 20 });
    return { o: mv(O), p1: mv(p1), p2: mv(p2), spec };
  });
  return { vb: VB_TWO, panels };
}
export const openFromPanel = (p: { o: Pt; p1: Pt; p2: Pt }): number => ccw(dirOf(p.o, p.p1), dirOf(p.o, p.p2));

/* ============================ protr ============================ */
export interface ProtrGeom {
  vb: { w: number; h: number };
  o: Pt;
  ends: Pt[];
}
export function layoutProtr(f: Extract<Fig, { t: 'protr' }>): ProtrGeom {
  const O: Pt = { x: VB_PROTR.w / 2, y: VB_PROTR.h / 2 };
  return { vb: VB_PROTR, o: O, ends: f.rays.map((r) => at(O, r.dir, r.len)) };
}

/* ============================ tri（三角じょうぎ 1まい） ============================ */
/**
 * かどの じゅん: [0]＝直角の かど R、[1]＝P、[2]＝Q。
 * A: R-P が みじかい 辺（1）、R-Q が ながい 辺（√3）、P-Q が 斜辺（2）→ P は 60°、Q は 30°
 * B: R-P・R-Q が 同じ 長さ（1）→ P・Q は 45°
 */
export function triShape(kind: 'A' | 'B'): { pts: Pt[]; values: number[] } {
  if (kind === 'A') return { pts: [{ x: 0, y: 0 }, { x: 0, y: -1 }, { x: Math.sqrt(3), y: 0 }], values: [90, 60, 30] };
  return { pts: [{ x: 0, y: 0 }, { x: 0, y: -1 }, { x: 1, y: 0 }], values: [90, 45, 45] };
}
export interface TriGeom {
  vb: { w: number; h: number };
  items: { pts: [Pt, Pt, Pt]; item: TriItem }[];
}
export function layoutTri(f: Extract<Fig, { t: 'tri' }>): TriGeom {
  const n = f.items.length;
  const cw = VB_RAYS.w / n;
  const items = f.items.map((item, i) => {
    const base = triShape(item.kind).pts.map((p) => {
      const x = (item.mirror ? -p.x : p.x) * item.u;
      const y = p.y * item.u;
      // 回す（見た目の 反時計まわり rot 度。y は 下むき）
      const c = Math.cos((item.rot * Math.PI) / 180);
      const s = Math.sin((item.rot * Math.PI) / 180);
      return { x: x * c + y * s, y: -x * s + y * c };
    });
    const d = centerShift(base, cw, VB_RAYS.h);
    return { pts: base.map((p) => ({ x: p.x + d.x + i * cw, y: p.y + d.y })) as [Pt, Pt, Pt], item };
  });
  return { vb: VB_RAYS, items };
}
export function interiorAngles(pts: [Pt, Pt, Pt]): number[] {
  return [0, 1, 2].map((i) => {
    const o = pts[i]!;
    const p = pts[(i + 1) % 3]!;
    const q = pts[(i + 2) % 3]!;
    const d = ccw(dirOf(o, p), dirOf(o, q));
    return d > 180 ? 360 - d : d;
  });
}

/* ============================ poly（三角形 ABC） ============================ */
export interface PolyGeom { vb: { w: number; h: number }; pts: Pt[] }
export function layoutPoly(f: Extract<Fig, { t: 'poly' }>): PolyGeom {
  const xs = f.pts.map((p) => p.x);
  const ys = f.pts.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  const k = Math.min(1, 220 / Math.max(w, 1), 130 / Math.max(h, 1));
  const sc = f.pts.map((p) => ({ x: p.x * k, y: p.y * k }));
  const d = centerShift(sc, VB_RAYS.w, VB_RAYS.h);
  return { vb: VB_RAYS, pts: sc.map((p) => sh(p, d)) };
}

/* ============================ clock ============================ */
export interface ClockGeom {
  vb: { w: number; h: number };
  c: Pt;
  hour?: Pt;
  minute: Pt;
  ghost?: Pt;
}
/** 12時から 時計まわりに a 度の ところの 向き（ふつうの 向き 度） */
export const clockDir = (a: number): number => 90 - a;
export function layoutClock(f: Extract<Fig, { t: 'clock' }>): ClockGeom {
  const c: Pt = { x: VB_CLOCK.w / 2, y: VB_CLOCK.h / 2 };
  return {
    vb: VB_CLOCK, c,
    hour: f.hAngle === undefined ? undefined : at(c, clockDir(f.hAngle), 52),
    minute: at(c, clockDir(f.mAngle), 78),
    ghost: f.ghost === undefined ? undefined : at(c, clockDir(f.ghost), 78),
  };
}
/** 針の 先の 座標から、時計まわりの 角（12時が 0°） */
export const clockAngleOf = (c: Pt, p: Pt): number => (90 - dirOf(c, p) + 360) % 360;

/* ============================ ラベルの ことば ============================ */
export const degText = (n: number): string => `${n}°`;
export const distance = dist;
