/**
 * components/TodayThree.tsx — メインメニューの「きょうの 3つ」と 学級の協力目標（名乗っている子だけ）
 *
 *  ① わすれかけ（サーバの期限。無ければ にがて → きょうの もんだい数）  → ふくしゅう
 *  ② つぎの目標（つぎのジム・ナンバーリーグ・でんせつの祠）               → ぼうけん
 *  ③ 小さな目標（ガチャコイン・今週の もんだい数）                       → れんしゅう
 * 端末の中だけで決める。日本時間の日付で入れかわる（②の「できた」は きょうの はじめの数と くらべる）。
 * 新しい通信は 無い（わすれかけ・学級の目標は kit の覚え。学級の目標は useClassWeekGoal）。
 * 名乗っていない（おためし・体験・デモ）ときは 何も出さない。速さ・順位・ほかの子の数は 出さない。
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { jstDay } from 'learning-app-kit/sync';
import { ClassGoalMeter, useClassWeekGoal } from 'learning-app-kit/react';
import type { GameState } from '../types';
import { PORTAL } from '../services/portal';
import { useForgetting } from '../services/dueState';
import { cardA, type TodayCard } from '../services/forgettingCore';
import { DAILY_QUEST_DEFS, WEEKLY_QUEST_DEFS } from '../constants';
import { getProblemLogs, getTodayCorrectCount } from '../services/learningLogService';
import { useAdventureStore, gymProgress, readyShrineIds } from '../store/adventureStore';
import { TOWNS } from '../data/adventure/towns';
import type { AppMasteryByUnit } from '../utils/shrineMastery';

interface Props {
  studentId: string | null;
  lockedUnits: Set<string>;
  appMastery?: AppMasteryByUnit;
  onGo: (mode: GameState) => void;
}

const SNAP_KEY = 'sanmon_today3_v1_';
interface Snap { day: string; badges: number; league: number; legends: number }

const weekStartMs = (): number => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // 月曜はじまり
  return d.getTime();
};

const Card: React.FC<{ card: TodayCard; onClick: () => void }> = ({ card, onClick }) => (
  <button
    onClick={onClick}
    data-today-slot={card.slot}
    data-done={card.done ? '1' : '0'}
    className={`relative text-left rounded-xl border px-3 py-2.5 min-h-[56px] flex items-center gap-2.5 transition-colors ${
      card.done
        ? 'border-amber-400/50 bg-amber-900/20 hover:bg-amber-900/30'
        : 'border-emerald-500/30 bg-slate-950/50 hover:bg-emerald-900/30'
    }`}
  >
    <span className="text-2xl shrink-0" aria-hidden>{card.icon}</span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-bold text-white leading-tight">{card.title}</span>
      {card.sub && <span className="block text-xs text-emerald-200/80 font-bold mt-0.5 tabular-nums">{card.sub}</span>}
    </span>
    {card.done && <span className="text-amber-300 font-black text-lg shrink-0" aria-label="できた">✓</span>}
  </button>
);

const TodayThree: React.FC<Props> = ({ studentId, lockedUnits, appMastery, onGo }) => {
  const { view, cleared } = useForgetting();
  const goal = useClassWeekGoal(PORTAL, studentId);
  const save = useAdventureStore((s) => s.save);
  const today = jstDay(Date.now());

  // ② のきょうのはじめの数（できたかどうかを くらべる）。日本時間の日付ごとに 端末へ
  const snapRef = useRef<Snap | null>(null);
  if (studentId && !snapRef.current) {
    let snap: Snap | null = null;
    try {
      const raw = localStorage.getItem(SNAP_KEY + studentId);
      const j = raw ? (JSON.parse(raw) as Snap) : null;
      if (j && j.day === today) snap = j;
    } catch { /* こわれた覚えは作りなおす */ }
    snapRef.current = snap ?? { day: today, badges: save.badges.length, league: save.leagueProgress, legends: save.legends.length };
  }
  useEffect(() => {
    if (!studentId || !snapRef.current) return;
    try { localStorage.setItem(SNAP_KEY + studentId, JSON.stringify(snapRef.current)); } catch { /* 覚えられなくても動く */ }
  }, [studentId]);

  const cards = useMemo<TodayCard[]>(() => {
    if (!studentId) return [];
    const logs = getProblemLogs();
    const todayN = getTodayCorrectCount();
    const wk0 = weekStartMs();
    const weekN = logs.filter((l) => l.ts >= wk0 && l.correct).length;

    // ① わすれかけ → にがて → きょうの もんだい数
    const dailyQuests = DAILY_QUEST_DEFS.filter((d) => d.id === 'dq_5' || d.id === 'dq_15' || d.id === 'dq_30');
    const dailyProgress: Record<string, number> = Object.fromEntries(dailyQuests.map((d) => [d.id, todayN]));
    const dailyDone = new Set(dailyQuests.filter((d) => todayN >= d.target).map((d) => d.id));
    const a = cardA({ view, cleared, dailyQuests, dailyProgress, dailyDone });

    // ② つぎのジム → ナンバーリーグ → でんせつの祠
    const snap = snapRef.current!;
    const badges = save.badges.length;
    let b: TodayCard;
    const next = TOWNS.find((t) => !save.badges.includes(t.id) && !lockedUnits.has(t.unit));
    const grew = badges > snap.badges || save.leagueProgress > snap.league || save.legends.length > snap.legends;
    if (grew) {
      b = { slot: 'b', icon: '🏅', title: 'きょう ひとつ すすんだ！', sub: `バッジ ${badges} / ${TOWNS.length}`, done: true, go: 'adventure' };
    } else if (next) {
      const ready = gymProgress(save, next).ready;
      b = { slot: 'b', icon: '🏅', title: `つぎの ジム：${next.name}`, sub: ready ? 'ジムに ちょうせんできるよ' : `バッジ ${badges} / ${TOWNS.length}`, done: false, go: 'adventure' };
    } else if (badges < TOWNS.length) {
      b = { slot: 'b', icon: '🔓', title: 'つぎの 町を ひらこう', sub: `バッジ ${badges} / ${TOWNS.length}`, done: false, go: 'adventure' };
    } else if (!save.champion) {
      b = { slot: 'b', icon: '👑', title: 'ナンバーリーグに ちょうせん', sub: `四天王 ${save.leagueProgress} / 4人`, done: false, go: 'adventure' };
    } else {
      const ready = readyShrineIds(save, appMastery).filter((id) => !save.legends.includes(id)).length;
      b = { slot: 'b', icon: '✦', title: ready > 0 ? 'でんせつの 祠が ひらくよ' : 'でんせつを さがそう', sub: `${save.legends.length} たい なかま`, done: false, go: 'adventure' };
    }

    // ③ ガチャコイン → 今週の もんだい数
    const coins = save.gacha?.coins ?? 0;
    const wq = ['wq_50', 'wq_100'].map((id) => WEEKLY_QUEST_DEFS.find((d) => d.id === id)).find((d) => !!d && weekN < d.target);
    let c: TodayCard;
    if (coins > 0) {
      c = { slot: 'c', icon: '🎰', title: 'ガチャコインが あるよ', sub: `${coins} まい（ぼうけんの おみせで ひける）`, done: false, go: 'adventure' };
    } else if (wq) {
      c = { slot: 'c', icon: '🌟', title: `今週の ${wq.target}問`, sub: `${Math.min(weekN, wq.target)} / ${wq.target}`, done: false, go: 'practice_mode' };
    } else {
      c = { slot: 'c', icon: '🌟', title: '今週の もくひょう ぜんぶ たっせい！', sub: '', done: true, go: 'practice_mode' };
    }
    return [a, b, c];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId, view, cleared, save, lockedUnits, appMastery]);

  if (!studentId) return null;
  return (
    <div className="w-full max-w-6xl px-4 sm:px-6 mb-3 sm:mb-4" data-today-three>
      <p className="text-xs font-black tracking-[0.2em] text-emerald-300/90 mb-1.5">きょうの 3つ</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {cards.map((c) => <Card key={c.slot} card={c} onClick={() => onGo(c.go)} />)}
      </div>
      {/* 学級の協力目標（緑と金）。学級の合計だけ。だれが何問かは出さない。読めない・学級なしは 何も出ない */}
      <ClassGoalMeter
        goal={goal}
        accent="#34d399"
        doneColor="#fbbf24"
        trackColor="rgba(52,211,153,0.18)"
        style={{ marginTop: 6, borderRadius: 12, border: '1px solid rgba(52,211,153,0.3)', background: 'rgba(2,6,23,0.5)' }}
      />
    </div>
  );
};

export default TodayThree;
