// Remotion で 組み立てて 書き出す。 node render.mjs [出力先]
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { HERE, FRAMES } from './lib.mjs';

const BGM = process.env.CM_BGM || path.join(HERE, '..', '..', 'bgm_cm1.wav');
const OUT = path.resolve(process.argv[2] || path.join(HERE, '..', 'out', 'cm1_sanmon.mp4'));
const browserExecutable = process.env.CM_CHROME || '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
fs.copyFileSync(BGM, path.join(FRAMES, 'bgm.wav'));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const serveUrl = await bundle({ entryPoint: path.join(HERE, 'src', 'index.jsx'), publicDir: FRAMES });
const composition = await selectComposition({ serveUrl, id: 'cm1', browserExecutable });
await renderMedia({ serveUrl, composition, codec: 'h264', crf: 18, pixelFormat: 'yuv420p', audioCodec: 'aac', audioBitrate: '192k', imageFormat: 'jpeg', jpegQuality: 95, colorSpace: 'bt709', concurrency: 3, outputLocation: OUT, browserExecutable });
console.log('OK', OUT);
