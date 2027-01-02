// Remotion で 組み立てて 書き出す。 node render.mjs [出力先]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { HERE, FRAMES } from './lib.mjs';

const BGM = process.env.CM_BGM || path.join(HERE, '..', '..', 'bgm_cm2.wav');
const OUT = path.resolve(process.argv[2] || path.join(HERE, '..', 'out', 'cm2_catwars.mp4'));
const browserExecutable = process.env.CM_CHROME || '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
fs.copyFileSync(BGM, path.join(FRAMES, 'bgm.wav'));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const serveUrl = await bundle({ entryPoint: path.join(HERE, 'src', 'index.jsx'), publicDir: FRAMES });
const composition = await selectComposition({ serveUrl, id: 'cm2', browserExecutable });
await renderMedia({ serveUrl, composition, codec: 'h264', crf: 18, pixelFormat: 'yuv420p', audioCodec: 'aac', audioBitrate: '192k', imageFormat: 'jpeg', jpegQuality: 95, colorSpace: 'bt709', concurrency: 4, outputLocation: OUT, browserExecutable });
// 30MB を こえたら 映像だけ crf を 上げて 詰め直す（音は そのまま）
if (fs.statSync(OUT).size > 30e6) {
  const master = OUT.replace(/\.mp4$/, '_master.mp4');
  fs.renameSync(OUT, master);
  for (let crf = 19; ; crf++) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', master, '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'copy', '-movflags', '+faststart', OUT]);
    if (fs.statSync(OUT).size <= 30e6 || crf >= 28) { console.log('crf', crf); break; }
  }
  fs.rmSync(master);
}
console.log('OK', OUT, fs.statSync(OUT).size);
