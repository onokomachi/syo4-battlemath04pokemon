// このファイルは単元アプリ syo4-oresenngurafutohyou の src/components/figs/TableFig.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 二次元の 表（HTML）。合計の らん・？の ます・正の字の ますを ここで 描く。
 * 数えた あとの 表と、数えている とちゅうの 表（TallyRound）で 同じ 部品を つかう。
 */
import React from 'react';
import type { Table2 } from '../../lib/graphData';
import { colSum, grandSum, rowSum } from '../../lib/graphData';

/** 正の字（count 本まで 書く。1つの 字は 5本） */
export const SeishaMark: React.FC<{ count: number; size?: number }> = ({ count, size = 34 }) => {
  const S = [
    'M6 6 H30', 'M18 6 V18', 'M18 18 H29', 'M11 18 V30', 'M4 30 H32',
  ];
  const groups = Math.ceil(count / 5);
  return (
    <span className="inline-flex items-center gap-1 align-middle" data-testid="seisha" data-count={count} aria-label={`${count}本`}>
      {Array.from({ length: groups }, (_, g) => {
        const k = Math.min(5, count - g * 5);
        return (
          <svg key={g} width={size} height={size} viewBox="0 0 36 36" aria-hidden>
            {S.slice(0, k).map((d, i) => <path key={i} d={d} fill="none" strokeWidth={3} strokeLinecap="round" className="stroke-content" />)}
          </svg>
        );
      })}
    </span>
  );
};

interface Props {
  d: Table2;
  /** ますの 中身を おきかえる（正の字・入力など） */
  cell?: (r: number, c: number) => React.ReactNode;
  onCell?: (r: number, c: number) => void;
  /** 合計の らんの 中身を おきかえる */
  total?: (kind: 'row' | 'col' | 'grand', idx: number) => React.ReactNode;
  onTotal?: (kind: 'row' | 'col' | 'grand', idx: number) => void;
  /** 合計の らんを 出す（既定は d.noTotals でなければ 出す） */
  showTotals?: boolean;
  highlight?: { r?: number; c?: number } | null;
  small?: boolean;
}

export const TableFig: React.FC<Props> = ({ d, cell, onCell, total, onTotal, showTotals, highlight, small }) => {
  const totals = showTotals ?? !d.noTotals;
  const base = `border border-line px-1 text-center font-black tabular-nums ${small ? 'h-10 min-w-[2.6rem] text-base' : 'h-12 min-w-[3rem] text-lg'}`;
  const head = 'bg-surface-3 text-content';
  const q = <span className="text-brand">？</span>;
  return (
    <div className="overflow-x-auto" data-testid="table2">
      <p className="font-black text-content text-sm mb-1 text-center">{d.title}　<span className="text-muted font-bold">（単位：{d.unit}）</span></p>
      <table className="mx-auto border-collapse bg-surface">
        <thead>
          <tr>
            <th className={`${base} ${head} text-xs !font-bold leading-tight`}>
              <span className="block text-right">{d.colTitle} →</span>
              <span className="block text-left">↓ {d.rowTitle}</span>
            </th>
            {d.colNames.map((c, ci) => <th key={ci} className={`${base} ${head} text-sm`}>{c}</th>)}
            {totals && <th className={`${base} bg-amber-100 text-amber-900 text-sm`}>合計</th>}
          </tr>
        </thead>
        <tbody>
          {d.rowNames.map((r, ri) => (
            <tr key={ri}>
              <th className={`${base} ${head} text-sm`}>{r}</th>
              {d.cells[ri]!.map((v, ci) => {
                const hide = d.hideCell?.[ri]?.[ci];
                const hl = highlight && (highlight.r === ri || highlight.c === ci);
                return (
                  <td key={ci} className={`${base} ${hl ? 'bg-amber-50' : ''} ${onCell ? 'cursor-pointer hover:bg-surface-2' : ''}`}
                    data-testid={`cell-${ri}-${ci}`} onClick={onCell ? () => onCell(ri, ci) : undefined}
                    role={onCell ? 'button' : undefined} aria-label={onCell ? `${r}・${d.colNames[ci]}` : undefined}>
                    {cell ? cell(ri, ci) : hide ? q : v}
                  </td>
                );
              })}
              {totals && (
                <td className={`${base} bg-amber-50 ${onTotal ? 'cursor-pointer' : ''}`} data-testid={`total-row-${ri}`} onClick={onTotal ? () => onTotal('row', ri) : undefined}>
                  {total ? total('row', ri) : d.hideRow?.[ri] ? q : rowSum(d, ri)}
                </td>
              )}
            </tr>
          ))}
          {totals && (
            <tr>
              <th className={`${base} bg-amber-100 text-amber-900 text-sm`}>合計</th>
              {d.colNames.map((_, ci) => (
                <td key={ci} className={`${base} bg-amber-50 ${onTotal ? 'cursor-pointer' : ''}`} data-testid={`total-col-${ci}`} onClick={onTotal ? () => onTotal('col', ci) : undefined}>
                  {total ? total('col', ci) : d.hideCol?.[ci] ? q : colSum(d, ci)}
                </td>
              ))}
              <td className={`${base} bg-amber-100 ${onTotal ? 'cursor-pointer' : ''}`} data-testid="total-grand" onClick={onTotal ? () => onTotal('grand', 0) : undefined}>
                {total ? total('grand', 0) : d.hideGrand ? q : grandSum(d)}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};
