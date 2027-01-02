import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame, interpolate, delayRender, continueRender } from 'remotion';
import cues from '../cues.json';

const FPS = cues.fps;
const F = (t) => Math.round(t * FPS);
const FONT = "'Zen Kaku Gothic New', sans-serif";
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const pad = (n) => String(n).padStart(4, '0');
const out = (u) => 1 - (1 - u) * (1 - u);
const art = (n) => staticFile(`art/${n}.webp`);

// 録画した コマを 画面いっぱいに（寄りは 録るときに 済ませてある）。freeze：だんだん ゆっくりに して 止める
const Seq = ({ shot, dur }) => {
  const f = useCurrentFrame();
  let i = f;
  if (shot.freeze) {
    const { at, over } = shot.freeze;
    if (f > at) { const u = Math.min(1, (f - at) / over); i = Math.round(at + (over / 2) * out(u)); }
  }
  const s = interpolate(f, [0, dur - 1], [1, shot.zoom || 1.012], clamp);
  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: '#0b0720' }}>
      <Img src={staticFile(`${shot.seq}/${pad(i)}.jpg`)} style={{ width: 1920, height: 1080, transform: `scale(${s})`, filter: shot.freeze ? `saturate(${interpolate(f, [shot.freeze.at, shot.freeze.at + shot.freeze.over], [1, 0.45], clamp)}) brightness(${interpolate(f, [shot.freeze.at, shot.freeze.at + shot.freeze.over], [1, 0.82], clamp)})` : 'none' }} />
      {shot.vignette && <AbsoluteFill style={{ background: 'radial-gradient(ellipse 40% 66% at 50% 47%, rgba(5,3,18,0) 52%, rgba(5,3,18,0.6) 72%, rgba(5,3,18,0.96) 100%)' }} />}
    </AbsoluteFill>
  );
};

