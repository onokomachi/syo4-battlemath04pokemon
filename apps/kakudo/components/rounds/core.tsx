// このファイルは単元アプリ syo4-kakunoookisa の src/components/rounds/core.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 解答画面の 共通の しくみ（記録・まちがいの 数え・ヒントの 段階・正解の 演出）。
 * どの Round も これを 使う。練習・本番テスト・実力の階段・ボス戦で 同じ 解答画面を つかうため、
 * Round は 「1問の 問題」と コールバックだけを 受けとる。
 */
import React, { useRef, useState } from 'react';
import { useRoundRecorder } from 'learning-app-kit/react';
import confetti from 'canvas-confetti';
import { HintBox, ResultPanel } from '../ui/primitives';
import { skillToModuleId, useProgressStore } from '../../store/progressStore';
import { playClear, playSoftTry } from '../../lib/sound';
import { MISS } from '../../lib/missTypes';
import type { Diag } from '../../lib/problems';

export interface RoundCommon {
  onNext: () => void;
  onResult?: (perfect: boolean) => void;
  /** まちがえたとき。本番テストで「2回で×」を数えるのに使う */
  onMiss?: () => void;
  nextLabel?: string;
  /** 本番テスト・実力の階段の とき true: ヒントも 解説も 出さない */
  test?: boolean;
}

export function useRoundCore(level: string, hints: readonly string[], explain: string, o: RoundCommon & { accentClass?: string }) {
  const recordResult = useProgressStore((s) => s.recordResult);
  const moduleId = skillToModuleId(level) ?? 'imi';
  // できなかった問題も 残す。まちがえた回数と 型を 数え、正解に たどりつかず はなれたときも 1件 記録する
  const rec = useRoundRecorder({ moduleId, skillId: level, record: recordResult });
  const [stage, setStage] = useState<'answer' | 'done'>('answer');
  const [mistakes, setMistakes] = useState(0);
  const mref = useRef(0);
  const [diagMsg, setDiagMsg] = useState<string | null>(null);
  const [hintMsg, setHintMsg] = useState<string | null>(null);

  const fail = (d: Diag | null, answer?: string) => {
    playSoftTry();
    mref.current += 1;
    setMistakes(mref.current);
    rec.mistake({ type: d?.type ?? MISS.other, ...(answer !== undefined ? { answer } : {}) });
    o.onMiss?.();
    if (o.test) {
      setDiagMsg('ちがうみたい。もう一度 かんがえよう。');
      setHintMsg(null);
    } else {
      setDiagMsg(d?.msg ? d.msg : null);
      setHintMsg(hints[Math.min(mref.current - 1, hints.length - 1)] ?? null);
    }
  };

  const finish = (label: string) => {
    playClear();
    confetti({ particleCount: 110, spread: 65, origin: { y: 0.6 } });
    rec.finish(label);
    o.onResult?.(mref.current === 0);
    setDiagMsg(null);
    setHintMsg(null);
    setStage('done');
  };

  const clearMessages = () => { setDiagMsg(null); setHintMsg(null); };

  const messages = (
    <>
      {diagMsg && <HintBox tone="wrong">{diagMsg}</HintBox>}
      {hintMsg && <HintBox>{hintMsg}</HintBox>}
    </>
  );

  const result = stage === 'done' ? (
    <ResultPanel
      perfect={mistakes === 0}
      detail={o.test ? undefined : <span>{explain}</span>}
      onNext={o.onNext}
      nextLabel={o.nextLabel}
      accentClass={o.accentClass ?? 'bg-emerald-500 hover:bg-emerald-600'}
    />
  ) : null;

  return { rec, stage, mistakes, fail, finish, messages, result, clearMessages };
}

/** 画面の 枠（縦に スクロール・まん中よせ） */
export const RoundFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="h-full overflow-y-auto p-4 md:p-8" data-testid="round">
    <div className="max-w-xl mx-auto space-y-5">{children}</div>
  </div>
);

/** 問題の カード */
/** tight: 分度器の 図を 出す 画面。スマホで 図を 広く 使う ため、まわりの すきまを 小さく する */
export const QuestionCard: React.FC<{ text: string; big?: string; tight?: boolean; children?: React.ReactNode }> = ({ text, big, tight, children }) => (
  <div className={`bg-surface border border-line rounded-[28px] shadow-xl text-center ${tight ? 'p-2 pt-5 md:p-6' : 'p-6 md:p-8'}`}>
    <p className="text-lg md:text-xl font-black text-content leading-relaxed whitespace-pre-line" data-testid="question-text">{text}</p>
    {big && <div className="text-3xl md:text-5xl font-black text-content tabular-nums tracking-wide mt-4 break-all" data-testid="question-big">{big}</div>}
    {children && <div className="mt-4">{children}</div>}
  </div>
);
