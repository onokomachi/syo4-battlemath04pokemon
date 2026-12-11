// このファイルは単元アプリ syo4-oresenngurafutohyou の src/components/rounds/PlotRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 折れ線グラフを「かく」解答画面（kaku-dots / line / full / use）。
 * 目もりを えらぶ → 方眼に 点を うつ → 左から 線で むすぶ → 題と 単位を えらぶ（→ 読みとり）。
 * 点は 方眼の 交点だけが 正解（1目もり ずれたら まちがい）。数を 打ちこむ 方法には しない。
 * 計算が 重く ないので けいさんらんは 出さない（目もりを 数える 操作が 中心）。
 */
import React, { useState } from 'react';
import { RoundFrame, QuestionCard, useRoundCore, type RoundCommon } from './core';
import { GraphSvg } from '../figs/GraphSvg';
import { FigView } from '../figs/FigView';
import { MISS } from '../../lib/missTypes';
import { checkDots, dotDiag, type PlotProblem, type PlotStage } from '../../lib/problemsSpecial';
import { fmt } from '../../lib/rand';

const STAGE_NAME: Record<PlotStage, string> = { scale: '目もり', dots: '点', line: '線', title: '題・単位', ask: '読みとり' };

const ChoiceButtons: React.FC<{ items: string[]; wrong: number[]; onPick: (i: number) => void; testid: string }> = ({ items, wrong, onPick, testid }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid={testid}>
    {items.map((c, i) => {
      const bad = wrong.includes(i);
      return (
        <button key={i} disabled={bad} onClick={() => onPick(i)}
          className={`min-h-[56px] px-4 py-3 rounded-2xl border-2 text-base md:text-lg font-black transition-all active:scale-[0.98] break-all ${bad ? 'bg-amber-50 border-amber-300 text-amber-500' : 'bg-surface border-line text-content hover:border-brand'}`}>
          {c}
        </button>
      );
    })}
  </div>
);

