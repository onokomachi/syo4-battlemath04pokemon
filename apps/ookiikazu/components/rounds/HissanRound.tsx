// このファイルは単元アプリ syo4-ookiikazunosikumi の src/components/rounds/HissanRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 3けた×3けたの 筆算。ますに 数字を 入れる。
 * 十の位の かけ算は 1つ 左へ、百の位の かけ算は 2つ 左へ ずらして 書く（ずらす 場所は 自分で 決める）。
 * 1問の 中で 何度も 入力する 画面なので、まちがいの 回数では 打ち切らない。
 */
import React, { useState } from 'react';
import { ScratchPadToggle } from 'learning-app-kit/react';
import { RoundFrame, useRoundCore, type RoundCommon } from './core';
import { Keypad } from '../shared/Keypad';
import { checkHissan, HISSAN_COLS, hissanExpected, type HissanProblem } from '../../lib/problemsSpecial';

const ROW_LABELS = ['一の位の かけ算', '十の位の かけ算', '百の位の かけ算', '答え（たし算）'];
const emptyGrid = () => Array.from({ length: 4 }, () => Array<string>(HISSAN_COLS).fill(''));
const falseGrid = () => Array.from({ length: 4 }, () => Array<boolean>(HISSAN_COLS).fill(false));

export const HissanRound: React.FC<RoundCommon & { p: HissanProblem }> = ({ p, ...o }) => {
  const core = useRoundCore(p.level, p.hints, p.explain, o);
  const [cells, setCells] = useState<string[][]>(emptyGrid);
  const [wrong, setWrong] = useState<boolean[][]>(falseGrid);
  const [sel, setSel] = useState<[number, number]>([0, HISSAN_COLS - 1]);

  const put = (r: number, c: number, v: string) => {
    setCells((g) => g.map((row, ri) => (ri === r ? row.map((x, ci) => (ci === c ? v : x)) : row)));
    setWrong((g) => g.map((row, ri) => (ri === r ? row.map((x, ci) => (ci === c ? false : x)) : row)));
  };
  const input = (d: string) => { put(sel[0], sel[1], d); setSel(([r, c]) => [r, Math.max(0, c - 1)]); };
  const back = () => {
    const [r, c] = sel;
    if (cells[r]![c] !== '') { put(r, c, ''); return; }
    const nc = Math.min(HISSAN_COLS - 1, c + 1);
    put(r, nc, ''); setSel([r, nc]);
  };
  const submit = () => {
    const res = checkHissan(p, cells);
    if (res.diag === null) { core.finish(`${p.a}×${p.b}=${p.total}`); return; }
    setWrong(res.wrong.map((row, ri) => row.map((w, ci) => w && (cells[ri]![ci] !== '' || hissanExpected(p)[ri]![ci] !== ''))));
    core.fail(res.diag, cells.map((r) => r.join('') || '-').join('/'));
  };
  const any = cells.some((r) => r.some((c) => c !== ''));

  return (
    <RoundFrame>
      <div className="bg-surface border border-line rounded-[28px] shadow-xl p-6 text-center">
        <p className="text-lg font-black text-content mb-3">筆算で 計算しよう。ずらす 位置に 気をつけてね。</p>
        <div className="inline-block text-right text-3xl md:text-4xl font-black tabular-nums text-content" data-testid="hissan-expr">
          <div>{p.a}</div>
          <div className="border-b-4 border-content"><span className="mr-3 text-muted">×</span>{p.b}</div>
        </div>
      </div>

      {core.messages}
      {core.stage === 'answer' && <ScratchPadToggle ops={['×', '+', '-']} decimal={false} />}

      <div className="bg-surface border border-line rounded-3xl p-3 overflow-x-auto">
        <div className="mx-auto" style={{ minWidth: 300, maxWidth: 440 }}>
          {cells.map((row, r) => (
            <div key={r} className={`flex items-center gap-1 mb-1 ${r === 3 ? 'pt-2 mt-1 border-t-4 border-content' : ''}`}>
              <div className="w-20 shrink-0 text-[11px] leading-tight font-black text-muted text-right pr-1">{ROW_LABELS[r]}</div>
              <div className="flex-1 grid gap-1" style={{ gridTemplateColumns: `repeat(${HISSAN_COLS}, minmax(0, 1fr))` }}>
                {row.map((v, c) => {
                  const isSel = core.stage === 'answer' && sel[0] === r && sel[1] === c;
                  const tone = wrong[r]![c] ? 'bg-rose-100 border-rose-400 text-rose-600'
                    : isSel ? 'bg-brand/10 border-brand text-brand'
                      : 'bg-surface-2 border-line text-content';
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-label={`${ROW_LABELS[r]} ${c + 1}ます`}
                      onClick={() => core.stage === 'answer' && setSel([r, c])}
                      className={`h-12 min-w-[34px] rounded-lg border-2 text-xl font-black tabular-nums ${tone}`}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {core.stage === 'answer' && <Keypad onInput={input} onBackspace={back} onSubmit={submit} submitLabel="チェック" submitEnabled={any} />}
      {core.result}
    </RoundFrame>
  );
};
