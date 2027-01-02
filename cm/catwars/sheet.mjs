// 1秒ごと（0.5, 1.5 … 45.5秒）の 静止画と、4列の 一覧を つくる。 node sheet.mjs [動画] [出力フォルダ]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { HERE } from './lib.mjs';

const OUT = path.resolve(process.argv[3] || path.join(HERE, '..', 'out'));
const video = path.resolve(process.argv[2] || path.join(OUT, 'cm2_catwars.mp4'));
const stills = path.join(OUT, 'stills');
const cells = path.join(OUT, '.cells');
for (const d of [stills, cells]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
for (let i = 0; i < 46; i++) {
  const n = String(i).padStart(2, '0');
  const still = path.join(stills, n + '.jpg');
  for (let q = 4; ; q += 2) {
    ff('-ss', String(i + 0.5), '-i', video, '-frames:v', '1', '-vf', 'scale=640:360', '-q:v', String(q), still);
    if (fs.statSync(still).size <= 60000 || q > 20) break;
  }
  ff('-i', still, '-vf', `scale=400:225,pad=400:254:0:28:color=0x111111,drawtext=text='${i}.5s':x=8:y=5:fontsize=20:fontcolor=white`, '-q:v', '2', path.join(cells, n + '.jpg'));
}
for (let s = 0; s < 4; s++) {
  ff('-start_number', String(s * 12), '-i', path.join(cells, '%02d.jpg'), '-vf', 'tile=4x3:nb_frames=12', '-frames:v', '1', '-q:v', '3', path.join(OUT, `sheet_${s + 1}.jpg`));
}
fs.rmSync(cells, { recursive: true, force: true });
console.log('OK');