export const PlotRound: React.FC<RoundCommon & { p: PlotProblem }> = ({ p, ...o }) => {
  const core = useRoundCore(p.level, p.hints, p.explain, o);
  const n = p.s.ks.length;
  const [si, setSi] = useState(0);
  const stage: PlotStage | 'done' = core.stage === 'done' ? 'done' : p.stages[si]!;
  const [wrongScale, setWrongScale] = useState<number[]>([]);
  const [placed, setPlaced] = useState<(number | null)[]>(() => Array.from({ length: n }, () => null));
  const [judges, setJudges] = useState<string[]>([]);
  const [linked, setLinked] = useState(0);
  const [titleOk, setTitleOk] = useState(false);
  const [unitOk, setUnitOk] = useState(false);
  const [wrongTitle, setWrongTitle] = useState<number[]>([]);
  const [wrongUnit, setWrongUnit] = useState<number[]>([]);
  const [wrongAsk, setWrongAsk] = useState<number[]>([]);
  const [note, setNote] = useState<string | null>(null);

  const label = `${p.s.spec.title}を かく`;
  const advance = () => {
    setNote(null);
    if (si + 1 >= p.stages.length) { core.finish(label); return; }
    setSi(si + 1);
  };

  const pickScale = (i: number) => {
    const op = p.scaleOpts[i]!;
    if (op.ok) { core.clearMessages(); advance(); }
    else { setWrongScale((w) => [...w, i]); core.fail(op.diag ?? null, op.text); }
  };

  const onCell = (col: number, row: number) => {
    if (stage !== 'dots') return;
    setNote(null);
    setPlaced((pl) => pl.map((v, i) => (i === col ? (v === row ? null : row) : v)));
    setJudges((j) => j.map((x, i) => (i === col ? '' : x)));
  };
  const checkAll = () => {
    const js = checkDots(p.s.ks, placed);
    if (js.includes('none')) { setNote('まだ 点を うって いない ところが あるよ。ぜんぶの 点を うってから チェックしよう。'); return; }
    setJudges(js);
    if (js.every((j) => j === 'ok')) { core.clearMessages(); advance(); }
    else core.fail(dotDiag(js), js.map((j, i) => (j === 'ok' ? '' : `${i + 1}:${placed[i]}`)).filter(Boolean).join(','));
  };

  const onPoint = (i: number) => {
    if (stage !== 'line') return;
    if (i < linked) return;
    if (i === linked) {
      const nl = linked + 1;
      setLinked(nl);
      core.clearMessages();
      if (nl === n) setTimeout(advance, 0);
    } else {
      core.fail({ type: MISS.lineOrder, msg: '点は 左から じゅんに むすぶよ。つぎは ひかっている（○の ついた）点を タップしよう。' }, `${i}`);
    }
  };

  const pickTitle = (i: number) => {
    if (p.titleOpts[i]!.ok) {
      setTitleOk(true); core.clearMessages();
      if (unitOk) advance();
    } else { setWrongTitle((w) => [...w, i]); core.fail({ type: MISS.titleWrong, msg: 'たてのじくの ことばと 横の じくの ことばが 両方 入って いる 題を えらぼう。' }, p.titleOpts[i]!.text); }
  };
  const pickUnit = (i: number) => {
    if (p.unitOpts[i]!.ok) {
      setUnitOk(true); core.clearMessages();
      if (titleOk) advance();
    } else { setWrongUnit((w) => [...w, i]); core.fail({ type: MISS.unitWrong, msg: `「${p.s.spec.yName}」を はかる とき、${p.unitOpts[i]!.text} は つかうかな。` }, p.unitOpts[i]!.text); }
  };
  const pickAsk = (i: number) => {
    const a = p.ask!;
    if (i === a.answerIndex) { core.clearMessages(); advance(); }
    else { setWrongAsk((w) => [...w, i]); core.fail(a.diags[i] ?? null, a.choices[i]); }
  };

  const full = p.level === 'kaku-full';
  const hideTitle = full && !titleOk;
  const hideUnit = full && !unitOk;
  const dataFig = {
    t: 'data' as const, xs: p.s.xt, xName: p.s.spec.xName, yName: p.s.spec.yName,
    ys: p.s.vals.map(fmt), unit: full ? '' : p.s.spec.unit,
  };
  const showGraph = stage === 'dots' || stage === 'line' || stage === 'title' || stage === 'ask' || stage === 'done';
  const pv = stage === 'dots'
    ? { stage: 'dots' as const, placed, judges, onCell, linked: 0 }
    : stage === 'line'
      ? { stage: 'line' as const, placed: p.s.ks, linked, onPoint }
      : { stage: 'done' as const, placed: p.s.ks, linked: n };

  return (
    <RoundFrame>
      <QuestionCard text={p.text}>
        <FigView fig={dataFig} />
        <div className="flex justify-center gap-1.5 flex-wrap mt-3" data-testid="plot-steps">
          {p.stages.map((st, i) => (
            <span key={st} className={`px-2.5 py-1 rounded-full text-xs font-black ${stage === 'done' || i < si ? 'bg-emerald-100 text-emerald-700' : i === si ? 'bg-brand text-on-brand' : 'bg-surface-3 text-muted'}`}>
              {i + 1} {STAGE_NAME[st]}
            </span>
          ))}
        </div>
      </QuestionCard>

      {stage === 'scale' && (
        <div className="space-y-3" data-testid="scale-stage">
          <p className="font-black text-content text-center">どの 目もりに すると、ぜんぶの 数が かけますか。</p>
          <ChoiceButtons items={p.scaleOpts.map((s) => s.text)} wrong={wrongScale} onPick={pickScale} testid="scale-opts" />
        </div>
      )}

      {showGraph && (
        <div className="bg-surface border border-line rounded-[28px] shadow p-3 flex flex-col items-center gap-3">
          <GraphSvg
            fig={{ s: p.s, hide: { title: hideTitle, yUnit: hideUnit } }}
            plot={pv}
          />
          {stage === 'dots' && (
            <div className="flex flex-col items-center gap-2 w-full">
              <p className="text-sm font-bold text-muted text-center">表の とおりに、方眼を タップして 点を うとう。もう一度 タップすると けせるよ。</p>
              {note && <p className="text-sm font-black text-amber-700 text-center" data-testid="plot-note">{note}</p>}
              <div className="flex gap-3 w-full max-w-sm">
                <button onClick={() => { setPlaced(Array.from({ length: n }, () => null)); setJudges([]); setNote(null); }} className="flex-1 min-h-[52px] rounded-2xl border-2 border-line font-black text-muted hover:text-content">ぜんぶ けす</button>
                <button onClick={checkAll} className="flex-[2] min-h-[52px] rounded-2xl bg-brand text-on-brand font-black text-lg shadow-lg active:scale-95" data-testid="plot-check">チェック</button>
              </div>
            </div>
          )}
          {stage === 'line' && <p className="text-sm font-bold text-muted text-center" data-testid="line-note">左の 点から じゅんに タップして、線で むすぼう。（のこり {Math.max(0, n - linked)}こ）</p>}
        </div>
      )}

      {stage === 'title' && (
        <div className="space-y-4" data-testid="title-stage">
          <div>
            <p className="font-black text-content mb-2">① グラフの 題は どれ？{titleOk && ' ✓'}</p>
            {!titleOk && <ChoiceButtons items={p.titleOpts.map((t) => t.text)} wrong={wrongTitle} onPick={pickTitle} testid="title-opts" />}
          </div>
          <div>
            <p className="font-black text-content mb-2">② たてのじくの（　）に 入る 単位は？{unitOk && ' ✓'}</p>
            {!unitOk && <ChoiceButtons items={p.unitOpts.map((t) => t.text)} wrong={wrongUnit} onPick={pickUnit} testid="unit-opts" />}
          </div>
        </div>
      )}

      {stage === 'ask' && p.ask && (
        <div className="space-y-3" data-testid="ask-stage">
          <p className="font-black text-content text-center">{p.ask.text}</p>
          <ChoiceButtons items={p.ask.choices} wrong={wrongAsk} onPick={pickAsk} testid="ask-opts" />
        </div>
      )}

      {core.messages}
      {core.result}
    </RoundFrame>
  );
};
