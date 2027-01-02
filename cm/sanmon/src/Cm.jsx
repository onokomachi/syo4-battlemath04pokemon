import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame, interpolate, delayRender, continueRender } from 'remotion';
import { SHOTS, CAPTIONS, FLASHES, F } from './timeline.js';

const FONT = "'Zen Kaku Gothic New', sans-serif";
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const pad = (n) => String(n).padStart(4, '0');

const ease = (t) => t * t * (3 - 2 * t);
// キーフレームの あいだを なめらかに つなぐ
const camera = (keys, p) => {
  const k = keys.map((v, i) => ({ ...v, at: v.at ?? i / Math.max(1, keys.length - 1) }));
  let i = 0;
  while (i < k.length - 2 && p > k[i + 1].at) i++;
  const a = k[i], b = k[i + 1] ?? a;
  const raw = b.at > a.at ? Math.min(1, Math.max(0, (p - a.at) / (b.at - a.at))) : 0;
  const t = k.length > 2 ? ease(raw) : raw;
  const s = a.s + (b.s - a.s) * t;
  const inside = (v) => Math.min(1 - 0.5 / s, Math.max(0.5 / s, v)); // 黒い はしを 見せない
  return { s, x: inside(a.x + (b.x - a.x) * t), y: inside(a.y + (b.y - a.y) * t) };
};

// 伝説・幻の 影：真っ黒の 形だけを、青むらさきの 背景と うすい 逆光で
const Silhouettes = ({ ids, p }) => (
  <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 55%, #2a1f55 0%, #12102b 60%, #07060f 100%)' }}>
    {ids.map((id, i) => {
      const cx = i === 0 ? 500 : 1420;
      return (
        <div key={id} style={{ position: 'absolute', left: cx - 480, top: 540 - 480, width: 960, height: 960, transform: `scale(${1 + 0.07 * p})` }}>
          <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 50% 45%, rgba(132,104,230,0.62) 0%, rgba(100,80,190,0.28) 34%, transparent 62%)' }} />
          <Img src={staticFile(`sil/${id}.png`)} style={{ position: 'absolute', left: 30, top: 30, width: 900, height: 900, filter: 'drop-shadow(0 0 14px rgba(176,146,255,0.75))' }} />
        </div>
      );
    })}
  </AbsoluteFill>
);

const Shot = ({ shot, dur }) => {
  const f = useCurrentFrame();
  const p = dur > 1 ? f / (dur - 1) : 0;
  if (shot.sil) return <Silhouettes ids={shot.sil} p={p} />;
  const src = shot.still
    ? staticFile(`stills/${shot.still}.jpg`)
    : staticFile(`${shot.seq}/${pad((shot.offset || 0) + (shot.hold ? 0 : f))}.jpg`);
  const { s, x, y } = camera(shot.cam || [{ s: 1, x: 0.5, y: 0.5 }, { s: 1.04, x: 0.5, y: 0.5 }], p);
  return (
    <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
      <Img src={src} style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: 1080, transformOrigin: '0 0', transform: `translate(${(0.5 - x * s) * 1920}px, ${(0.5 - y * s) * 1080}px) scale(${s})` }} />
    </AbsoluteFill>
  );
};

const Caption = ({ c, dur }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 7, dur - 6, dur], [0, 1, 1, 0], clamp);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, transparent 72%, rgba(0,0,0,0.55) 85%, rgba(0,0,0,0.82) 100%)' }} />
      <div style={{
        position: 'absolute', left: 0, right: 0, bottom: 40, textAlign: 'center', color: '#fff',
        fontFamily: FONT, fontWeight: 900, fontSize: 70, letterSpacing: '0.04em', lineHeight: 1.25,
        textShadow: '0 3px 6px rgba(0,0,0,0.75), 0 0 28px rgba(0,0,0,0.55)',
      }}>{c.text}</div>
    </AbsoluteFill>
  );
};

const Flash = ({ strength }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ backgroundColor: '#fff', opacity: interpolate(f, [0, 6], [strength, 0], clamp) }} />;
};

export const Cm = () => {
  const [handle] = useState(() => delayRender('font'));
  useEffect(() => { document.fonts.load("900 68px 'Zen Kaku Gothic New'", CAPTIONS.map((c) => c.text).join('')).then(() => continueRender(handle)); }, [handle]);
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {SHOTS.map((shot, i) => (
        <Sequence key={i} from={F(shot.from)} durationInFrames={F(shot.to) - F(shot.from)}>
          <Shot shot={shot} dur={F(shot.to) - F(shot.from)} />
        </Sequence>
      ))}
      {FLASHES.map(([t, s], i) => (
        <Sequence key={'f' + i} from={F(t)} durationInFrames={7}><Flash strength={s} /></Sequence>
      ))}
      {CAPTIONS.map((c, i) => (
        <Sequence key={'c' + i} from={F(c.from)} durationInFrames={F(c.to) - F(c.from)}>
          <Caption c={c} dur={F(c.to) - F(c.from)} />
        </Sequence>
      ))}
      <AbsoluteFill style={{ backgroundColor: '#000', opacity: interpolate(frame, [0, 8], [0.6, 0], clamp) }} />
      {/* 曲は 切らずに ぜんぶ。終わりの 0.6秒だけ 小さくする */}
      <Audio src={staticFile('bgm.wav')} volume={(f) => interpolate(f, [1422, 1439], [1, 0], clamp)} />
    </AbsoluteFill>
  );
};
