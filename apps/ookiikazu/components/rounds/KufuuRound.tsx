// このファイルは単元アプリ syo4-ookiikazunosikumi の src/components/rounds/KufuuRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 0の ある かけ算の くふう（3600×250 など）。
 * 3つの 手順で 答える: ① 0を のぞいた 数の かけ算 → ② 0の 数 → ③ 答え。
 * 1問の 中で 何度も 入力する 画面なので、まちがいの 回数では 打ち切らない。
 */
import React, { useState } from 'react';
import { ScratchPadToggle } from 'learning-app-kit/react';
import { RoundFrame, QuestionCard, useRoundCore, type RoundCommon } from './core';
import { NumberEntry } from '../shared/NumberEntry';
import type { KufuuProblem } from '../../lib/problemsSpecial';
import { MISS } from '../../lib/missTypes';

export const KufuuRound: React.FC<RoundCommon & { p: KufuuProblem }> = ({ p, ...o }) => {
  const core = useRoundCore(p.level, p.hints, p.explain, o);
  const [step, setStep] = useState<0 | 1 | 2>(0);

  const prompts = [
    { q: `① 0を のぞいた 数どうしを かけよう。${p.x} × ${p.y} ＝ ？`, unit: undefined },
    { q: `② とった 0は ぜんぶで 何こ？（${p.a}と ${p.b}の 0を あわせて）`, unit: 'こ' },
    { q: `③ ${p.core}の 後ろに 0を ${p.zeros}こ つけた 数は？`, unit: undefined },
  ];

  const submit = (s: string) => {
    const v = Number(s);
    if (step === 0) {
      if (v === p.core) { setStep(1); core.clearMessages(); } else core.fail({ type: MISS.stepWrong, msg: `${p.x} × ${p.y} を もう一度 計算しよう。` }, s);
    } else if (step === 1) {
      if (v === p.zeros) { setStep(2); core.clearMessages(); } else core.fail({ type: MISS.zeroNumber, msg: `${p.a}の 0と ${p.b}の 0を、それぞれ 数えて たそう。` }, s);
    } else if (v === p.answer) {
      core.finish(`${p.a}×${p.b}=${p.answer}`);
    } else {
      core.fail({ type: MISS.zeroNumber, msg: `${p.core}の 後ろに 0を ちょうど ${p.zeros}こ つけて いるか、数えなおそう。` }, s);
    }
  };

  return (
    <RoundFrame>
      <QuestionCard text="くふうして 計算しよう。0を のぞいて 計算してから、0を つけるよ。" big={`${p.a} × ${p.b}`} />
      {core.messages}
      {core.stage === 'answer' && (
        <>
          <p className="text-center text-content font-black text-lg" data-testid="kufuu-step">{prompts[step]!.q}</p>
          {step === 0 && <ScratchPadToggle ops={['×']} decimal={false} />}
          <NumberEntry key={step} onSubmit={submit} unit={prompts[step]!.unit} accentText="text-brand" />
        </>
      )}
      {core.result}
    </RoundFrame>
  );
};
