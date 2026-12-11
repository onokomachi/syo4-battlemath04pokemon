// このファイルは単元アプリ syo4-kakunoookisa の src/components/rounds/MeasureRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 分度器を あわせて はかる（hakaru-measure）。手順を 1つずつ 決める 操作の 画面。
 *  ① 中心を どこに あわせる？（頂点の 点を タップ）
 *  ② 分度器を まわして 0°の 線を 辺に あわせる（ドラッグ・ボタン）
 *  ③ どちらの 目もり？（内がわ／外がわ）
 *  ④ 読んで 数を 入れる
 * 検査用に data-testid と data-theta を つけてある（本番の 画面に 出口は 足さない）。
 */
import React, { useRef, useState } from 'react';
import { RoundFrame, QuestionCard, useRoundCore, type RoundCommon } from './core';
import { NumberEntry } from '../shared/NumberEntry';
import { ProtractorSvg } from '../figs/ProtractorSvg';
import { arcPath } from '../figs/FigView';
import { at, dirOf, norm360, type Scale } from '../../lib/angleGeom';
import { MEASURE_VB, MEASURE_V, measureGeom, checkAlign, checkReading, type MeasureProblem } from '../../lib/problemsSpecial';
import { MISS } from '../../lib/missTypes';
import { Button } from '../ui/primitives';

type Step = 'center' | 'align' | 'scale' | 'read';

const STEP_TEXT: Record<Step, string> = {
  center: '① 分度器の 中心を あわせる 点を、図の 中から タップしよう。',
  align: '② 0°の 線（底の 線）が 辺に のるように 分度器を まわして、「あわせた」を おそう。',
  scale: '③ 0°の 線に のった 辺の ところに「0」が ある 目もりは どちらかな。',
  read: '④ もう 1本の 辺が かさなる 目もりを 読んで、角の 大きさを 入れよう。',
};

