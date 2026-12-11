// このファイルは単元アプリ syo4-kakunoookisa の src/components/rounds/DrawRound.tsx の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 分度器で 角を かく（kaku-angle・kaku-reflex・kaku-tri）。操作の 画面。
 *  （180°を こえる 角は ① かき方を えらぶ →）
 *  ② どちらの 目もり？ → ③ 目もりに 点を うつ（タップ・ドラッグ・±1° ボタン） → ④ 「せんを ひく」
 * かいた 辺の 向きを 座標から 計算しなおして、正しい 向き ±1° なら 正解（problemsSpecial.checkDraw）。
 * 三角形は 点B・点C の 2回 くりかえす。検査用に data-testid と data-* を つけてある。
 */
import React, { useMemo, useRef, useState } from 'react';
import { RoundFrame, QuestionCard, useRoundCore, type RoundCommon } from './core';
import { ProtractorSvg } from '../figs/ProtractorSvg';
import { arcPath } from '../figs/FigView';
import { at, dirVec, dirOf, norm360, readOuter, readInner, PROTR, type Pt, type Scale } from '../../lib/angleGeom';
import { reflexTasks, checkDraw, markDirOf, triWindow, type DrawProblem, type DrawTask } from '../../lib/problemsSpecial';
import { shuffle } from '../../lib/problems';
import { MISS } from '../../lib/missTypes';
import { Button } from '../ui/primitives';

type Method = 'plus' | 'minus' | 'bad1' | 'bad2';
const INK = 'var(--c-content)';
const BRAND = 'var(--c-brand)';

const markRadius = (scale: Scale) => (scale === 'outer' ? PROTR.R - 4 : PROTR.innerTick + 8);

const Arrow: React.FC<{ o: Pt; from: number; side: 1 | -1 }> = ({ o, from, side }) => {
  const r = 46;
  const span = 60;
  const a0 = side === 1 ? from + 8 : from - 8;
  const start = at(o, a0, r);
  const endDir = side === 1 ? from + span : from - span;
  const end = at(o, endDir, r);
  const t = dirVec(endDir + (side === 1 ? 90 : -90));
  const n = dirVec(endDir);
  const tip = { x: end.x + t.x * 8, y: end.y + t.y * 8 };
  const b1 = { x: end.x - t.x * 2 + n.x * 5, y: end.y - t.y * 2 + n.y * 5 };
  const b2 = { x: end.x - t.x * 2 - n.x * 5, y: end.y - t.y * 2 - n.y * 5 };
  const sweep = side === 1 ? 0 : 1;
  return (
    <g data-testid="dir-arrow">
      <path d={`M${start.x} ${start.y}A${r} ${r} 0 0 ${sweep} ${end.x} ${end.y}`} fill="none" stroke={BRAND} strokeWidth={2.2} strokeDasharray="5 4" />
      <polygon points={`${tip.x},${tip.y} ${b1.x},${b1.y} ${b2.x},${b2.y}`} fill={BRAND} />
    </g>
  );
};

/** 2本の 半直線（点 B・C から 向き）の 交わり */
function cross(B: Pt, dB: number, C: Pt, dC: number): Pt | null {
  const u = dirVec(dB), v = dirVec(dC);
  const det = u.x * -v.y - u.y * -v.x;
  if (Math.abs(det) < 1e-9) return null;
  const dx = C.x - B.x, dy = C.y - B.y;
  const s = (dx * -v.y - dy * -v.x) / det;
  return { x: B.x + u.x * s, y: B.y + u.y * s };
}

