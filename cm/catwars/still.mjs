// 指定した 秒の 1コマだけ 書き出す。 node still.mjs 1.0 3.5 ...
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { HERE, FRAMES } from './lib.mjs';
const browserExecutable = process.env.CM_CHROME || '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const serveUrl = await bundle({ entryPoint: path.join(HERE, 'src', 'index.jsx'), publicDir: FRAMES });
const composition = await selectComposition({ serveUrl, id: 'cm2', browserExecutable });
for (const t of process.argv.slice(2)) await renderStill({ serveUrl, composition, frame: Math.round(Number(t) * 30), output: path.join(HERE, '..', 'probe', `st_${t}.jpg`), imageFormat: 'jpeg', browserExecutable, scale: 0.5 });
console.log('OK');
