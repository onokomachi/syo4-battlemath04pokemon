import React from 'react';
import { registerRoot, Composition } from 'remotion';
import { Cm } from './Cm.jsx';
import cues from '../cues.json';
import '@fontsource/zen-kaku-gothic-new/900.css';

registerRoot(() => <Composition id="cm2" component={Cm} durationInFrames={cues.frames} fps={cues.fps} width={1920} height={1080} />);
