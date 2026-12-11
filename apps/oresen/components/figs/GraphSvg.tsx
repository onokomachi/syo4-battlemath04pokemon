// このファイルは単元アプリ syo4-oresenngurafutohyou の src/components/figs/GraphSvg.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 折れ線グラフ（SVG）。読む・かく・線を タップ の 3つの 使い方を ぜんぶ ここで まかなう。
 *
 * - 見る          : 点と 線（hide で 題・単位を かくせる・seg で 区間に 色）
 * - 線を タップ    : onBand（区間ごとの 広い 帯を タップ）
 * - 方眼に かく    : plot（交点ごとの 広い ますを タップ・線を 左から じゅんに むすぶ）
 * 0から はじまらない グラフ（base > 0）は、たてじくの いちばん 下に 波線（〰）を 描く。
 * 色は テーマの 変数（stroke-line・fill-content …）だけを つかい、全テーマで 見える。
 */
import React from 'react';
import type { Series } from '../../lib/graphData';
import { fmt } from '../../lib/rand';
import type { GraphFig } from '../../lib/problems';

const ML = 66, MT = 38, MB = 58, MR = 20;

export interface PlotView {
  stage: 'dots' | 'line' | 'done';
  /** うった 点（列ごとの 目もりの 数。まだなら null） */
  placed: (number | null)[];
  /** チェックの 結果（列ごと） */
  judges?: string[];
  onCell?: (col: number, row: number) => void;
  /** 線で むすび おわった 点の 数（0 なら まだ 1つも むすんで いない。k なら 0〜k-1 番目の 点が つながった） */
  linked: number;
  onPoint?: (i: number) => void;
}

interface Props {
  fig: Pick<GraphFig, 's' | 'hide' | 'markX' | 'seg' | 'tag'>;
  /** 線を タップして 答える（区間 i の 帯を タップ） */
  onBand?: (i: number) => void;
  picked?: number[];
  plot?: PlotView;
  /** 小さく 出す（2つ ならべる とき） */
  compact?: boolean;
  /** 正解の 区間に 色を つける（答えあわせ） */
  answerSeg?: number | null;
}

export const graphSize = (s: Series, compactRows = false) => {
  const n = s.xt.length;
  const rows = s.spec.rows;
  const colW = n >= 7 ? 54 : 58;
  const rowH = rows <= 12 ? 30 : rows <= 15 ? 24 : compactRows ? 14 : 17;
  const broken = s.spec.broken;
  const plotH = rows * rowH + (broken ? 26 : 0);
  return { n, rows, colW, rowH, broken, W: ML + n * colW + MR, H: MT + plotH + MB, plotH };
};

