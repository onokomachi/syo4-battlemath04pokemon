// このファイルは単元アプリ syo4-kakunoookisa の src/components/figs/FigView.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 問題の 図。座標は lib/figs.ts の layout が 決める（検査も 同じ 座標を つかう）。
 * 答えの 角度は ラベルに 出さない（「あ」などの 記号だけ）。
 */
import React from 'react';
import {
  type Fig, type Sector, layoutRays, layoutTwo, layoutProtr, layoutTri, layoutPoly, layoutClock, clockDir,
} from '../../lib/figs';
import { Pt, at, dirOf, ccw } from '../../lib/angleGeom';
import { ProtractorSvg } from './ProtractorSvg';

const f = (n: number) => Math.round(n * 100) / 100;
const INK = 'var(--c-content)';
const SOFT = 'var(--c-muted)';
const BRAND = 'var(--c-brand)';

/** 弧（反時計まわりに fromDir から size 度） */
export function arcPath(o: Pt, r: number, fromDir: number, size: number): string {
  const a = at(o, fromDir, r);
  const b = at(o, fromDir + size, r);
  return `M${f(a.x)} ${f(a.y)}A${r} ${r} 0 ${size > 180 ? 1 : 0} 0 ${f(b.x)} ${f(b.y)}`;
}

const Label: React.FC<{ x: number; y: number; text: string; unknown?: boolean }> = ({ x, y, text, unknown }) => (
  <text
    x={f(x)} y={f(y)} textAnchor="middle" dominantBaseline="central" fontSize={unknown ? 17 : 14} fontWeight={800}
    fill={unknown ? BRAND : INK} stroke="var(--c-surface)" strokeWidth={4} paintOrder="stroke"
  >{text}</text>
);

const SectorMarks: React.FC<{ o: Pt; ends: Pt[]; sectors: Sector[] }> = ({ o, ends, sectors }) => (
  <>
    {sectors.map((s, i) => {
      const fromDir = dirOf(o, ends[s.from]!);
      const size = s.from === s.to ? 360 : ccw(fromDir, dirOf(o, ends[s.to]!));
      const r = s.r ?? 28;
      const mid = fromDir + size / 2;
      const lr = s.silent ? 0 : r + (size < 45 ? 22 : size > 300 ? 14 : 16);
      const lp = s.from === s.to ? at(o, 135, r + 16) : at(o, mid, lr);
      return (
        <g key={i} data-testid={`sector-${i}`}>
          {s.right ? (
            (() => {
              const p1 = at(o, fromDir, 15);
              const p3 = at(o, fromDir + size, 15);
              const p2 = { x: p1.x + p3.x - o.x, y: p1.y + p3.y - o.y };
              return <path d={`M${f(p1.x)} ${f(p1.y)}L${f(p2.x)} ${f(p2.y)}L${f(p3.x)} ${f(p3.y)}`} fill="none" stroke={INK} strokeWidth={1.6} />;
            })()
          ) : s.from === s.to ? (
            <circle cx={o.x} cy={o.y} r={r} fill="none" stroke={s.unknown ? BRAND : INK} strokeWidth={s.unknown ? 2.4 : 1.6} />
          ) : (
            <path d={arcPath(o, r, fromDir, size)} fill="none" stroke={s.unknown ? BRAND : INK} strokeWidth={s.unknown ? 2.4 : 1.6} />
          )}
          {!s.silent && s.text && <Label x={lp.x} y={lp.y} text={s.text} unknown={s.unknown} />}
        </g>
      );
    })}
  </>
);

const TONES = ['rgba(37,99,235,0.14)', 'rgba(245,158,11,0.20)'];

