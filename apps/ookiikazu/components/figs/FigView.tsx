// このファイルは単元アプリ syo4-ookiikazunosikumi の src/components/figs/FigView.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
import React from 'react';
import type { Fig } from '../../lib/problems';
import { FigTable } from './PlaceTable';
import { NumberLine } from './NumberLine';

export const FigView: React.FC<{ fig: Fig }> = ({ fig }) => {
  if (fig.t === 'line') return <NumberLine left={fig.left} tick={fig.tick} labelAt={fig.labelAt} arrow={fig.arrow} />;
  return <FigTable fig={fig} />;
};
