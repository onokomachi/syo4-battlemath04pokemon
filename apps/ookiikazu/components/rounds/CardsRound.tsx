// このファイルは単元アプリ syo4-ookiikazunosikumi の src/components/rounds/CardsRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 数字カードで 整数づくり。カードを タップして 左から じゅんに ならべる。
 * ならべた カードを タップすると もどる。いちばん 左に 0は おけない。
 */
import React, { useState } from 'react';
import { RoundFrame, QuestionCard, useRoundCore, type RoundCommon } from './core';
import { checkCards, type CardsProblem } from '../../lib/problemsSpecial';
import { Button } from '../ui/primitives';

export const CardsRound: React.FC<RoundCommon & { p: CardsProblem }> = ({ p, ...o }) => {
  const core = useRoundCore(p.level, p.hints, p.explain, o);
  const n = p.cards.length;
  // slots[i] = 何番目の カードを おいたか（null は あき）
  const [slots, setSlots] = useState<(number | null)[]>(() => Array(n).fill(null));
  const used = new Set(slots.filter((x): x is number => x !== null));
  const full = slots.every((s) => s !== null);

  const place = (ci: number) => {
    if (core.stage !== 'answer' || used.has(ci)) return;
    const at = slots.indexOf(null);
    if (at < 0) return;
    setSlots((s) => s.map((x, i) => (i === at ? ci : x)));
  };
  const remove = (si: number) => {
    if (core.stage !== 'answer') return;
    setSlots((s) => s.map((x, i) => (i === si ? null : x)));
  };
  const submit = () => {
    const digits = slots.map((s) => p.cards[s!]!);
    const d = checkCards(p, digits);
    if (d === null) core.finish(`${p.text.slice(0, 16)}→${p.answer}`);
    else core.fail(d, digits.join(''));
  };

  const slotStyle = { width: 'min(2.6rem, 8.4vw)', minWidth: 28 };

  return (
    <RoundFrame>
      <QuestionCard text={p.text} />
      {core.messages}

      <div className="bg-surface border border-line rounded-3xl p-4">
        <div className="flex justify-center items-end" data-testid="slots" aria-label="ならべた 数字">
          {slots.map((s, i) => {
            const fromRight = n - 1 - i;
            const gap = fromRight % 4 === 3 && i !== 0 ? 'ml-3' : 'ml-1';
            return (
              <button
                key={i}
                type="button"
                onClick={() => remove(i)}
                aria-label={`${i + 1}けためのます`}
                style={slotStyle}
                className={`${gap} h-14 rounded-xl border-2 text-2xl font-black tabular-nums transition-all ${
                  s === null ? 'border-dashed border-line text-faint' : 'border-brand bg-brand/10 text-brand'
                }`}
              >
                {s === null ? '' : p.cards[s]}
              </button>
            );
          })}
        </div>
        <p className="text-center text-xs font-bold text-muted mt-2">右から 4けたごとに すきまを あけているよ</p>
      </div>

      {core.stage === 'answer' && (
        <>
          <div className="flex flex-wrap justify-center gap-2" data-testid="cards">
            {p.cards.map((d, ci) => (
              <button
                key={ci}
                type="button"
                disabled={used.has(ci)}
                onClick={() => place(ci)}
                aria-label={`カード ${d}`}
                className={`w-14 h-16 rounded-2xl border-2 text-3xl font-black tabular-nums shadow-sm transition-all active:scale-95 ${
                  used.has(ci) ? 'bg-surface-3 border-line text-faint opacity-50' : 'bg-surface border-brand text-content hover:bg-brand/10'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
          <div className="flex gap-3">
            <Button variant="secondary" className="px-5 py-4 text-lg" onClick={() => setSlots(Array(n).fill(null))}>やりなおす</Button>
            <Button className="flex-1 py-4 text-xl" disabled={!full} onClick={submit}>チェック</Button>
          </div>
        </>
      )}
      {core.result}
    </RoundFrame>
  );
};
