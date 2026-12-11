// このファイルは単元アプリ syo4-ookiikazunosikumi の src/components/figs/NumberLine.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 数直線（SVG）。左はしから 10目もり。labelAt の 目もりに 数を 書く。arrow の 目もりに ↓。
 * onTap が あれば 目もりを タップして 点を おける（44px 以上の 当たり判定）。
 */
import React from 'react';
import { fmtJP } from '../../lib/jpnum';

interface Props {
  left: number;
  tick: number;
  labelAt: number[];
  arrow?: number;
  onTap?: (i: number) => void;
  /** まちがえて タップした 目もり */
  wrongAt?: number[];
  /** 正しい 目もり（正解後に 点を 見せる） */
  pointAt?: number | null;
}

const W = 560;
const X0 = 40;
const STEP = 48;
const Y = 78;

export const NumberLine: React.FC<Props> = ({ left, tick, labelAt, arrow, onTap, wrongAt = [], pointAt = null }) => {
  const xs = Array.from({ length: 11 }, (_, i) => X0 + i * STEP);
  return (
    // タップして 点を おく ときは、となりあう 目もりを 44px 以上 はなす ため、せまい 画面では 横に スクロール
    <div className="overflow-x-auto" data-testid="numberline">
      <svg viewBox={`0 0 ${W} 140`} className="mx-auto block" style={{ minWidth: onTap ? 540 : undefined, width: '100%', maxWidth: 680 }} role="img" aria-label="数直線">
        <line x1={X0 - 24} y1={Y} x2={xs[10]! + 24} y2={Y} className="stroke-current text-content" strokeWidth={3} />
        {xs.map((x, i) => {
          const major = labelAt.includes(i) || i === 5;
          return <line key={i} x1={x} y1={Y - (major ? 16 : 10)} x2={x} y2={Y + (major ? 16 : 10)} className="stroke-current text-content" strokeWidth={major ? 3 : 2} />;
        })}
        {labelAt.map((i) => (
          <text key={`l${i}`} x={xs[i]} y={Y + 44} textAnchor="middle" className="fill-current text-content font-black" fontSize={24}>
            {fmtJP(left + i * tick)}
          </text>
        ))}
        {arrow !== undefined && (
          <g>
            <text x={xs[arrow]} y={Y - 50} textAnchor="middle" className="fill-current text-amber-600 font-black" fontSize={28}>？</text>
            <path d={`M ${xs[arrow]} ${Y - 40} L ${xs[arrow]} ${Y - 8} M ${xs[arrow]! - 9} ${Y - 18} L ${xs[arrow]} ${Y - 6} L ${xs[arrow]! + 9} ${Y - 18}`} className="stroke-current text-amber-600" strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
        {pointAt !== null && (
          <circle cx={xs[pointAt]} cy={Y} r={11} className="fill-current text-amber-500 stroke-current" strokeWidth={0} />
        )}
        {onTap && xs.map((x, i) => {
          const bad = wrongAt.includes(i);
          return (
            <g key={`t${i}`} role="button" tabIndex={0} aria-label={`目もり ${i}`} onClick={() => onTap(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onTap(i); }} className="cursor-pointer">
              <rect x={x - 24} y={Y - 44} width={48} height={88} fill="transparent" />
              <circle cx={x} cy={Y} r={bad ? 9 : 6} className={bad ? 'fill-current text-rose-400' : 'fill-current text-brand'} opacity={bad ? 0.7 : 0.35} />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
