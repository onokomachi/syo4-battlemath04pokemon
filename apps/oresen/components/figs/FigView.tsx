// このファイルは単元アプリ syo4-oresenngurafutohyou の src/components/figs/FigView.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/** 問題に そえる 図を、種類に 合わせて 出す 入口。 */
import React from 'react';
import type { Fig } from '../../lib/problems';
import { GraphSvg } from './GraphSvg';
import { ComboSvg } from './ComboSvg';
import { TableFig } from './TableFig';

/** たての 目もりの 数字だけを 下から ならべた 図（まちがいさがし） */
const AxisStrip: React.FC<{ labels: string[]; name: string; unit: string }> = ({ labels, name, unit }) => {
  const rowH = 34;
  const H = 40 + (labels.length - 1) * rowH + 24;
  return (
    <svg viewBox={`0 0 220 ${H}`} className="w-full h-auto mx-auto" style={{ maxWidth: 240 }} role="img" aria-label="たての目もり" data-testid="axis-strip">
      <text x={96} y={16} textAnchor="end" className="fill-muted" fontSize={12} fontWeight={700}>{name}（{unit}）</text>
      <line x1={104} x2={104} y1={26} y2={H - 14} className="stroke-content" strokeWidth={1.6} />
      {labels.map((l, i) => {
        const y = H - 24 - i * rowH;
        return (
          <g key={i}>
            <line x1={98} x2={116} y1={y} y2={y} className="stroke-content" strokeWidth={1.6} />
            <text x={92} y={y + 5} textAnchor="end" className="fill-content" fontSize={16} fontWeight={800}>{l}</text>
          </g>
        );
      })}
    </svg>
  );
};

export const FigView: React.FC<{ fig: Fig }> = ({ fig }) => {
  switch (fig.t) {
    case 'graph': return <div className="flex justify-center"><GraphSvg fig={fig} /></div>;
    case 'pair':
      return (
        <div className="grid gap-3 sm:grid-cols-2 justify-items-center">
          <GraphSvg fig={{ ...fig.a, tag: fig.a.tag ?? 'A' }} compact />
          <GraphSvg fig={{ ...fig.b, tag: fig.b.tag ?? 'B' }} compact />
        </div>
      );
    case 'combo': return <div className="flex justify-center"><ComboSvg c={fig.c} mark={fig.mark} /></div>;
    case 'choose':
      return (
        <div className="grid gap-3 sm:grid-cols-2 justify-items-center">
          {fig.order.map((k, i) => <ComboSvg key={k} c={fig.c} asKind={k} tag={i === 0 ? 'あ' : 'い'} small />)}
        </div>
      );
    case 'table2': return <TableFig d={fig.d} />;
    case 'stack': return <div className="space-y-3">{fig.figs.map((f, i) => <FigView key={i} fig={f} />)}</div>;
    case 'axis': return <AxisStrip labels={fig.labels} name={fig.name} unit={fig.unit} />;
    case 'data':
      return (
        <div className="overflow-x-auto" data-testid="data-table">
          <table className="mx-auto border-collapse bg-surface text-sm font-black">
            <tbody>
              <tr>
                <th className="border border-line bg-surface-3 px-2 py-1.5 text-xs">{fig.xName}</th>
                {fig.xs.map((x, i) => <td key={i} className="border border-line px-2 py-1.5 text-center bg-surface-3">{x}</td>)}
              </tr>
              <tr>
                <th className="border border-line bg-surface-3 px-2 py-1.5 text-xs">{fig.yName}{fig.unit ? `（${fig.unit}）` : ""}</th>
                {fig.ys.map((y, i) => <td key={i} className="border border-line px-2 py-1.5 text-center tabular-nums text-base">{y}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      );
  }
};