export const FigView: React.FC<{ fig: Fig }> = ({ fig }) => {
  if (fig.t === 'rays') {
    const g = layoutRays(fig);
    return (
      <svg viewBox={`0 0 ${g.vb.w} ${g.vb.h}`} className="w-full max-w-[420px] mx-auto" role="img" aria-label="角の ず" data-testid="fig-rays">
        {g.tris.map((t, i) => (
          <polygon key={`t${i}`} points={t.pts.map((p) => `${f(p.x)},${f(p.y)}`).join(' ')} fill={TONES[t.spec.tone ?? i % 2]} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
        ))}
        {g.ends.map((e, i) => (
          <line key={i} x1={g.o.x} y1={g.o.y} x2={f(e.x)} y2={f(e.y)} stroke={fig.rays[i]!.dashed ? SOFT : INK} strokeWidth={fig.rays[i]!.dashed ? 1.6 : 2.6} strokeDasharray={fig.rays[i]!.dashed ? '5 4' : undefined} strokeLinecap="round" />
        ))}
        <SectorMarks o={g.o} ends={g.ends} sectors={fig.sectors} />
        <circle cx={g.o.x} cy={g.o.y} r={3.4} fill={INK} />
      </svg>
    );
  }

  if (fig.t === 'two') {
    const g = layoutTwo(fig);
    return (
      <svg viewBox={`0 0 ${g.vb.w} ${g.vb.h}`} className="w-full max-w-[480px] mx-auto" role="img" aria-label="2つの 角" data-testid="fig-two">
        {g.panels.map((p, i) => {
          const from = dirOf(p.o, p.p1);
          const size = ccw(from, dirOf(p.o, p.p2));
          return (
            <g key={i}>
              <rect x={i * (g.vb.w / 2) + 6} y={4} width={g.vb.w / 2 - 12} height={g.vb.h - 8} rx={14} fill="none" stroke="var(--c-line)" strokeWidth={1.5} />
              <text x={i * (g.vb.w / 2) + 20} y={26} fontSize={18} fontWeight={800} fill={BRAND}>{p.spec.name}</text>
              <line x1={p.o.x} y1={p.o.y} x2={f(p.p1.x)} y2={f(p.p1.y)} stroke={INK} strokeWidth={2.8} strokeLinecap="round" />
              <line x1={p.o.x} y1={p.o.y} x2={f(p.p2.x)} y2={f(p.p2.y)} stroke={INK} strokeWidth={2.8} strokeLinecap="round" />
              <path d={arcPath(p.o, 22, from, size)} fill="none" stroke={BRAND} strokeWidth={2.2} />
              <circle cx={p.o.x} cy={p.o.y} r={3.4} fill={INK} />
            </g>
          );
        })}
      </svg>
    );
  }

  if (fig.t === 'protr') {
    const g = layoutProtr(fig);
    return (
      <svg viewBox={`0 0 ${g.vb.w} ${g.vb.h}`} className="w-full max-w-[520px] mx-auto" role="img" aria-label="分度器と 角" data-testid="fig-protr" data-theta={fig.theta}>
        <ProtractorSvg cx={g.o.x} cy={g.o.y} theta={fig.theta} />
        {g.ends.map((e, i) => (
          <line key={i} x1={g.o.x} y1={g.o.y} x2={f(e.x)} y2={f(e.y)} stroke={BRAND} strokeWidth={2.6} strokeLinecap="round" />
        ))}
        {fig.sectors && <SectorMarks o={g.o} ends={g.ends} sectors={fig.sectors} />}
        <circle cx={g.o.x} cy={g.o.y} r={3.4} fill={BRAND} />
      </svg>
    );
  }

  if (fig.t === 'tri') {
    const g = layoutTri(fig);
    return (
      <svg viewBox={`0 0 ${g.vb.w} ${g.vb.h}`} className="w-full max-w-[420px] mx-auto" role="img" aria-label="三角じょうぎ" data-testid="fig-tri">
        {g.items.map(({ pts, item }, k) => {
          const cen = { x: (pts[0].x + pts[1].x + pts[2].x) / 3, y: (pts[0].y + pts[1].y + pts[2].y) / 3 };
          return (
            <g key={k}>
              <polygon points={pts.map((p) => `${f(p.x)},${f(p.y)}`).join(' ')} fill={TONES[item.kind === 'A' ? 0 : 1]} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
              {!item.noMark && (() => {
                const R = pts[0];
                const toP = Math.hypot(pts[1].x - R.x, pts[1].y - R.y);
                const toQ = Math.hypot(pts[2].x - R.x, pts[2].y - R.y);
                const a = { x: R.x + ((pts[1].x - R.x) / toP) * 13, y: R.y + ((pts[1].y - R.y) / toP) * 13 };
                const b = { x: R.x + ((pts[2].x - R.x) / toQ) * 13, y: R.y + ((pts[2].y - R.y) / toQ) * 13 };
                return <path d={`M${f(a.x)} ${f(a.y)}L${f(a.x + b.x - R.x)} ${f(a.y + b.y - R.y)}L${f(b.x)} ${f(b.y)}`} fill="none" stroke={INK} strokeWidth={1.6} />;
              })()}
              {item.labels.map((t, i) => {
                if (!t) return null;
                const v = pts[i]!;
                const dx = v.x - cen.x;
                const dy = v.y - cen.y;
                const l = Math.hypot(dx, dy) || 1;
                return <Label key={i} x={v.x + (dx / l) * 22} y={v.y + (dy / l) * 22} text={t} unknown={t === 'あ' || t === 'い'} />;
              })}
            </g>
          );
        })}
      </svg>
    );
  }

  if (fig.t === 'poly') {
    const g = layoutPoly(fig);
    const cen = { x: g.pts.reduce((a, p) => a + p.x, 0) / g.pts.length, y: g.pts.reduce((a, p) => a + p.y, 0) / g.pts.length };
    return (
      <svg viewBox={`0 0 ${g.vb.w} ${g.vb.h}`} className="w-full max-w-[420px] mx-auto" role="img" aria-label="三角形" data-testid="fig-poly">
        <polygon points={g.pts.map((p) => `${f(p.x)},${f(p.y)}`).join(' ')} fill="rgba(37,99,235,0.10)" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
        {g.pts.map((p, i) => {
          const dx = p.x - cen.x;
          const dy = p.y - cen.y;
          const l = Math.hypot(dx, dy) || 1;
          const t = fig.angText[i];
          return (
            <g key={i}>
              <text x={f(p.x + (dx / l) * 16)} y={f(p.y + (dy / l) * 16)} textAnchor="middle" dominantBaseline="central" fontSize={17} fontWeight={800} fill={INK}>{fig.names[i]}</text>
              {t && <Label x={p.x - (dx / l) * 30} y={p.y - (dy / l) * 30} text={t} />}
            </g>
          );
        })}
        {fig.sideText?.map((s, i) => {
          const a = g.pts[s.a]!;
          const b = g.pts[s.b]!;
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          const dx = mx - cen.x;
          const dy = my - cen.y;
          const l = Math.hypot(dx, dy) || 1;
          return <Label key={i} x={mx + (dx / l) * 16} y={my + (dy / l) * 16} text={s.text} />;
        })}
      </svg>
    );
  }

  // clock
  const g = layoutClock(fig);
  const c = g.c;
  const nums = Array.from({ length: 12 }, (_, i) => i + 1);
  return (
    <svg viewBox={`0 0 ${g.vb.w} ${g.vb.h}`} className="w-full max-w-[300px] mx-auto" role="img" aria-label="時計" data-testid="fig-clock">
      <circle cx={c.x} cy={c.y} r={104} fill="var(--c-surface)" stroke={INK} strokeWidth={3} />
      {Array.from({ length: 60 }, (_, i) => {
        const a = at(c, clockDir(i * 6), 104);
        const b = at(c, clockDir(i * 6), i % 5 === 0 ? 94 : 99);
        return <line key={i} x1={f(a.x)} y1={f(a.y)} x2={f(b.x)} y2={f(b.y)} stroke={SOFT} strokeWidth={i % 5 === 0 ? 2 : 1} />;
      })}
      {nums.map((n) => {
        const p = at(c, clockDir(n * 30), 82);
        return <text key={n} x={f(p.x)} y={f(p.y)} textAnchor="middle" dominantBaseline="central" fontSize={15} fontWeight={800} fill={INK}>{n}</text>;
      })}
      {fig.wedge && (() => {
        const { from, to } = fig.wedge;
        const a = at(c, clockDir(from), 40);
        const b = at(c, clockDir(to), 40);
        const size = ((to - from) % 360 + 360) % 360;
        const mid = at(c, clockDir(from + size / 2), 56);
        return (
          <g>
            <path d={`M${f(a.x)} ${f(a.y)}A40 40 0 ${size > 180 ? 1 : 0} 1 ${f(b.x)} ${f(b.y)}`} fill="none" stroke={BRAND} strokeWidth={2.4} />
            <Label x={mid.x} y={mid.y} text={fig.wedge.text} unknown />
          </g>
        );
      })()}
      {g.ghost && <line x1={c.x} y1={c.y} x2={f(g.ghost.x)} y2={f(g.ghost.y)} stroke={SOFT} strokeWidth={3} strokeDasharray="5 4" strokeLinecap="round" />}
      {g.hour && <line x1={c.x} y1={c.y} x2={f(g.hour.x)} y2={f(g.hour.y)} stroke={INK} strokeWidth={6} strokeLinecap="round" />}
      <line x1={c.x} y1={c.y} x2={f(g.minute.x)} y2={f(g.minute.y)} stroke={BRAND} strokeWidth={3.6} strokeLinecap="round" />
      <circle cx={c.x} cy={c.y} r={5} fill={INK} />
    </svg>
  );
};
