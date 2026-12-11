// このファイルは単元アプリ syo4-kakunoookisa の src/lib/figBuild.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 図を つくる 道具と、図の 座標から 角度を 読みとる 道具。
 * 問題ジェネレーター（problems.ts）は ここで 図を つくり、problems の fromFig と
 * scripts/verify-problems.ts は ここの 読みとり関数で 座標から 答えを 求めなおす。
 */
import {
  type Fig, type Sector, type RaySpec, type TriSpec, type TriItem,
  layoutRays, layoutProtr, layoutTwo, layoutTri, layoutClock, sectorFromGeom, openFromPanel, interiorAngles, clockAngleOf, degText,
} from './figs';
import { ccw, dirOf, norm360, readOuter, readInner, angleBetween, type Pt } from './angleGeom';

export const sec = (from: number, to: number, value: number, o: { unknown?: boolean; name?: string; right?: boolean; r?: number; silent?: boolean } = {}): Sector => ({
  from, to, value,
  text: o.unknown ? (o.name ?? 'あ') : degText(value),
  unknown: o.unknown, right: o.right, r: o.r, silent: o.silent,
});
const ray = (dir: number, len = 88, dashed = false): RaySpec => ({ dir: norm360(dir), len, dashed });

/** ふつうの 角（from から 反時計まわりに open）。given なら ことばは 数、そうでなければ「あ」 */
export function figAngle(from: number, open: number, o: { unknown?: boolean; l1?: number; l2?: number; name?: string; r?: number } = {}): Fig {
  return {
    t: 'rays',
    rays: [ray(from, o.l1 ?? 88), ray(from + open, o.l2 ?? 88)],
    sectors: [sec(0, 1, open, { unknown: o.unknown, name: o.name, r: o.r ?? 34 })],
  };
}

/** 180°＋x：のばした 線（点線）から x。あ ＝ 180°＋x */
export function figPlus(x: number, s: number, mirror: boolean): Fig {
  if (!mirror) {
    return {
      t: 'rays',
      rays: [ray(s), ray(s + 180, 88, true), ray(s + 180 + x)],
      sectors: [sec(1, 2, x, { r: 24 }), sec(0, 2, 180 + x, { unknown: true, r: 46 })],
    };
  }
  return {
    t: 'rays',
    rays: [ray(s), ray(s + 180, 88, true), ray(s + 180 - x)],
    sectors: [sec(2, 1, x, { r: 24 }), sec(2, 0, 180 + x, { unknown: true, r: 46 })],
  };
}

/** 360°−y：小さい 角 y が 見えて、あ ＝ 大きい ほうの 角 */
export function figMinus(y: number, s: number, mirror: boolean): Fig {
  if (!mirror) {
    return {
      t: 'rays',
      rays: [ray(s), ray(s + y)],
      sectors: [sec(0, 1, y, { r: 26 }), sec(1, 0, 360 - y, { unknown: true, r: 46 })],
    };
  }
  return {
    t: 'rays',
    rays: [ray(s), ray(s - y)],
    sectors: [sec(1, 0, y, { r: 26 }), sec(0, 1, 360 - y, { unknown: true, r: 46 })],
  };
}

/** 一直線（s と s+180）に、内がわの 半直線。angs は 内がわの 半直線までの かくど（s から）。ラベルは unknownIdx のところだけ「あ」 */
export function figStraight(s: number, cuts: number[], unknownIdx: number): Fig {
  const dirs = [s, ...cuts.map((c) => s + c), s + 180];
  const rays = dirs.map((d, i) => ray(d, 90, false));
  const sectors: Sector[] = [];
  for (let i = 0; i < dirs.length - 1; i++) {
    const v = norm360(dirs[i + 1]! - dirs[i]!) || 180;
    sectors.push(sec(i, i + 1, v, { unknown: i === unknownIdx, r: 26 + (i % 2) * 8 }));
  }
  return { t: 'rays', rays, sectors };
}

/** 交わる 2本の 直線。a は s と s+a の あいだの 角。labels は 4つの 角 ごとの 'given' | 'unknown' | null */
export function figCross(s: number, a: number, labels: ('given' | 'unknown' | null)[]): Fig {
  const dirs = [s, s + a, s + 180, s + 180 + a];
  const rays = dirs.map((d) => ray(d, 90));
  const vals = [a, 180 - a, a, 180 - a];
  const sectors: Sector[] = [];
  for (let i = 0; i < 4; i++) {
    const l = labels[i];
    if (!l) continue;
    sectors.push(sec(i, (i + 1) % 4, vals[i]!, { unknown: l === 'unknown', r: 26 }));
  }
  return { t: 'rays', rays, sectors };
}