export const DrawRound: React.FC<RoundCommon & { p: DrawProblem }> = ({ p, ...o }) => {
  const core = useRoundCore(p.level, p.hints, p.explain, o);
  const [method, setMethod] = useState<'plus' | 'minus' | null>(null);
  const [badMethod, setBadMethod] = useState<Method[]>([]);
  const methodOrder = useMemo(() => shuffle<Method>(['plus', 'minus', 'bad1', 'bad2']), []);
  const [idx, setIdx] = useState(0);
  const [scale, setScale] = useState<Scale | null>(null);
  const [badScale, setBadScale] = useState<Scale[]>([]);
  const [m, setM] = useState<number | null>(null);
  const [drawn, setDrawn] = useState<number[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const tasks: DrawTask[] | null = p.kind === 'reflex' ? (method ? reflexTasks(p, method) : null) : p.tasks;
  const task = tasks && core.stage === 'answer' ? tasks[idx] ?? null : null;
  const done = core.stage === 'done';

  // 三角形では、いま 角を かく 頂点を 中心に 拡大して 見せる（分度器の 数字を 読める 大きさに する）。かき終わったら ぜんたいを 見せる
  const view = p.kind === 'tri' && task ? triWindow(task.vertex) : { x: 0, y: 0, w: p.vb.w, h: p.vb.h };
  const setFromPointer = (e: React.PointerEvent) => {
    if (!task || !scale) return;
    const r = svgRef.current!.getBoundingClientRect();
    const pt = { x: view.x + ((e.clientX - r.left) / r.width) * view.w, y: view.y + ((e.clientY - r.top) / r.height) * view.h };
    const phi = dirOf(task.vertex, pt);
    let v = scale === 'outer' ? readOuter(task.theta, phi) : readInner(task.theta, phi);
    if (scale === 'outer' && v > 180) v = v > 270 ? 0 : 180;
    if (scale === 'inner' && v < 0) v = 0;
    setM(Math.max(0, Math.min(180, Math.round(v))));
  };
  const onDown = (e: React.PointerEvent) => { if (!scale) return; dragging.current = true; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); setFromPointer(e); };
  const onMove = (e: React.PointerEvent) => { if (dragging.current) setFromPointer(e); };
  const onUp = () => { dragging.current = false; };

  const pickMethod = (k: Method) => {
    if (k === 'plus' || k === 'minus') { core.clearMessages(); setMethod(k); setIdx(0); return; }
    setBadMethod((b) => [...b, k]);
    core.fail(k === 'bad1'
      ? { type: MISS.plusMinus, msg: '180°を こえる 角は、180° に たりない 分を「たす」か、360° から「ひく」かの どちらかだよ。ひき算の 向きを たしかめよう。' }
      : { type: MISS.supp, msg: '分度器には 180°までしか 目もりが ないよ。180°より 小さい 角に わけて 考えよう。' }, k);
  };

  const pickScale = (s: Scale) => {
    if (!task) return;
    if (s === task.scale) { core.clearMessages(); setScale(s); return; }
    setBadScale((b) => [...b, s]);
    core.fail({ type: MISS.drawSide, msg: '0°の 線が のっている ほうの 辺の ところが「0」に なる 目もりを つかうよ。反対がわの 目もりに なって いないかな。' }, s);
  };

  const nudge = (d: number) => setM((v) => Math.max(0, Math.min(180, (v ?? 90) + d)));

  const draw = () => {
    if (!task || !scale || m === null) return;
    const dir = markDirOf(task, scale, m);
    const diag = checkDraw(task, dir);
    if (diag) { core.fail(diag, `${m}`); return; }
    const next = [...drawn, dir];
    setDrawn(next);
    core.clearMessages();
    if (idx + 1 >= tasks!.length) {
      core.finish(`かく→${p.kind === 'reflex' ? p.reflex!.T : p.kind === 'tri' ? 'さんかく' : task.target}°`);
    } else {
      setIdx(idx + 1); setScale(null); setBadScale([]); setM(null);
    }
  };

  const base = p.baseSeg;
  const allTasks = tasks ?? p.tasks;
  const finalTasks = done ? allTasks : allTasks.slice(0, drawn.length);
  const apex = done && p.kind === 'tri' ? cross(allTasks[0]!.vertex, drawn[0]!, allTasks[1]!.vertex, drawn[1]!) : null;
  const t0 = p.tasks[0]!;

  return (
    <RoundFrame>
      <QuestionCard text={p.text} tight>
        <svg
          ref={svgRef} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="w-full max-w-[560px] mx-auto select-none"
          style={{ touchAction: task && scale ? 'none' : 'auto' }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          data-testid="draw-svg"
        >
          {/* もとの 半直線（辺BC） */}
          <line x1={base[0].x} y1={base[0].y} x2={base[1].x} y2={base[1].y} stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
          {method === 'plus' && !done && (() => { const e = at(t0.vertex, t0.baseDir + 180, 172); return <line x1={t0.vertex.x} y1={t0.vertex.y} x2={e.x} y2={e.y} stroke={INK} strokeWidth={1.6} strokeDasharray="6 5" data-testid="extension" />; })()}
          {p.kind !== 'tri' && !done && <Arrow o={t0.vertex} from={t0.baseDir} side={1} />}
          {p.kind === 'tri' ? (
            <>
              {(['B', 'C'] as const).map((nm, i) => {
                const pt = base[i]!;
                const dir = dirOf(base[1 - i]!, pt);
                const lp = at(pt, dir, 18);
                return <text key={nm} x={lp.x} y={lp.y} textAnchor="middle" dominantBaseline="central" fontSize={16} fontWeight={800} fill={INK} stroke="var(--c-surface)" strokeWidth={4} paintOrder="stroke">{nm}</text>;
              })}
              {p.baseLabel && (() => { const mid = { x: (base[0].x + base[1].x) / 2, y: (base[0].y + base[1].y) / 2 }; const dir = dirOf(base[0], base[1]); const lp = at(mid, dir + 90, 14); return <text x={lp.x} y={lp.y} textAnchor="middle" dominantBaseline="central" fontSize={14} fontWeight={800} fill={INK}>{p.baseLabel.text}</text>; })()}
            </>
          ) : (
            <text x={t0.vertex.x - 4} y={t0.vertex.y + 16} textAnchor="end" fontSize={16} fontWeight={800} fill={INK}>O</text>
          )}
          <circle cx={base[0].x} cy={base[0].y} r={3.5} fill={INK} />
          {p.kind === 'tri' && <circle cx={base[1].x} cy={base[1].y} r={3.5} fill={INK} />}

          {/* 分度器（0°の 線を あわせた 置き方） */}
          {task && <ProtractorSvg cx={task.vertex.x} cy={task.vertex.y} theta={task.theta} highlight={scale} testId="protractor" />}

          {/* かいた 辺 */}
          {finalTasks.map((t, i) => {
            const dir = drawn[i];
            if (dir === undefined) return null;
            const end = apex && p.kind === 'tri' ? apex : at(t.vertex, dir, t.rayLen);
            return <line key={i} x1={t.vertex.x} y1={t.vertex.y} x2={end.x} y2={end.y} stroke={BRAND} strokeWidth={3} strokeLinecap="round" data-testid={`drawn-${i}`} data-dir={dir} />;
          })}
          {task && scale && m !== null && (() => {
            const dir = markDirOf(task, scale, m);
            const pt = at(task.vertex, dir, markRadius(scale));
            return (
              <g data-testid="mark" data-m={m} data-dir={dir}>
                <line x1={task.vertex.x} y1={task.vertex.y} x2={pt.x} y2={pt.y} stroke={BRAND} strokeWidth={1.4} strokeDasharray="3 3" />
                <circle cx={pt.x} cy={pt.y} r={5.5} fill={BRAND} stroke="var(--c-surface)" strokeWidth={2} />
              </g>
            );
          })()}
          {done && p.kind === 'angle' && <path d={arcPath(t0.vertex, 34, t0.side === 1 ? t0.baseDir : drawn[0]!, t0.target)} fill="none" stroke={BRAND} strokeWidth={2.2} />}
          {done && p.kind === 'reflex' && <path d={arcPath(t0.vertex, 34, t0.baseDir, p.reflex!.T)} fill="none" stroke={BRAND} strokeWidth={2.2} />}
          {apex && <text x={apex.x} y={apex.y - 12} textAnchor="middle" fontSize={16} fontWeight={800} fill={INK} stroke="var(--c-surface)" strokeWidth={4} paintOrder="stroke">A</text>}
        </svg>
      </QuestionCard>

      {core.messages}

      {core.stage === 'answer' && p.kind === 'reflex' && !method && (
        <div className="space-y-2" data-testid="method-choices">
          <p className="text-center font-black text-content">① どう 考えて かくと よいかな。</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {methodOrder.map((k) => {
              const T = p.reflex!.T;
              const label = k === 'plus' ? `180° ＋ ${T - 180}° と 考えて かく` : k === 'minus' ? `360° − ${360 - T}° と 考えて かく` : k === 'bad1' ? `180° − ${T - 180}° と 考えて かく` : `${T}° の 目もりに 点を うつ`;
              const bad = badMethod.includes(k);
              return (
                <button key={k} data-testid={`method-${k}`} disabled={bad} onClick={() => pickMethod(k)}
                  className={`min-h-[56px] px-3 py-2 rounded-2xl border-2 text-lg font-black ${bad ? 'bg-amber-50 border-amber-300 text-amber-500' : 'bg-surface border-line text-content hover:border-brand'}`}>{label}</button>
              );
            })}
          </div>
        </div>
      )}

      {task && !scale && (
        <div className="space-y-2" data-testid="scale-step">
          <p className="text-center font-black text-content">
            {p.kind === 'tri' ? `${idx === 0 ? '点B' : '点C'}で 角を かこう。` : ''}{p.kind === 'reflex' ? '② ' : '① '}0°の 線に のった 辺の ところに「0」が ある 目もりは どちらかな。
          </p>
          <div className="grid grid-cols-2 gap-3">
            {(['inner', 'outer'] as const).map((s) => (
              <button key={s} data-testid={`scale-${s}`} disabled={badScale.includes(s)} onClick={() => pickScale(s)}
                className={`min-h-[56px] rounded-2xl border-2 text-lg font-black ${badScale.includes(s) ? 'bg-amber-50 border-amber-300 text-amber-500' : 'bg-surface border-line text-content hover:border-brand'}`}>
                {s === 'inner' ? '内がわの 目もり' : '外がわの 目もり'}
              </button>
            ))}
          </div>
        </div>
      )}

      {task && scale && (
        <div className="space-y-3" data-testid="mark-step">
          <p className="text-center font-black text-content">目もりを タップして 点を うとう。ボタンで 1°ずつ ずらせるよ。</p>
          <div className="text-center text-2xl font-black text-brand tabular-nums" data-testid="mark-value" aria-live="polite">{m === null ? '目もり ？' : `目もり ${m}`}</div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {([['mark-m5', '−5', -5], ['mark-m1', '−1', -1], ['mark-p1', '＋1', 1], ['mark-p5', '＋5', 5]] as const).map(([id, label, d]) => (
              <button key={id} data-testid={id} onClick={() => nudge(d)} className="min-h-[48px] min-w-[64px] px-3 rounded-2xl border-2 border-line bg-surface text-content font-black active:scale-95">{label}</button>
            ))}
          </div>
          <Button className="w-full min-h-[56px] text-xl" data-testid="draw-ok" disabled={m === null} onClick={draw}>せんを ひく</Button>
        </div>
      )}

      {core.result}
    </RoundFrame>
  );
};
