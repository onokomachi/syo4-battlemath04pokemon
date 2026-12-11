// このファイルは単元アプリ syo4-oresenngurafutohyou の src/components/shared/NumberEntry.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 数を 入れる 共通パーツ（表示＋テンキー）。8けたまで。
 * 答えの うしろに 単位（度・cm・人 など）を 出せる。decimal で 小数点キー（体温など 0.1の 数）。
 */
import React, { useState } from 'react';
import { Keypad } from './Keypad';

interface Props {
  onSubmit: (value: string) => void;
  unit?: string;
  submitLabel?: string;
  accentText?: string;
  decimal?: boolean;
}

export const NumberEntry: React.FC<Props> = ({ onSubmit, unit, submitLabel = 'こたえる', accentText = 'text-content', decimal = false }) => {
  const [input, setInput] = useState('');
  const add = (d: string) => {
    if (d === '.') {
      if (input.includes('.')) return;
      setInput(input === '' ? '0.' : `${input}.`);
      return;
    }
    if (input === '' && d === '0') { setInput('0'); return; }
    if (input === '0') { setInput(d); return; }
    if (input.length >= 8) return;
    setInput(input + d);
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="min-h-[5rem] px-3 py-2 rounded-2xl bg-surface-2 border-2 border-line flex items-center justify-center gap-2 flex-wrap" aria-live="polite" data-testid="number-display">
        <span className={`text-4xl md:text-5xl font-black tabular-nums break-all text-center ${accentText}`}>
          {input ? input : <span className="text-faint">？</span>}
        </span>
        {unit && <span className="text-xl font-black text-muted">{unit}</span>}
      </div>
      <Keypad
        onInput={add}
        onBackspace={() => setInput(input.slice(0, -1))}
        onSubmit={() => { if (input !== '') { onSubmit(input); setInput(''); } }}
        submitLabel={submitLabel}
        submitEnabled={input !== '' && input !== '0.'}
        allowDecimal={decimal}
      />
    </div>
  );
};