export const GraphSvg: React.FC<Props> = ({ fig, onBand, picked = [], plot, compact, answerSeg }) => {
  const { s, hide, markX, seg, tag } = fig;
  const g = graphSize(s, compact);
  const { n, rows, colW, rowH, broken, W, H } = g;
  const sp = s.spec;
  const yBase = MT + rows * rowH; // base の 線の y
  const yOf = (k: number) => yBase - k * rowH;
  const xOf = (i: number) => ML + colW * (i + 0.5);
  const showPts: (number | null)[] = plot ? plot.placed : s.ks;
  const lines: number[] = [];
  const linkedN = plot ? (plot.stage === 'dots' ? 0 : plot.stage === 'line' ? plot.linked : n) : n;
  for (let i = 0; i < linkedN - 1; i++) lines.push(i);
  const segTag = (i: number) => seg?.find((x) => x.i === i);

  const ticks: number[] = [];
  for (let k = 0; k <= rows; k++) ticks.push(k);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full max-w-full h-auto select-none"
      style={{ maxWidth: compact ? 380 : 560 }}
      role="img"
      aria-label={`折れ線グラフ ${hide?.title ? '' : sp.title}`}
      data-testid="graph-svg"
    >
      {/* 題 */}
      {!hide?.title && <text x={W / 2} y={16} textAnchor="middle" className="fill-content" fontSize={14} fontWeight={800}>{sp.title}</text>}
      {tag && <text x={8} y={16} className="fill-brand" fontSize={16} fontWeight={900}>{tag}</text>}
      {/* たての 名前 */}
      <text x={6} y={MT - 10} textAnchor="start" className="fill-muted" fontSize={12} fontWeight={700}>{sp.yName}（{hide?.yUnit ? '　　' : sp.unit}）</text>

      {/* 横線（目もり） */}
      {ticks.map((k) => (
        <line key={k} x1={ML} x2={ML + n * colW} y1={yOf(k)} y2={yOf(k)} className={k % sp.labelEvery === 0 ? 'stroke-faint' : 'stroke-line'} strokeWidth={k % sp.labelEvery === 0 ? 1 : 0.7} opacity={k % sp.labelEvery === 0 ? 0.6 : 1} />
      ))}
      {/* たて線 */}
      {Array.from({ length: n }, (_, i) => (
        <line key={i} x1={xOf(i)} x2={xOf(i)} y1={MT} y2={yBase} className="stroke-line" strokeWidth={0.7} />
      ))}
      {/* たてじく */}
      <line x1={ML} x2={ML} y1={MT - 4} y2={broken ? yBase + 26 : yBase} className="stroke-content" strokeWidth={1.6} />
      <line x1={ML} x2={ML + n * colW + 6} y1={broken ? yBase + 26 : yBase} y2={broken ? yBase + 26 : yBase} className="stroke-content" strokeWidth={1.6} />
      {/* 波線（0から はじまらない） */}
      {broken && (
        <g data-testid="wave-mark">
          <path d={`M ${ML - 7} ${yBase + 6} l 14 4 l -14 4 l 14 4 l -14 4`} className="stroke-content" fill="none" strokeWidth={1.8} />
          <line x1={ML} x2={ML + n * colW} y1={yBase} y2={yBase} className="stroke-content" strokeWidth={1} />
        </g>
      )}
      {/* 目もりの 数字 */}
      {ticks.filter((k) => k % sp.labelEvery === 0 || k === 0).map((k) => {
        if (k === 0 && hide?.baseLabel) return null;
        return <text key={k} x={ML - 8} y={yOf(k) + 4} textAnchor="end" className="fill-content" fontSize={12} fontWeight={700}>{fmt(sp.base + k * sp.tick)}</text>;
      })}
      {broken && <text x={ML - 8} y={yBase + 26 + 4} textAnchor="end" className="fill-content" fontSize={12} fontWeight={700}>0</text>}
      {/* 横じくの 目もり */}
      {sp.xs.map((x, i) => {
        const parts = x.split('|');
        const yb = (broken ? yBase + 26 : yBase) + 16;
        return (
          <text key={i} x={xOf(i)} textAnchor="middle" className="fill-content" fontSize={12} fontWeight={700}>
            {parts.map((p, j) => <tspan key={j} x={xOf(i)} y={yb + j * 14}>{p}</tspan>)}
          </text>
        );
      })}
      <text x={ML + n * colW + MR - 4} y={H - 6} textAnchor="end" className="fill-muted" fontSize={12} fontWeight={700}>{sp.xUnit === `(${sp.xName})` ? sp.xUnit : `${sp.xName}${sp.xUnit}`}</text>

      {/* 目じるしの 点線 */}
      {markX !== undefined && <line x1={xOf(markX)} x2={xOf(markX)} y1={MT} y2={yBase} className="stroke-brand" strokeWidth={1.6} strokeDasharray="5 4" />}

      {/* 区間の 色づけ（A・B・ア・イ） */}
      {seg?.map((sg) => (
        <g key={sg.i}>
          <line x1={xOf(sg.i)} y1={yOf(s.ks[sg.i]!)} x2={xOf(sg.i + 1)} y2={yOf(s.ks[sg.i + 1]!)} stroke="#f59e0b" strokeWidth={8} strokeLinecap="round" opacity={0.45} />
          {sg.tag && <text x={(xOf(sg.i) + xOf(sg.i + 1)) / 2} y={Math.min(yOf(s.ks[sg.i]!), yOf(s.ks[sg.i + 1]!)) - 10} textAnchor="middle" className="fill-content" fontSize={16} fontWeight={900}>{sg.tag}</text>}
        </g>
      ))}

      {/* タップで えらんだ 区間・答えあわせ */}
      {(onBand || picked.length > 0 || answerSeg !== undefined) && Array.from({ length: n - 1 }, (_, i) => {
        const isPicked = picked.includes(i);
        const isAns = answerSeg === i;
        return (isPicked || isAns) ? (
          <line key={`p${i}`} x1={xOf(i)} y1={yOf(s.ks[i]!)} x2={xOf(i + 1)} y2={yOf(s.ks[i + 1]!)} stroke={isAns ? '#10b981' : '#f43f5e'} strokeWidth={9} strokeLinecap="round" opacity={0.55} />
        ) : null;
      })}

      {/* 折れ線 */}
      {(plot ? lines : Array.from({ length: n - 1 }, (_, i) => i)).map((i) => (
        <line key={`l${i}`} x1={xOf(i)} y1={yOf(showPts[i] ?? 0)} x2={xOf(i + 1)} y2={yOf(showPts[i + 1] ?? 0)} className="stroke-brand" strokeWidth={3} strokeLinecap="round" />
      ))}
      {/* 点 */}
      {showPts.map((k, i) => k === null ? null : (
        <circle key={`c${i}`} cx={xOf(i)} cy={yOf(k)} r={5.5} className={plot?.judges?.[i] === 'off1' || plot?.judges?.[i] === 'wrong' ? 'fill-rose-500' : 'fill-brand'} stroke="white" strokeWidth={1.2} data-testid={`pt-${i}`} />
      ))}

      {/* 帯（線を タップ） */}
      {onBand && Array.from({ length: n - 1 }, (_, i) => (
        <rect key={`b${i}`} x={xOf(i)} y={MT} width={colW} height={yBase - MT} fill="transparent" className="cursor-pointer" data-testid={`band-${i}`}
          onClick={() => onBand(i)} role="button" aria-label={`${s.xt[i]}から ${s.xt[i + 1]}の 線`} />
      ))}

      {/* 方眼の ます（点を うつ） */}
      {plot?.stage === 'dots' && plot.onCell && Array.from({ length: n }, (_, i) => ticks.map((k) => (
        <rect key={`${i}-${k}`} x={xOf(i) - colW / 2} y={yOf(k) - rowH / 2} width={colW} height={rowH} fill="transparent" className="cursor-pointer"
          data-testid={`dot-${i}-${k}`} onClick={() => plot.onCell!(i, k)} role="button" aria-label={`${s.xt[i]}の ${fmt(sp.base + k * sp.tick)}`} />
      )))}

      {/* 点を 線で むすぶ（つぎの 点を ひかえめに しるす） */}
      {plot?.stage === 'line' && plot.onPoint && Array.from({ length: n }, (_, i) => {
        const next = plot.linked === 0 ? 0 : plot.linked;
        const isNext = i === next;
        return (
          <g key={`n${i}`}>
            {isNext && <circle cx={xOf(i)} cy={yOf(s.ks[i]!)} r={13} fill="none" stroke="#f59e0b" strokeWidth={3} />}
            <circle cx={xOf(i)} cy={yOf(s.ks[i]!)} r={20} fill="transparent" className="cursor-pointer" data-testid={`link-${i}`} onClick={() => plot.onPoint!(i)} role="button" aria-label={`${s.xt[i]}の 点`} />
          </g>
        );
      })}
    </svg>
  );
};
