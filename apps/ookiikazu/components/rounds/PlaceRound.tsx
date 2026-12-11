// このファイルは単元アプリ syo4-ookiikazunosikumi の src/components/rounds/PlaceRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 数直線の 目もりを タップして、数の 場所に 点を おく。
 * 1目もりの 大きさは 毎回 ちがう。左はし・まん中・右はしの 数から 自分で 見つける。
 */
import React, { useState } from 'react';
import { RoundFrame, QuestionCard, useRoundCore, type RoundCommon } from './core';
import { NumberLine } from '../figs/NumberLine';
import { checkPlace, type PlaceProblem } from '../../lib/problemsSpecial';
import { fmtJP } from '../../lib/jpnum';

export const PlaceRound: React.FC<RoundCommon & { p: PlaceProblem }> = ({ p, ...o }) => {
  const core = useRoundCore(p.level, p.hints, p.explain, o);
  const [wrongAt, setWrongAt] = useState<number[]>([]);

  const tap = (i: number) => {
    if (core.stage !== 'answer') return;
    const d = checkPlace(p, i);
    if (d === null) core.finish(`${fmtJP(p.target)}→左から${i}目もり`);
    else { setWrongAt((w) => (w.includes(i) ? w : [...w, i])); core.fail(d, String(i)); }
  };

  return (
    <RoundFrame>
      <QuestionCard text={`数直線の 上で、${fmtJP(p.target)} の 場所を タップしよう。`} big={fmtJP(p.target)}>
        <NumberLine
          left={p.left}
          tick={p.tick}
          labelAt={[0, 5, 10]}
          onTap={tap}
          wrongAt={wrongAt}
          pointAt={core.stage === 'done' ? p.answerIndex : null}
        />
        <p className="sm:hidden text-xs font-bold text-muted mt-1">数直線は 左右に うごかせるよ</p>
      </QuestionCard>
      {core.messages}
      {core.result}
    </RoundFrame>
  );
};
