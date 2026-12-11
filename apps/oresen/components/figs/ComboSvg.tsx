// このファイルは単元アプリ syo4-oresenngurafutohyou の src/components/figs/ComboSvg.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 組み合わせグラフ（折れ線＋棒）と、棒・折れ線の 見くらべ（choose）。
 * 左右の たてじくは 色わけ（折れ線＝オレンジ・棒＝あお）。かならず 左右の どちらが 何かを じくの 上の ことばと 色で しめす。
 */
import React from 'react';
import type { ComboData, Layer } from '../../lib/graphData';
import { fmt } from '../../lib/rand';

const LINE_COLOR = '#f97316';
const BAR_COLOR = '#3b82f6';
const colorOf = (l: Layer) => (l.kind === 'line' ? LINE_COLOR : BAR_COLOR);

interface Props {
  c: ComboData;
  /** その 横の 位置に 点線の ガイド */
  mark?: number;
  /** 1つの 層だけを この 形で 描く（棒か 折れ線かを 見くらべる とき） */
  asKind?: 'bar' | 'line';
  tag?: string;
  small?: boolean;
}

export const ComboSvg: React.FC<Props> = ({ c, mark, asKind, tag, small }) => {
  const layers = asKind ? [{ ...c.layers[0]!, kind: asKind }] : c.layers;
  const n = c.xs.length;
  const single = layers.length === 1;
  const ML = 62, MR = single ? 24 : 62, MT = 46, MB = 46;
  const colW = small ? 44 : 52;
  const rowH = c.rows <= 10 ? 22 : 17;
  const W = ML + n * colW + MR;
  const H = MT + c.rows * rowH + MB;
  const yBase = MT + c.rows * rowH;
  const yOf = (k: number) => yBase - k * rowH;
  const xOf = (i: number) => ML + colW * (i + 0.5);
  const left = layers.find((l) => l.side === 'left');
  const right = layers.find((l) => l.side === 'right');
  const ticks = Array.from({ length: c.rows + 1 }, (_, k) => k);
  const axisLabels = (l: Layer, x: number, anchor: 'end' | 'start') => ticks.filter((k) => k % c.labelEvery === 0).map((k) => (
    <text key={`${l.name}${k}`} x={x} y={yOf(k) + 4} textAnchor={anchor} fontSize={12} fontWeight={700} fill={colorOf(l)}>{fmt(k * l.tick)}</text>
  ));
  const bars = layers.filter((l) => l.kind === 'bar');
  const lines = layers.filter((l) => l.kind === 'line');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-full h-auto select-none" style={{ maxWidth: small ? 260 : 560 }} role="img" aria-label="グラフ" data-testid={small ? 'choose-svg' : 'combo-svg'}>
      {c.title && <text x={W / 2} y={16} textAnchor="middle" className="fill-content" fontSize={14} fontWeight={800}>{c.title}</text>}
      {tag && <text x={6} y={18} className="fill-brand" fontSize={18} fontWeight={900}>{tag}</text>}
      {ticks.map((k) => (
        <line key={k} x1={ML} x2={ML + n * colW} y1={yOf(k)} y2={yOf(k)} className={k % c.labelEvery === 0 ? 'stroke-faint' : 'stroke-line'} strokeWidth={k % c.labelEvery === 0 ? 1 : 0.7} opacity={k % c.labelEvery === 0 ? 0.6 : 1} />
      ))}
      <line x1={ML} x2={ML} y1={MT - 4} y2={yBase} className="stroke-content" strokeWidth={1.6} />
      <line x1={ML + n * colW} x2={ML + n * colW} y1={MT - 4} y2={yBase} className={single ? 'stroke-line' : 'stroke-content'} strokeWidth={single ? 0.7 : 1.6} />
      <line x1={ML} x2={ML + n * colW + 4} y1={yBase} y2={yBase} className="stroke-content" strokeWidth={1.6} />
      {left && <text x={4} y={MT - 14} textAnchor="start" fontSize={12} fontWeight={800} fill={colorOf(left)}>{left.name}（{left.unit}）</text>}
      {right && <text x={W - 4} y={MT - 14} textAnchor="end" fontSize={12} fontWeight={800} fill={colorOf(right)}>{right.name}（{right.unit}）</text>}
      {left && axisLabels(left, ML - 8, 'end')}
      {right && axisLabels(right, ML + n * colW + 8, 'start')}
      {c.xs.map((x, i) => (
        <text key={i} x={xOf(i)} y={yBase + 17} textAnchor="middle" className="fill-content" fontSize={12} fontWeight={700}>{x}</text>
      ))}
      <text x={ML + n * colW} y={H - 6} textAnchor="end" className="fill-muted" fontSize={12} fontWeight={700}>{c.xUnit === `(${c.xName})` ? c.xUnit : `${c.xName}${c.xUnit}`}</text>
      {mark !== undefined && <line x1={xOf(mark)} x2={xOf(mark)} y1={MT} y2={yBase} className="stroke-content" strokeWidth={1.4} strokeDasharray="5 4" />}
      {bars.map((l) => l.ks.map((k, i) => (
        <rect key={`${l.name}${i}`} x={xOf(i) - colW * 0.28} y={yOf(k)} width={colW * 0.56} height={k * rowH} fill={BAR_COLOR} opacity={0.75} />
      )))}
      {lines.map((l) => (
        <g key={l.name}>
          <polyline points={l.ks.map((k, i) => `${xOf(i)},${yOf(k)}`).join(' ')} fill="none" stroke={LINE_COLOR} strokeWidth={3} strokeLinejoin="round" />
          {l.ks.map((k, i) => <circle key={i} cx={xOf(i)} cy={yOf(k)} r={5} fill={LINE_COLOR} stroke="white" strokeWidth={1.2} />)}
        </g>
      ))}
      {!single && (
        <g>
          <line x1={ML} x2={ML + 22} y1={H - 22} y2={H - 22} stroke={LINE_COLOR} strokeWidth={3} />
          <circle cx={ML + 11} cy={H - 22} r={4} fill={LINE_COLOR} />
          <text x={ML + 28} y={H - 18} className="fill-content" fontSize={12} fontWeight={700}>{lines[0]!.name}（折れ線）</text>
          <rect x={ML + 130} y={H - 29} width={14} height={14} fill={BAR_COLOR} opacity={0.75} />
          <text x={ML + 150} y={H - 18} className="fill-content" fontSize={12} fontWeight={700}>{bars[0]!.name}（棒）</text>
        </g>
      )}
    </svg>
  );
};
