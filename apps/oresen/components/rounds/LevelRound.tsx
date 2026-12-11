// このファイルは単元アプリ syo4-oresenngurafutohyou の src/components/rounds/LevelRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 1問を 解答画面で 出す 入口。練習・本番テスト・実力の階段・ボス戦は ぜんぶ ここを 通る
 * （同じ 問題は 同じ 画面・同じ 答え方で 解く）。
 */
import React, { useState } from 'react';
import type { RoundCommon } from './core';
import { QuestionRound } from './QuestionRound';
import { SegRound } from './SegRound';
import { PlotRound } from './PlotRound';
import { TallyRound } from './TallyRound';
import { makeProblem, type TestProblem } from '../../lib/testConfig';

export const LevelRound: React.FC<RoundCommon & { tp: TestProblem }> = ({ tp, ...o }) => {
  switch (tp.kind) {
    case 'q': return <QuestionRound {...o} p={tp.p} />;
    case 'seg': return <SegRound {...o} p={tp.p} />;
    case 'plot': return <PlotRound {...o} p={tp.p} />;
    case 'tally': return <TallyRound {...o} p={tp.p} />;
  }
};

/** 練習用: その レベルの 問題を つくって 出す（key を かえると あたらしい 問題） */
export const PracticeRound: React.FC<RoundCommon & { level: string }> = ({ level, ...o }) => {
  const [tp] = useState<TestProblem>(() => makeProblem(level));
  return <LevelRound {...o} tp={tp} />;
};