export const MeasureRound: React.FC<RoundCommon & { p: MeasureProblem }> = ({ p, ...o }) => {
  const core = useRoundCore(p.level, p.hints, p.explain, o);
  const [step, setStep] = useState<Step>('center');
  const [theta, setTheta] = useState(p.theta0);
  const [scale, setScale] = useState<Scale | null>(null);
  const [badScale, setBadScale] = useState<Scale[]>([]);
  const [badCenter, setBadCenter] = useState<string[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ a0: number; t0: number } | null>(null);
  const g = measureGeom(p);
  const V = MEASURE_V;

  const toVb = (e: React.PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * MEASURE_VB.w, y: ((e.clientY - r.top) / r.height) * MEASURE_VB.h };
  };
  const onDown = (e: React.PointerEvent) => {
    if (step !== 'align') return;
    drag.current = { a0: dirOf(V, toVb(e)), t0: theta };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (step !== 'align' || !drag.current) return;
    const a = dirOf(V, toVb(e));
    setTheta(norm360(Math.round((drag.current.t0 + a - drag.current.a0) / 5) * 5));
  };
  const onUp = () => { drag.current = null; };

  const pickCenter = (id: 'v' | 'a' | 'b') => {
    if (step !== 'center' || badCenter.includes(id)) return;
    if (id === 'v') { setStep('align'); return; }
    setBadCenter((b) => [...b, id]);
    core.fail({ type: MISS.centerWrong, msg: '分度器の 中心は、角の 頂点（2本の 辺が 出あう 点）に あわせるよ。辺の はしでは ないよ。' }, id);
  };

  const confirmAlign = () => {
    const r = checkAlign(p, theta);
    if ('diag' in r) core.fail(r.diag, `theta${theta}`);
    else { setScale(r.scale); core.clearMessages(); setStep('scale'); }
  };

  const pickScale = (s: Scale) => {
    if (s === scale) { core.clearMessages(); setStep('read'); return; }
    setBadScale((b) => [...b, s]);
    core.fail({ type: MISS.scalePick, msg: '0°の 線が のっている 辺の ところに「0」が ある ほうの 目もりを 使うよ。もう 一方の 目もりを 見て いないかな。' }, s);
  };

  const submit = (s: string) => {
    const v = Number(s);
    const diag = checkReading(p, v);
    if (!diag) core.finish(`はかる→${s}°`);
    else core.fail(diag, s);
  };

  const rot = (d: number) => setTheta((t) => norm360(t + d));
  const R = (id: string, label: string, d: number) => (
    <button key={id} data-testid={id} onClick={() => rot(d)} className="min-h-[48px] min-w-[56px] px-3 rounded-2xl border-2 border-line bg-surface text-content font-black active:scale-95">{label}</button>
  );

  return (
    <RoundFrame>
      <QuestionCard text={p.text} tight>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${MEASURE_VB.w} ${MEASURE_VB.h}`}
          className="w-full max-w-[560px] mx-auto select-none"
          style={{ touchAction: step === 'align' ? 'none' : 'auto' }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          data-testid="measure-svg"
        >
          <path d={arcPath(V, 30, p.from, p.open)} fill="none" stroke="var(--c-brand)" strokeWidth={2.4} />
          <text x={at(V, p.from + p.open / 2, 46).x} y={at(V, p.from + p.open / 2, 46).y} textAnchor="middle" dominantBaseline="central" fontSize={17} fontWeight={800} fill="var(--c-brand)" stroke="var(--c-surface)" strokeWidth={4} paintOrder="stroke">あ</text>
          {step !== 'center' && <ProtractorSvg cx={V.x} cy={V.y} theta={theta} highlight={step === 'read' ? scale : null} testId="protractor" />}
          <line x1={V.x} y1={V.y} x2={g.a.x} y2={g.a.y} stroke="var(--c-content)" strokeWidth={2.4} strokeLinecap="round" />
          <line x1={V.x} y1={V.y} x2={g.b.x} y2={g.b.y} stroke="var(--c-content)" strokeWidth={2.4} strokeLinecap="round" />
          {step === 'center' && (
            <>
              {([['v', V], ['a', g.a], ['b', g.b]] as const).map(([id, pt]) => (
                <g key={id} data-testid={`cand-${id}`} onClick={() => pickCenter(id)} style={{ cursor: 'pointer' }}>
                  <circle cx={pt.x} cy={pt.y} r={24} fill="transparent" />
                  <circle cx={pt.x} cy={pt.y} r={9} fill={badCenter.includes(id) ? 'var(--c-muted)' : 'var(--c-brand)'} fillOpacity={0.85} stroke="var(--c-surface)" strokeWidth={2} />
                </g>
              ))}
            </>
          )}
        </svg>
      </QuestionCard>

      {core.stage === 'answer' && <p className="text-center font-black text-content" data-testid="step-text">{STEP_TEXT[step]}</p>}
      {core.messages}

      {core.stage === 'answer' && step === 'align' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {R('rot-m15', '⟳ 15°', -15)}{R('rot-m5', '⟳ 5°', -5)}{R('rot-p5', '⟲ 5°', 5)}{R('rot-p15', '⟲ 15°', 15)}
            <button data-testid="rot-flip" onClick={() => rot(180)} className="min-h-[48px] px-3 rounded-2xl border-2 border-line bg-surface text-content font-black active:scale-95">はんたいに</button>
          </div>
          <Button className="w-full min-h-[56px] text-xl" data-testid="align-ok" onClick={confirmAlign}>あわせた</Button>
        </div>
      )}

      {core.stage === 'answer' && step === 'scale' && (
        <div className="grid grid-cols-2 gap-3" data-testid="scale-choices">
          {(['inner', 'outer'] as const).map((s) => (
            <button key={s} data-testid={`scale-${s}`} disabled={badScale.includes(s)} onClick={() => pickScale(s)}
              className={`min-h-[56px] rounded-2xl border-2 text-lg font-black ${badScale.includes(s) ? 'bg-amber-50 border-amber-300 text-amber-500' : 'bg-surface border-line text-content hover:border-brand'}`}>
              {s === 'inner' ? '内がわの 目もり' : '外がわの 目もり'}
            </button>
          ))}
        </div>
      )}

      {core.stage === 'answer' && step === 'read' && <NumberEntry onSubmit={submit} unit="°" accentText="text-brand" />}

      {core.result}
    </RoundFrame>
  );
};
