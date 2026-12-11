// このファイルは単元アプリ syo4-kakunoookisa の src/components/figs/ProtractorSvg.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 分度器の 絵（SVG の <g>）。半円の 外がわ（黒）と 内がわ（青）に 目もりと 数字。
 * ローカルの 向き: 右はし＝0°（外がわの 目もりの 0）、左はし＝内がわの 0。
 * theta（見た目の 反時計まわり）だけ 回して 置く。目もりの 数字は 10°ごと（位置と 向きは lib/protractorLayout.ts）、線は 1°ごと。
 */
import React, { useMemo } from 'react';
import { PROTR, type Scale } from '../../lib/angleGeom';
import { PROTR_FONT, numberBoxes, numWidth, tickLen } from '../../lib/protractorLayout';

const R = PROTR.R;
const pol = (r: number, deg: number) => ({ x: r * Math.cos((deg * Math.PI) / 180), y: -r * Math.sin((deg * Math.PI) / 180) });
const f = (n: number) => Math.round(n * 100) / 100;
const INNER_INK = 'var(--c-brand)';
const OUTER_INK = 'var(--c-content)';

interface Props {
  cx: number;
  cy: number;
  theta: number;
  /** 光らせる 目もり */
  highlight?: Scale | null;
  opacity?: number;
  testId?: string;
}

const Ticks: React.FC = () => {
  const d = useMemo(() => {
    let outer = '';
    let inner = '';
    for (let v = 0; v <= 180; v++) {
      const a = pol(R, v);
      const b = pol(R - tickLen(v, false), v);
      outer += `M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}`;
      // 内がわ: 内がわの 数 n は 見た目の 向き 180−n の ところ
      const ia = pol(PROTR.innerTick, 180 - v);
      const ib = pol(PROTR.innerTick + tickLen(v, true), 180 - v);
      inner += `M${f(ia.x)} ${f(ia.y)}L${f(ib.x)} ${f(ib.y)}`;
    }
    return { outer, inner };
  }, []);
  return (
    <>
      <path d={d.outer} stroke={OUTER_INK} strokeWidth={0.9} fill="none" />
      <path d={d.inner} stroke={INNER_INK} strokeWidth={0.9} fill="none" />
    </>
  );
};

const Numerals: React.FC = () => (
  <>
    {numberBoxes().map((b) => (
      <text
        key={`${b.scale}${b.v}`}
        transform={`translate(${f(b.x)} ${f(b.y)}) rotate(${b.rot})`}
        textAnchor="middle" dominantBaseline="central" fontSize={PROTR_FONT} fontWeight={800}
        textLength={numWidth(b.v)} lengthAdjust="spacingAndGlyphs"
        fill={b.scale === 'outer' ? OUTER_INK : INNER_INK}
      >{b.v}</text>
    ))}
  </>
);

export const ProtractorSvg: React.FC<Props> = ({ cx, cy, theta, highlight = null, opacity = 0.7, testId }) => {
  const ringO = R - 28;
  const ringI = PROTR.innerNum + 4;
  return (
    <g transform={`translate(${f(cx)} ${f(cy)}) rotate(${f(-theta)})`} data-testid={testId} data-theta={theta}>
      <path d={`M${-R} 0A${R} ${R} 0 0 1 ${R} 0L${R} 20L${-R} 20Z`} fill="var(--c-surface)" fillOpacity={opacity} stroke="var(--c-muted)" strokeWidth={1.4} />
      {/* 内がわの 帯（青）と 外がわの 帯（黒）を 色で わける */}
      <path d={`M${-116} 0A${116} ${116} 0 0 1 ${116} 0`} fill="none" stroke={INNER_INK} strokeOpacity={0.1} strokeWidth={34} />
      {highlight === 'outer' && <path d={`M${-ringO} 0A${ringO} ${ringO} 0 0 1 ${ringO} 0`} fill="none" stroke={OUTER_INK} strokeOpacity={0.14} strokeWidth={30} />}
      {highlight === 'inner' && <path d={`M${-ringI} 0A${ringI} ${ringI} 0 0 1 ${ringI} 0`} fill="none" stroke={INNER_INK} strokeOpacity={0.22} strokeWidth={30} />}
      <Ticks />
      <Numerals />
      {/* 0°の 線（底の 線）と 中心 */}
      <line x1={-R} y1={0} x2={R} y2={0} stroke="var(--c-muted)" strokeWidth={1.2} />
      <text x={R - 40} y={11} textAnchor="middle" dominantBaseline="central" fontSize={PROTR_FONT} fontWeight={800} fill={OUTER_INK}>外がわ</text>
      <text x={-(R - 40)} y={11} textAnchor="middle" dominantBaseline="central" fontSize={PROTR_FONT} fontWeight={800} fill={INNER_INK}>内がわ</text>
      <circle cx={0} cy={0} r={4} fill="none" stroke="var(--c-content)" strokeWidth={1.4} />
      <line x1={0} y1={-9} x2={0} y2={9} stroke="var(--c-content)" strokeWidth={1} />
    </g>
  );
};
