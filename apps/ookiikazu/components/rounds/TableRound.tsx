// このファイルは単元アプリ syo4-ookiikazunosikumi の src/components/rounds/TableRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 位取り表に 数字を 書く（漢字まじりの 数 → ますに 数字）。読まない 位にも 0を 書く。
 */
import React, { useState } from 'react';
import { RoundFrame, QuestionCard, useRoundCore, type RoundCommon } from './core';
import { PlaceTable } from '../figs/PlaceTable';
import { Keypad } from '../shared/Keypad';
import { checkTable, type TableProblem } from '../../lib/problemsSpecial';

export const TableRound: React.FC<RoundCommon & { p: TableProblem }> = ({ p, ...o }) => {
  const core = useRoundCore(p.level, p.hints, p.explain, o);
  const cols = p.groups * 4;
  const [cells, setCells] = useState<string[]>(() => Array(cols).fill(''));
  const [sel, setSel] = useState(0);
  const [wrong, setWrong] = useState<boolean[]>(() => Array(cols).fill(false));

  const setAt = (i: number, v: string) => {
    setCells((c) => c.map((x, k) => (k === i ? v : x)));
    setWrong((w) => w.map((x, k) => (k === i ? false : x)));
  };
  const input = (d: string) => { setAt(sel, d); setSel((s) => Math.min(cols - 1, s + 1)); };
  const back = () => {
    if (cells[sel] !== '') { setAt(sel, ''); return; }
    const prev = Math.max(0, sel - 1);
    setAt(prev, ''); setSel(prev);
  };
  const submit = () => {
    const d = checkTable(p, cells);
    if (d === null) { core.finish(`${p.reading}→${p.answer}`); return; }
    // 0の 位が あいている ますを 赤く
    const first = cells.findIndex((c) => c !== '');
    setWrong(cells.map((c, i) => first >= 0 && i > first && c === ''));
    core.fail(d, cells.join('') || undefined);
  };
  const filled = cells.some((c) => c !== '');

  return (
    <RoundFrame>
      <QuestionCard text="つぎの 数を 位取り表に 数字で 書こう。読まない 位には 0を 書くよ。" big={p.reading} />
      {core.messages}
      {core.stage === 'answer' && (
        <>
          <PlaceTable input groups={p.groups} rows={[cells]} selected={[0, sel]} wrong={[wrong]} onCell={(_, c) => setSel(c)} />
          <p className="text-center text-sm font-bold text-muted">ますを タップして、数字を 入れよう。入れたら 右の ますへ すすむよ。</p>
          <Keypad onInput={input} onBackspace={back} onSubmit={submit} submitLabel="チェック" submitEnabled={filled} />
        </>
      )}
      {core.stage === 'done' && <PlaceTable groups={p.groups} rows={[cells]} />}
      {core.result}
    </RoundFrame>
  );
};
