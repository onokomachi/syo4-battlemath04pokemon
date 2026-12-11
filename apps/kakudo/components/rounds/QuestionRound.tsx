// このファイルは単元アプリ syo4-kakunoookisa の src/components/rounds/QuestionRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 「選ぶ」「数を入れる」の 解答画面（レベルの 大半）。
 */
import React, { useState } from 'react';
import { ScratchPadToggle } from 'learning-app-kit/react';
import { RoundFrame, QuestionCard, useRoundCore, type RoundCommon } from './core';
import { NumberEntry } from '../shared/NumberEntry';
import { FigView } from '../figs/FigView';
import type { QProblem } from '../../lib/problems';
import { MISS } from '../../lib/missTypes';

export const QuestionRound: React.FC<RoundCommon & { p: QProblem }> = ({ p, ...o }) => {
  const core = useRoundCore(p.level, p.hints, p.explain, o);
  const [wrongPicked, setWrongPicked] = useState<number[]>([]);

  const pickChoice = (i: number) => {
    if (core.stage !== 'answer') return;
    if (i === p.answerIndex) {
      core.finish(`${p.text.slice(0, 14)}→${p.choices![i]}`);
    } else {
      setWrongPicked((w) => [...w, i]);
      core.fail(p.choiceDiag?.[i] ?? null, p.choices![i]);
    }
  };

  const submitNum = (s: string) => {
    const v = Number(s);
    if (v === p.answer) core.finish(`${p.big ?? p.text.slice(0, 14)}→${s}${p.unit ?? ''}`);
    else core.fail(p.diagnose?.(v) ?? { type: MISS.other, msg: '' }, s);
  };

  return (
    <RoundFrame>
      <QuestionCard text={p.text} big={p.big} tight={p.fig?.t === 'protr'}>
        {p.fig && <FigView fig={p.fig} />}
        {core.stage === 'done' && p.after && <div className="mt-3"><FigView fig={p.after} /></div>}
      </QuestionCard>

      {core.messages}

      {p.scratch && core.stage === 'answer' && <ScratchPadToggle ops={['+', '-']} decimal={false} />}

      {core.stage === 'answer' && p.kind === 'choice' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="choices">
          {p.choices!.map((c, i) => {
            const bad = wrongPicked.includes(i);
            return (
              <button
                key={i}
                disabled={bad}
                onClick={() => pickChoice(i)}
                className={`min-h-[56px] px-4 py-3 rounded-2xl border-2 text-lg md:text-xl font-black transition-all active:scale-[0.98] break-all ${
                  bad ? 'bg-amber-50 border-amber-300 text-amber-500' : 'bg-surface border-line text-content hover:border-brand'
                }`}
              >
                {c}
              </button>
            );
          })}
        </div>
      )}

      {core.stage === 'answer' && p.kind === 'num' && (
        <NumberEntry onSubmit={submitNum} unit={p.unit} accentText="text-brand" />
      )}

      {core.result}
    </RoundFrame>
  );
};
