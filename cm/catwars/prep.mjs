// 録画いがいの 素材を 作る：ゲームの絵の 写し・オープニング動画の コマ・伝説の 黒い影（画素も 確かめる）
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { FRAMES } from './lib.mjs';

const GAME = process.env.CM_GAME || '/home/user/onokomachi/battlemath04catwars';
const VIDEO = process.env.CM_VIDEO || '/home/user/learning-media/public/videos/catwars/opening2.mp4';
const A = path.join(GAME, 'public', 'assets');
const dir = (n) => { const d = path.join(FRAMES, n); fs.mkdirSync(d, { recursive: true }); return d; };
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);

const art = dir('art');
fs.copyFileSync(path.join(A, 'title/title-catwars.webp'), path.join(art, 'title.webp'));
fs.copyFileSync(path.join(A, 'bg/bg-home.webp'), path.join(art, 'moon.webp'));
for (const c of ['melee', 'ranged', 'tank', 'magic', 'speed']) fs.copyFileSync(path.join(A, `sprites/pop/chars/${c}-2.webp`), path.join(art, c + '.webp'));
for (const [name, ss] of [['op_orange', 2.05], ['op_green', 9.35]]) {
  ff('-ss', String(ss), '-i', VIDEO, '-t', '0.98', '-vf', 'fps=30,scale=1920:1080:flags=lanczos', '-q:v', '2', '-start_number', '0', path.join(dir(name), '%04d.jpg'));
}
const sil = dir('sil');
for (const id of ['luna', 'comet', 'nova', 'aurora', 'blackhole', 'galaxia']) {
  const out = path.join(sil, id + '.png');
  ff('-i', path.join(A, `sprites/pop/legends/legend-${id}.webp`), '-vf', "format=rgba,scale=720:-1:flags=bicubic,lutrgb=r=0:g=0:b=0:a='if(gt(val,96),255,0)'", out);
  const px = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', out, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 28 }).stdout;
  let bad = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i] || px[i + 1] || px[i + 2] || (px[i + 3] !== 0 && px[i + 3] !== 255)) bad++;
  if (bad) throw new Error(`${id}: 黒でない 画素が ${bad}`);
  console.log(id, '黒だけ OK');
}
