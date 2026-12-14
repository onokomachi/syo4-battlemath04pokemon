import React, { useState } from 'react';
import type { GameState } from '../types';
import DataBackupModal from './DataBackupModal';
import TodayThree from './TodayThree';
import { useForgetting } from '../services/dueState';
import type { AppMasteryByUnit } from '../utils/shrineMastery';

interface MainMenuProps {
  onSelectMode: (mode: GameState) => void;
  playerLevel: number;
  playerExp: number;
  expForNextLevel: number;
  srsReviewCount?: number;
  onOpenWeakness?: () => void;
  onOpenItemShop?: () => void;
  /** 先生がまだ開いていないモード（PRISM で学級ごとに決める）。押せない形で出す */
  isModeClosed?: (mode: GameState) => boolean;
  /** 閉じているモードのボタンに出す文（先生が閉じた／平日モードで授業の時間）。押すと App がわけを出す */
  modeLockLabel?: (mode: GameState) => string | null;
  /** 名乗っているときの studentId（きょうの3つ・学級の目標・わすれかけを出す。名乗っていなければ null で何も出さない） */
  studentId?: string | null;
  lockedUnits?: Set<string>;
  appMastery?: AppMasteryByUnit;
}

const PlayerStatus: React.FC<Omit<MainMenuProps, 'onSelectMode'>> = ({
  playerLevel, playerExp, expForNextLevel,
}) => {
  const expPercentage = (playerExp / expForNextLevel) * 100;

  return (
    <div className="absolute top-4 left-4 sm:top-6 sm:left-6 w-64 sm:w-72 md:w-80 hud-panel rounded-xl p-3 sm:p-5 shadow-2xl border-l-4 border-l-emerald-500 z-10">
      <div className="corner-accent rt" />
      <div className="corner-accent rb" />
      <div className="flex justify-between items-end mb-3">
        <div>
          <span className="text-[10px] text-emerald-400 font-bold tracking-wide block mb-1">
            プレイヤーレベル
          </span>
          <span className="font-bold text-3xl text-white">
            Lv. {playerLevel}
          </span>
        </div>
        <div className="text-right">
          <span className="text-[9px] font-mono text-emerald-500/70 block">経験値</span>
          <span className="text-xs font-mono text-gray-300">{playerExp} / {expForNextLevel}</span>
        </div>
      </div>
      <div className="w-full bg-slate-900/80 rounded-full h-1.5 overflow-hidden border border-emerald-900/50">
        <div
          className="bg-gradient-to-r from-emerald-600 via-lime-400 to-yellow-300 h-full rounded-full transition-all duration-1000 ease-out shadow-[0_0_10px_#facc15]"
          style={{ width: `${expPercentage}%` }}
        />
      </div>
    </div>
  );
};

