/** 大きい数のしくみ（ookiikazu）の解答画面を SANMON に出すための対応表（SANMON 用に手で書く）。ラウンド名＝アプリの skill_id（レベル表 lib/levels.ts の id） */
import type { AppRoundDef } from '../types';
import { PracticeRound } from './components/rounds/LevelRound';
import { ErrorRound } from './components/modules/ErrorHunterModule';
import { makeProblem } from './lib/testConfig';
import { generateEH } from './lib/errorHunter';
import { ALL_LEVELS } from './lib/levels';

const noop = () => {};

export const OOKIIKAZU_ROUNDS: Record<string, AppRoundDef> = {
  ...Object.fromEntries(
    ALL_LEVELS.map(({ id }): [string, AppRoundDef] => [id, {
      levels: [id],
      make: () => makeProblem(id),
      Round: ({ level, onResult, onMiss }) => <PracticeRound level={level} onNext={noop} onResult={onResult} onMiss={onMiss} />,
    }]),
  ),
  // エラーハンター（正しい？ まちがい？ → なおす）。記録の名前は 画面が付ける（eh-judge / eh-fix）
  error: {
    levels: ['eh-ookiikazu'],
    make: () => generateEH(),
    Round: ({ onResult, onMiss }) => <ErrorRound onNext={noop} onResult={onResult} onMiss={onMiss} />,
  },
};
