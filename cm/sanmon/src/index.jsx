import React from 'react';
import { registerRoot, Composition } from 'remotion';
import { Cm } from './Cm.jsx';
import '@fontsource/zen-kaku-gothic-new/900.css';

registerRoot(() => <Composition id="cm1" component={Cm} durationInFrames={1440} fps={30} width={1920} height={1080} />);