const MainMenu: React.FC<MainMenuProps> = ({
  onSelectMode, playerLevel, playerExp, expForNextLevel, isModeClosed = () => false, modeLockLabel = () => null,
  srsReviewCount, onOpenWeakness, onOpenItemShop, studentId = null, lockedUnits, appMastery,
}) => {
  const [showBackup, setShowBackup] = useState(false);
  // ふくしゅうの数：名乗っている子は サーバの期限（わすれかけ・にがて）、名乗っていない子だけ 端末の SRS（services/dueState.ts）
  const { view } = useForgetting();
  const reviewBadge = studentId ? view.items.length : srsReviewCount;
  // 名乗っている子は「きょうの 3つ」で中身が高くなるので、上から並べて レベル・右上のボタンと かさねない
  return (
    <div className={`w-full h-full flex flex-col items-center p-4 text-white relative overflow-y-auto ${studentId ? 'justify-start pt-60' : 'justify-start sm:justify-center pt-20 sm:pt-4'}`}>
      <PlayerStatus
        playerLevel={playerLevel}
        playerExp={playerExp}
        expForNextLevel={expForNextLevel}
      />

      {/* Top-right buttons (個別ランキングは意図的に非表示) */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 flex flex-col gap-2 items-end z-10">
        {onOpenWeakness && (
          <button
            onClick={onOpenWeakness}
            className="btn-tactical px-5 py-2 rounded-lg text-sm font-bold flex items-center gap-2"
          >
            弱点分析
          </button>
        )}
        {onOpenItemShop && (
          <button
            onClick={onOpenItemShop}
            className="btn-tactical px-5 py-2 rounded-lg text-sm font-bold flex items-center gap-2"
          >
            アイテム
          </button>
        )}
        <button
          onClick={() => setShowBackup(true)}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold border border-sky-500/30 text-sky-400 hover:bg-sky-900/20 transition-colors"
        >
          💾 バックアップ
        </button>
      </div>

      <div className={`text-center relative ${studentId ? 'mb-4 md:mb-6' : 'mb-8 md:mb-16'}`}>
        <div className="absolute -inset-20 bg-emerald-600/15 blur-[120px] rounded-full animate-pulse" />
        <h1 className="text-4xl sm:text-6xl md:text-7xl font-black text-hologram mb-4 tracking-[0.02em] pr-[0.1em]">
          SANMON:04
        </h1>
        <div className="flex items-center justify-center gap-6">
          <div className="h-[1px] w-20 bg-gradient-to-r from-transparent via-emerald-500 to-transparent" />
          <p className="text-xs md:text-sm text-emerald-300 font-bold tracking-[0.3em] opacity-80">
            4年生の算数マスターへの道
          </p>
          <div className="h-[1px] w-20 bg-gradient-to-l from-transparent via-emerald-500 to-transparent" />
        </div>
      </div>

      {/* きょうの 3つ と 学級の協力目標（名乗っている子だけ） */}
      {studentId && (
        <TodayThree studentId={studentId} lockedUnits={lockedUnits ?? new Set()} appMastery={appMastery} onGo={onSelectMode} />
      )}

      <div className="w-full max-w-6xl px-4 sm:px-6 mb-4 sm:mb-6">
        <button
          onClick={() => onSelectMode('adventure')}
          aria-disabled={isModeClosed('adventure')}
          className="aria-disabled:opacity-40 adventure-cta group relative w-full rounded-2xl sm:rounded-3xl px-6 sm:px-10 py-6 sm:py-8 md:py-10 flex items-center justify-center gap-4 sm:gap-6 overflow-hidden text-left"
        >
          <div className="corner-accent lt" />
          <div className="corner-accent rt" />
          <div className="corner-accent lb" />
          <div className="corner-accent rb" />
          <div className="pointer-events-none absolute -right-4 -bottom-6 text-[7rem] sm:text-[9rem] md:text-[11rem] opacity-[0.12] group-hover:opacity-20 group-hover:scale-105 transition-all duration-500 select-none">
            🗺
          </div>
          <span className="relative text-5xl sm:text-6xl md:text-7xl drop-shadow-lg group-hover:scale-110 transition-transform duration-500 shrink-0">
            🗺
          </span>
          <div className="relative flex flex-col items-start min-w-0">
            <span className="text-[10px] sm:text-xs font-black tracking-[0.3em] text-amber-200 uppercase mb-1">
              メインモード
            </span>
            <span className="text-2xl sm:text-4xl md:text-5xl font-black text-white tracking-wide group-hover:text-amber-100 transition-colors leading-tight">
              ぼうけんに でる
            </span>
            <span className="text-xs sm:text-sm text-emerald-50/90 font-bold mt-1.5">
              {isModeClosed('adventure') ? (modeLockLabel('adventure') ?? '🔒 先生が まだ ひらいていないよ') : '3Dのナンバーランドを歩いて、モンスターと算数バトル！'}
            </span>
          </div>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4 w-full max-w-6xl px-4 sm:px-6">
        {[
          { mode: 'speed_duel_setup' as GameState, label: 'スピード', desc: 'デッキ不要！早押し勝負', icon: '⚡', badge: 0 },
          { mode: 'monster_duel_setup' as GameState, label: 'モンスター対戦', desc: 'つかまえたなかまでバトル', icon: '🐾', badge: 0 },
          { mode: 'practice_mode' as GameState, label: '練習', desc: '分野別に問題を解いて実力アップ', icon: '📖', badge: 0 },
          { mode: 'review_mode' as GameState, label: '復習', desc: '間違えた問題を最適なタイミングで', icon: '🔁', badge: reviewBadge },
          { mode: 'mock_test' as GameState, label: '本番テスト', desc: '学校のテスト形式にちょうせん', icon: '📝', badge: 0 },
          { mode: 'learning_log' as GameState, label: 'きろく', desc: 'きょうの問題・バッジ・背景', icon: '📒', badge: 0 },
        ].map((item, i) => (
          <button
            key={item.mode}
            onClick={() => onSelectMode(item.mode)}
            aria-disabled={isModeClosed(item.mode)}
            className="aria-disabled:opacity-40 btn-tactical p-4 sm:p-6 md:p-8 rounded-2xl flex flex-col items-center gap-1.5 sm:gap-2 group relative overflow-hidden"
            style={{ animationDelay: `${i * 150}ms` }}
          >
            <div className="corner-accent lt" />
            <div className="corner-accent rb" />
            {/* SRS復習バッジ */}
            {(item.badge || 0) > 0 && (
              <div className="absolute top-2 right-2 bg-amber-500 text-white text-[10px] font-black rounded-full w-6 h-6 flex items-center justify-center shadow-lg animate-pulse z-10">
                {item.badge}
              </div>
            )}
            <div className="absolute -right-4 -bottom-4 text-6xl opacity-[0.08] group-hover:opacity-[0.15] group-hover:scale-125 transition-all duration-500">
              {item.icon}
            </div>
            <span className="text-xl sm:text-2xl md:text-3xl font-bold group-hover:text-emerald-300 transition-colors tracking-wide">
              {item.label}
            </span>
            <span className="text-xs text-blue-300 font-bold opacity-70">
              {isModeClosed(item.mode) ? (modeLockLabel(item.mode) ?? '🔒 先生が まだ ひらいていないよ') : item.desc}
            </span>
          </button>
        ))}
      </div>

      {/* Guest notice */}
      <div className="mt-8">
        <button
          onClick={() => onSelectMode('login_screen')}
          className="text-xs text-amber-400 border border-amber-800/50 px-4 py-2 rounded-lg hover:bg-amber-900/20 transition-colors font-mono tracking-widest"
        >
          ログインして きろくを のこそう
        </button>
      </div>

      <div className="absolute bottom-10 flex flex-col items-center gap-2">
        <div className="w-1 h-1 bg-emerald-400 rounded-full animate-ping" />
      </div>

      {/* Presented by */}
      <div className="absolute bottom-3 right-4 text-[10px] text-gray-500 font-mono tracking-wider opacity-60">
        presented by onokomachi
      </div>

      {showBackup && <DataBackupModal onClose={() => setShowBackup(false)} />}
    </div>
  );
};

export default MainMenu;
