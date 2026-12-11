// このファイルは単元アプリ syo4-ookiikazunosikumi の src/components/figs/PlaceTable.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 位取り表。兆・億・万の まとまり（4けた）ごとに 「千 百 十 一」の ますを ならべる。
 * 問題に そえる 図としても、数字を 書きこむ ますとしても つかう。
 */
import React from 'react';
import type { Fig } from '../../lib/problems';

const GROUP_UNITS = ['', '万', '億', '兆'];
const COL_UNITS = ['千', '百', '十', '一'];

/** 数を、右づめで groups*4 この ますに 分ける（0の 位も 0を 入れる。数より 左は からっぽ） */
export function cellsOf(n: number | null, groups: number): string[] {
  const total = groups * 4;
  const out: string[] = Array(total).fill('');
  if (n === null) return out;
  const s = String(n);
  for (let i = 0; i < s.length && i < total; i++) out[total - 1 - i] = s[s.length - 1 - i]!;
  return out;
}

interface Props {
  groups: number;
  rows: string[][];
  /** 色を つける 位（0 = 一の位） */
  mark?: number;
  labels?: string[];
  selected?: [number, number] | null;
  wrong?: boolean[][];
  onCell?: (r: number, c: number) => void;
  /** 入力用の ますは 少し 大きく する */
  input?: boolean;
  /** 解答の じゃまを しない 小さめ表示 */
  compact?: boolean;
}

export const PlaceTable: React.FC<Props> = ({ groups, rows, mark, labels, selected, wrong, onCell, input, compact }) => {
  const cols = groups * 4;
  const hasLabels = !!labels?.length;
  const minW = input ? cols * 32 : cols * 24;
  const markCol = mark === undefined ? -1 : cols - 1 - mark;
  const gridCols = `${hasLabels ? 'auto ' : ''}repeat(${cols}, minmax(0, 1fr))`;
  const edge = (c: number) => (c % 4 === 0 ? 'border-l-2 border-l-faint' : '');
  const h = compact ? 'h-9' : input ? 'h-12' : 'h-10';
  return (
    <div className="overflow-x-auto">
      <div className="mx-auto" style={{ minWidth: minW + (hasLabels ? 72 : 0), maxWidth: 640 }} role="table" aria-label="位取り表">
        <div className="grid" style={{ gridTemplateColumns: gridCols }}>
          {/* まとまりの 名前（兆・億・万） */}
          {hasLabels && <div />}
          {Array.from({ length: groups }, (_, gi) => (
            <div
              key={`g${gi}`}
              style={{ gridColumn: 'span 4' }}
              className="border-l-2 border-l-faint text-center text-sm font-black text-brand bg-surface-2 py-1 min-h-[1.75rem]"
            >
              {GROUP_UNITS[groups - 1 - gi]}
            </div>
          ))}
          {/* 千 百 十 一 */}
          {hasLabels && <div />}
          {Array.from({ length: cols }, (_, c) => (
            <div key={`h${c}`} className={`${edge(c)} text-center text-xs font-bold text-muted bg-surface-2 border-b border-line py-0.5 ${c === markCol ? 'text-amber-600' : ''}`}>
              {COL_UNITS[c % 4]}
            </div>
          ))}
          {rows.map((row, r) => (
            <React.Fragment key={`r${r}`}>
              {hasLabels && <div className="pr-2 text-xs font-black text-muted self-center text-right whitespace-nowrap">{labels![r]}</div>}
              {row.map((v, c) => {
                const isSel = selected && selected[0] === r && selected[1] === c;
                const isWrong = wrong?.[r]?.[c];
                const base = `${edge(c)} ${h} border-b border-line flex items-center justify-center font-black tabular-nums`;
                const size = compact ? 'text-lg' : 'text-xl md:text-2xl';
                const tone = isWrong
                  ? 'bg-rose-100 text-rose-600'
                  : isSel
                    ? 'bg-brand/10 ring-2 ring-inset ring-brand text-brand'
                    : c === markCol
                      ? 'bg-amber-100 text-amber-700'
                      : 'text-content';
                return onCell ? (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onCell(r, c)}
                    aria-label={`${r + 1}段め ${c + 1}ます`}
                    className={`${base} ${size} ${tone} min-w-[28px]`}
                  >
                    {v}
                  </button>
                ) : (
                  <div key={c} role="cell" className={`${base} ${size} ${tone}`}>{v}</div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
};

/** 問題に そえる 図（位取り表・位が ずれる ようす・数直線は NumberLine） */
export const FigTable: React.FC<{ fig: Extract<Fig, { t: 'table' | 'shift' }> }> = ({ fig }) => {
  if (fig.t === 'table') {
    return <PlaceTable groups={fig.groups} rows={fig.rows.map((n) => cellsOf(n, fig.groups))} mark={fig.mark} />;
  }
  return (
    <PlaceTable
      groups={fig.groups}
      rows={[cellsOf(fig.from, fig.groups), cellsOf(fig.to, fig.groups)]}
      labels={['もとの数', 'あとの数']}
    />
  );
};
