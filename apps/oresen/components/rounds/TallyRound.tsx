// このファイルは単元アプリ syo4-oresenngurafutohyou の src/components/rounds/TallyRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * カードを 1まいずつ 表の ますに 数える（正の字）→ たて・横・ぜんぶの 合計 → 読みとり（hyou-tally）。
 * 二重に 数える・数えもらしを しない 手順を 体験する。合計は 数を 入れる（かるい たし算だけ なので けいさんらんは 出さない）。
 */
import React, { useState } from 'react';
import { RoundFrame, QuestionCard, useRoundCore, type RoundCommon } from './core';
import { TableFig, SeishaMark } from '../figs/TableFig';
import { NumberEntry } from '../shared/NumberEntry';
import { tallyTapDiag, tallyTotalDiag, type TallyProblem } from '../../lib/problemsSpecial';

type Kind = 'row' | 'col' | 'grand';
const key = (k: Kind, i: number) => `${k}-${i}`;

export const TallyRound: React.FC<RoundCommon & { p: TallyProblem }> = ({ p, ...o }) => {
  const core = useRoundCore(p.level, p.hints, p.explain, o);
  const t = p.table;
  const [phase, setPhase] = useState<'tally' | 'totals' | 'ask'>('tally');
  const [counts, setCounts] = useState<number[][]>(() => t.cells.map((r) => r.map(() => 0)));
  const [idx, setIdx] = useState(0);
  const [filled, setFilled] = useState<Record<string, number>>({});
  const [active, setActive] = useState<string>(key('row', 0));
  const [wrongAsk, setWrongAsk] = useState<number[]>([]);
  const card = p.cards[idx];

  const slots: string[] = [...t.rowNames.map((_, i) => key('row', i)), ...t.colNames.map((_, i) => key('col', i)), key('grand', 0)];

  const tapCell = (r: number, c: number) => {
    if (phase !== 'tally' || !card) return;
    const d = tallyTapDiag(card, r, c);
    if (d) { core.fail(d, `${r}-${c}`); return; }
    core.clearMessages();
    setCounts((m) => m.map((row, ri) => row.map((v, ci) => (ri === r && ci === c ? v + 1 : v))));
    if (idx + 1 >= p.cards.length) setPhase('totals');
    setIdx(idx + 1);
  };

  const submitTotal = (s: string) => {
    const [kind, ii] = active.split('-') as [Kind, string];
    const i = Number(ii);
    const v = Number(s);
    const d = tallyTotalDiag({ ...t, cells: counts }, kind, i, v);
    if (d) { core.fail(d, s); return; }
    core.clearMessages();
    const nf = { ...filled, [active]: v };
    setFilled(nf);
    const nextSlot = slots.find((k) => nf[k] === undefined);
    if (nextSlot) setActive(nextSlot); else setPhase('ask');
  };

  const pickAsk = (i: number) => {
    if (i === p.ask.answerIndex) core.finish(`${t.title}を 数えて まとめる`);
    else { setWrongAsk((w) => [...w, i]); core.fail(p.ask.diags[i] ?? null, p.ask.choices[i]); }
  };

  const showNumbers = phase !== 'tally';
  return (
    <RoundFrame>
      <QuestionCard text={phase === 'tally' ? `カードを 1まいずつ、表の 合う ますに 数えましょう。（「${t.colTitle}」と「${t.rowTitle}」が 交わる ます）` : phase === 'totals' ? '数えおわりました。たて・横の 合計を 入れましょう。' : p.ask.text}>
        {phase === 'tally' && card && (
          <div className="mb-3 inline-flex items-center gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 px-5 py-3 text-amber-900" data-testid="tally-card">
            <span className="text-xs font-black">カード {idx + 1}/{p.cards.length}</span>
            <span className="font-black text-lg">{t.colTitle}：<b>{t.colNames[card.c]}</b></span>
            <span className="font-black text-lg">{t.rowTitle}：<b>{t.rowNames[card.r]}</b></span>
          </div>
        )}
        <TableFig
          d={t}
          showTotals={phase !== 'tally'}
          cell={(r, c) => (showNumbers ? counts[r]![c]! : counts[r]![c]! > 0 ? <SeishaMark count={counts[r]![c]!} size={30} /> : <span className="text-faint">　</span>)}
          onCell={phase === 'tally' ? tapCell : undefined}
          onTotal={phase === 'totals' ? (k, i) => setActive(key(k, i)) : undefined}
          total={(k, i) => {
            const kk = key(k, i);
            if (filled[kk] !== undefined) return filled[kk];
            return <span className={kk === active && phase === 'totals' ? 'text-brand underline' : 'text-faint'}>？</span>;
          }}
        />
        {phase === 'tally' && <p className="text-xs font-bold text-muted mt-2">のこり {p.cards.length - idx} まい。ますを タップすると 1本 ふえるよ。</p>}
      </QuestionCard>

      {phase === 'totals' && (
        <div data-testid="totals-stage" className="space-y-2">
          <p className="text-center font-black text-content">いま 入れる ところ：{active.startsWith('row') ? `${t.rowNames[Number(active.split('-')[1])]}の 横の 合計` : active.startsWith('col') ? `${t.colNames[Number(active.split('-')[1])]}の たての 合計` : 'ぜんぶの 合計'}</p>
          <NumberEntry key={active} onSubmit={submitTotal} unit={t.unit} accentText="text-brand" />
        </div>
      )}

      {phase === 'ask' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="ask-opts">
          {p.ask.choices.map((c, i) => (
            <button key={i} disabled={wrongAsk.includes(i)} onClick={() => pickAsk(i)}
              className={`min-h-[56px] px-4 py-3 rounded-2xl border-2 text-base md:text-lg font-black active:scale-[0.98] break-all ${wrongAsk.includes(i) ? 'bg-amber-50 border-amber-300 text-amber-500' : 'bg-surface border-line text-content hover:border-brand'}`}>{c}</button>
          ))}
        </div>
      )}

      {core.messages}
      {core.result}
    </RoundFrame>
  );
};