/** 1点の まわり。vals は 反時計まわりに ならぶ 角（合計 360）。unknownIdx だけ「あ」 */
export function figAround(s: number, vals: number[], unknownIdx: number): Fig {
  const dirs: number[] = [];
  let acc = s;
  for (const v of vals) { dirs.push(acc); acc += v; }
  const sectors = vals.map((v, i) => sec(i, (i + 1) % vals.length, v, { unknown: i === unknownIdx, r: 26 + (i % 2) * 8 }));
  return { t: 'rays', rays: dirs.map((d) => ray(d, 88)), sectors };
}

/** 分度器を 置いた 角。base 'A' なら 辺A の ところが 0（外がわ）、'B' なら 辺B の ところが 0（内がわ） */
export function figProtr(from: number, open: number, base: 'A' | 'B', sectors?: Sector[]): Fig {
  const theta = base === 'A' ? from : from + open - 180;
  return { t: 'protr', rays: [ray(from, 172), ray(from + open, 172)], theta: norm360(theta), sectors };
}

/* ============================ 三角じょうぎ ============================ */
/** 三角じょうぎの 角 O（corner）の 2辺の 長さ。flip で 2辺の どちらが みじかい ほうか 入れかえる */
export function triLens(kind: 'A' | 'B', corner: number, u: number, flip: boolean): [number, number] {
  const r3 = Math.sqrt(3);
  let a: number;
  let b: number;
  if (kind === 'A') {
    if (corner === 30) [a, b] = [r3, 2];       // 長い 辺 と 斜辺
    else if (corner === 60) [a, b] = [1, 2];   // みじかい 辺 と 斜辺
    else [a, b] = [1, r3];                      // 直角の かど：2つの 辺
  } else {
    if (corner === 45) [a, b] = [1, Math.SQRT2];
    else [a, b] = [1, 1];
  }
  return flip ? [b * u, a * u] : [a * u, b * u];
}
export const triSpec = (kind: 'A' | 'B', corner: number, a: number, b: number, u: number, flip: boolean, tone?: 0 | 1): TriSpec => {
  const [la, lb] = triLens(kind, corner, u, flip);
  return { a: norm360(a), la, b: norm360(b), lb, corner, kind, tone };
};

/* ============================ 読みとり（検査用） ============================ */
export function unknownSector(fig: Fig): Sector | undefined {
  if (fig.t === 'rays') return fig.sectors.find((s) => s.unknown);
  if (fig.t === 'protr') return fig.sectors?.find((s) => s.unknown);
  return undefined;
}
/** 図の 座標だけから、「あ」の 角の 大きさを 求める */
export function unknownValueFromGeom(fig: Fig): number {
  const s = unknownSector(fig);
  if (!s) throw new Error('unknown sector なし');
  if (fig.t === 'rays') return sectorFromGeom(layoutRays(fig), s);
  if (fig.t === 'protr') return sectorFromGeom(layoutProtr(fig as Extract<Fig, { t: 'protr' }>), s);
  throw new Error('rays/protr 以外');
}
/** 図の 座標から、与えられている（unknown でない）角の ならび */
export function givenValuesFromGeom(fig: Fig): number[] {
  if (fig.t !== 'rays') return [];
  const g = layoutRays(fig);
  return fig.sectors.filter((s) => !s.unknown).map((s) => sectorFromGeom(g, s));
}
/** 分度器の 図で、「0°の 線が のっている 辺」と その ときの 目もり、もう 1つの 辺の 読み */
export function protrReading(fig: Extract<Fig, { t: 'protr' }>): { base: 'A' | 'B'; scale: 'outer' | 'inner'; reading: number; other: number } | null {
  const g = layoutProtr(fig);
  const dA = dirOf(g.o, g.ends[0]!);
  const dB = dirOf(g.o, g.ends[1]!);
  const eq = (x: number, y: number) => Math.abs(ccw(x, y)) < 0.01 || Math.abs(ccw(x, y) - 360) < 0.01;
  if (eq(fig.theta, dA)) return { base: 'A', scale: 'outer', reading: readOuter(fig.theta, dB), other: readInner(fig.theta, dB) };
  if (eq(fig.theta + 180, dB)) return { base: 'B', scale: 'inner', reading: readInner(fig.theta, dA), other: readOuter(fig.theta, dA) };
  return null;
}
export function twoOpens(fig: Extract<Fig, { t: 'two' }>): [number, number] {
  const g = layoutTwo(fig);
  return [openFromPanel(g.panels[0]!), openFromPanel(g.panels[1]!)];
}
export function triInteriors(fig: Extract<Fig, { t: 'tri' }>): number[][] {
  return layoutTri(fig).items.map((it) => interiorAngles(it.pts));
}
export function clockSmallAngle(fig: Extract<Fig, { t: 'clock' }>): number {
  const g = layoutClock(fig);
  const a = clockAngleOf(g.c, g.hour!);
  const b = clockAngleOf(g.c, g.minute);
  const d = Math.abs(a - b);
  return d > 180 ? 360 - d : d;
}
export { angleBetween };
export type { Pt, TriItem };