// 暗い中に ネコの目が 1つずつ（拍で）光る → 顔が 見える。タイトルの絵の 上半分（題名の 字は 下の 暗がりに かくす）
const CROP = { x: 190, y: 0, w: 920 };
const CATS = [
  { t: 0.48, glow: '#ffb347', eyes: [[248.5, 228], [278.5, 228]], r: 10 },
  { t: 0.96, glow: '#c99bff', eyes: [[411, 252], [448.5, 247]], r: 13 },
  { t: 1.44, glow: '#7dff9a', eyes: [[876, 176], [904, 176]], r: 9 },
  { t: 1.92, glow: '#ffe45c', eyes: [[1037.5, 239], [1074, 236]], r: 10 },
  { t: 2.40, glow: '#ffffff', eyes: [[617.5, 165], [654, 162.5]], r: 9.5 },
];
const Eyes = ({ dur }) => {
  const f = useCurrentFrame();
  const k = 1920 / CROP.w;
  const light = interpolate(f, [F(2.88), F(3.72)], [0.07, 0.95], clamp);
  const moon = interpolate(f, [F(2.4), F(3.72)], [0.1, 0.62], clamp);
  const s = interpolate(f, [0, dur - 1], [1, 1.06], clamp);
  const full = { position: 'absolute', left: 0, top: 0, width: 1280, height: 720 };
  const stage = { position: 'absolute', left: 0, top: 0, width: 1280, height: 720, transformOrigin: '0 0', transform: `scale(${k}) translate(${-CROP.x}px, ${-CROP.y}px)` };
  return (
    <AbsoluteFill style={{ backgroundColor: '#020106', overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `scale(${s})`, transformOrigin: '50% 35%' }}>
        {/* 下と すきまは 月面の 基地の絵（画面いっぱい） */}
        <Img src={art('moon')} style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: 1080, objectFit: 'cover', filter: `brightness(${moon})` }} />
        <div style={{ position: 'absolute', inset: 0, WebkitMaskImage: 'linear-gradient(180deg, #000 0, #000 625px, transparent 728px)' }}>
          <div style={stage}>
            <Img src={art('title')} style={{ ...full, filter: `brightness(${light})` }} />
          </div>
        </div>
        <div style={stage}>
          {CATS.map((c, i) => {
            const on = interpolate(f, [F(c.t), F(c.t) + 3], [0, 1], clamp);
            if (!on) return null;
            const flare = interpolate(f, [F(c.t), F(c.t) + 3, F(c.t) + 14], [0, 1.9, 1], clamp);
            return c.eyes.map(([x, y], j) => (
              <React.Fragment key={i + '-' + j}>
                <Img src={art('title')} style={{ ...full, opacity: on * interpolate(f, [F(2.88), F(3.72)], [1, 0], clamp), filter: 'brightness(1.35) saturate(1.2)', clipPath: `ellipse(${c.r}px ${c.r * 0.92}px at ${x}px ${y}px)` }} />
                <div style={{ position: 'absolute', left: x - c.r * 3, top: y - c.r * 3, width: c.r * 6, height: c.r * 6, borderRadius: '50%', mixBlendMode: 'screen', opacity: 0.75 * flare * interpolate(f, [F(2.88), F(3.72)], [1, 0], clamp), background: `radial-gradient(circle, ${c.glow}aa 0%, ${c.glow}44 30%, transparent 68%)` }} />
              </React.Fragment>
            ));
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// 月の 基地に ゲームの ネコの 絵が 1ぴきずつ 立ち上がる
const RISE = [['tank', 360, 520], ['ranged', 660, 500], ['melee', 960, 580], ['magic', 1260, 500], ['speed', 1560, 520]];
const ORDER = [2, 1, 3, 0, 4];
const Rise = ({ dur }) => {
  const f = useCurrentFrame();
  const s = interpolate(f, [0, dur - 1], [1.02, 1.1], clamp);
  return (
    <AbsoluteFill style={{ backgroundColor: '#06031a', overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `scale(${s})`, transformOrigin: '50% 60%' }}>
        <Img src={art('moon')} style={{ width: 1920, height: 1080, objectFit: 'cover', filter: `brightness(${interpolate(f, [0, 40], [0.32, 0.72], clamp)})` }} />
        {ORDER.map((idx, n) => {
          const [name, x, size] = RISE[idx];
          const u = interpolate(f, [n * 7.2, n * 7.2 + 10], [0, 1], clamp);
          const y = (1 - out(u)) * 170;
          return (
            <Img key={name} src={art(name)} style={{ position: 'absolute', left: x - size / 2, top: 930 - size, width: size, height: size, transformOrigin: '50% 100%', opacity: Math.min(1, u * 3), transform: `translateY(${y}px) scaleY(${0.72 + 0.28 * out(u)})`, filter: `brightness(${0.25 + 0.75 * u}) drop-shadow(0 0 26px rgba(140,220,255,0.55))` }} />
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// 伝説の 宇宙ネコ：真っ黒の 形だけ（画素で 黒を 確かめた 絵）。青むらさきの 逆光
const Sil = ({ ids, dur }) => {
  const f = useCurrentFrame();
  const s = interpolate(f, [0, dur - 1], [1, 1.08], clamp);
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 50%, #2a1f55 0%, #12102b 60%, #07060f 100%)' }}>
      {ids.map((id, i) => {
        const cx = [370, 960, 1550][i];
        return (
          <div key={id} style={{ position: 'absolute', left: cx - 310, top: 230, width: 620, height: 620, transform: `scale(${s})` }}>
            <div style={{ position: 'absolute', inset: -90, background: 'radial-gradient(circle at 50% 50%, rgba(140,112,240,0.66) 0%, rgba(100,80,190,0.3) 38%, transparent 66%)' }} />
            <Img src={staticFile(`sil/${id}.png`)} style={{ position: 'absolute', inset: 0, width: 620, height: 620, objectFit: 'contain', filter: 'drop-shadow(0 0 10px rgba(176,146,255,0.8))' }} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ゲームの 題名の 絵を そのまま（静止）
const Title = () => (
  <AbsoluteFill style={{ backgroundColor: '#000' }}><Img src={art('title')} style={{ width: 1920, height: 1080 }} /></AbsoluteFill>
);

const Caption = ({ c, dur }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 5, dur - 4, dur], [0, 1, 1, 0], clamp);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, transparent 74%, rgba(0,0,0,0.6) 87%, rgba(0,0,0,0.84) 100%)' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 38, textAlign: 'center', color: '#fff', fontFamily: FONT, fontWeight: 900, fontSize: 68, letterSpacing: '0.04em', lineHeight: 1.25, textShadow: '0 3px 6px rgba(0,0,0,0.75), 0 0 28px rgba(0,0,0,0.55)' }}>{c.text}</div>
    </AbsoluteFill>
  );
};

const Flash = ({ strength }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ backgroundColor: '#fff', opacity: interpolate(f, [0, 6], [strength, 0], clamp) }} />;
};

const Shot = ({ shot, dur }) => {
  if (shot.kind === 'eyes') return <Eyes dur={dur} />;
  if (shot.kind === 'rise') return <Rise dur={dur} />;
  if (shot.kind === 'sil') return <Sil ids={shot.ids} dur={dur} />;
  if (shot.kind === 'title') return <Title />;
  return <Seq shot={shot} dur={dur} />;
};

export const Cm = () => {
  const [handle] = useState(() => delayRender('font'));
  useEffect(() => { document.fonts.load("900 68px 'Zen Kaku Gothic New'", cues.captions.map((c) => c.text).join('') + cues.imageMark.text).then(() => continueRender(handle)); }, [handle]);
  const m = cues.imageMark;
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {cues.shots.map((shot, i) => (
        <Sequence key={i} from={F(shot.from)} durationInFrames={Math.min(cues.frames, F(shot.to)) - F(shot.from)}>
          <Shot shot={shot} dur={Math.min(cues.frames, F(shot.to)) - F(shot.from)} />
        </Sequence>
      ))}
      {cues.flashes.map(([t, s], i) => (<Sequence key={'f' + i} from={F(t)} durationInFrames={7}><Flash strength={s} /></Sequence>))}
      {cues.captions.map((c, i) => (<Sequence key={'c' + i} from={F(c.from)} durationInFrames={F(c.to) - F(c.from)}><Caption c={c} dur={F(c.to) - F(c.from)} /></Sequence>))}
      <Sequence from={F(m.from)} durationInFrames={F(m.to) - F(m.from)}>
        <div style={{ position: 'absolute', right: 36, bottom: 14, color: 'rgba(255,255,255,0.86)', fontFamily: FONT, fontWeight: 900, fontSize: 28, textShadow: '0 2px 4px rgba(0,0,0,0.9)' }}>{m.text}</div>
      </Sequence>
      {/* 曲は つなぎと 終わりの フェードまで 済んでいる。そのまま ぜんぶ */}
      <Audio src={staticFile('bgm.wav')} />
    </AbsoluteFill>
  );
};
