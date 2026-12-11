// このファイルは単元アプリ syo4-oresenngurafutohyou の src/components/rounds/SegRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 折れ線グラフの 線（区間）を タップして 答える 解答画面（henka-tap）。
 * 変わり方は「かたむき」。高い ところに ある 線ではなく、急な 線を えらぶ。
 */
import React, { useState } from 'react';
import { RoundFrame, QuestionCard, useRoundCore, type RoundCommon } from './core';
import { GraphSvg } from '../figs/GraphSvg';
import type { SegProblem } from '../../lib/problemsSpecial';

export const SegRound: React.FC<RoundCommon & { p: SegProblem }> = ({ p, ...o }) => {
  const core = useRoundCore(p.level, p.hints, p.explain, o);
  const [wrong, setWrong] = useState<number[]>([]);
  const label = (i: number) => `${p.s.xt[i]}から ${p.s.xt[i + 1]}`;

  const tap = (i: number) => {
    if (core.stage !== 'answer' || wrong.includes(i)) return;
    const d = p.diagnose(i);
    if (d === null) core.finish(`線を タップ→${label(i)}`);
    else { setWrong((w) => [...w, i]); core.fail(d, label(i)); }
  };

  return (
    <RoundFrame>
      <QuestionCard text={p.text}>
        <div className="flex justify-center">
          <GraphSvg
            fig={{ s: p.s }}
            onBand={core.stage === 'answer' ? tap : undefined}
            picked={wrong}
            answerSeg={core.stage === 'done' ? p.answer : undefined}
          />
        </div>
        {core.stage === 'answer' && <p className="text-xs font-bold text-muted mt-2">グラフの 線の 上（点と 点の あいだ）を タップしてね</p>}
      </QuestionCard>
      {core.messages}
      {core.result}
    </RoundFrame>
  );
};
