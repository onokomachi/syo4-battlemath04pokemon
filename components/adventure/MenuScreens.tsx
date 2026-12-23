/**
 * MenuScreens.tsx — 図鑑・てもち・マップ・ショップ。
 *
 * どれも「フィールドの上にかぶせて開く」画面。iPadを横に持ったときに
 * 指がとどく位置に大きなボタンを置き、文字も大きめにしている。
 */
import React, { useMemo, useState } from 'react';
import {
  MONSTER_DEX, LEGEND_DEX, getMonster, getMonsterSprite, statsAtLevel, expToNext,
} from '../../data/adventure/monsters';
import { MonsterSilhouette } from './MonsterSilhouette';
import { ELEMENTS, getStrongAgainst, getWeakAgainst } from '../../data/adventure/elements';
import { TOWNS, BADGE_NAMES } from '../../data/adventure/towns';
import { LEAGUE_TOWN, bannedInLeague } from '../../data/adventure/league';
import { ABILITIES, ITEMS, type ItemId } from '../../data/adventure/adventureTypes';
import {
  useAdventureStore, dexProgress, getPartyMonsters,
  adventureStats, earnedAdventureTitles, nextAdventureTitles, adventureRank, gymProgress,
  spriteIdFor, displayNameFor,
} from '../../store/adventureStore';
import { ADVENTURE_TITLES } from '../../data/adventure/ranks';
import { levelCapOf, useLevelCaps } from '../../data/adventure/growth';
import { getPlayerSprite } from '../../data/adventure/people';
import { GACHA_RULES } from '../../data/adventure/gacha';
import { ABILITIES as POWERS, releaseMp, powerLabel, powerEffect } from '../../data/adventure/abilities';
import { SANMON_RULES, SANMON_TRIAL_RULES, sanmonTownKeyOf, type SanmonUnitProgress } from 'learning-app-kit/sanmon';
import { ForgettingChip } from 'learning-app-kit/react';
import { useForgetting } from '../../services/dueState';
import { forgettingByUnit } from '../../services/forgettingCore';
import { unitOfSubtopic } from '../../utils/subtopicUnit';

export const Panel: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; accent?: string }> = ({
  title, onClose, children, accent = '#0ea5e9',
}) => (
  <div className="fixed inset-0 z-40 bg-slate-900/80 backdrop-blur-sm flex flex-col">
    <header
      className="shrink-0 flex items-center justify-between px-4 py-3 shadow-lg"
      style={{ backgroundColor: accent }}
    >
      <h2 className="text-white text-2xl sm:text-3xl font-black">{title}</h2>
      <button
        onClick={onClose}
        className="px-6 py-2.5 rounded-2xl bg-white/95 text-slate-800 font-black text-lg shadow active:scale-95"
      >
        とじる ✕
      </button>
    </header>
    <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4">{children}</div>
  </div>
);

// ============================================================
// 図鑑
// ============================================================

export const DexScreen: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const save = useAdventureStore(s => s.save);
  const [unit, setUnit] = useState<string>('all');
  const [selected, setSelected] = useState<string | null>(null);

  // save.owned(いま手持ちにいる個体)ではなく save.dexCaught(捕獲履歴・永続)を見る。
  // でないと、テキトウ団に さらわれた/リリースした だけで図鑑のマークが消えてしまう。
  const caughtIds = useMemo(() => new Set(save.dexCaught), [save.dexCaught]);
  const seenIds = useMemo(() => new Set(save.seen), [save.seen]);
  /** すでに進化させた図鑑ID(セーブは個体uidで持っているので、defIdに直す) */
  const evolvedIds = useMemo(
    () => new Set(
      save.owned.filter(o => save.evolved.includes(o.uid)).map(o => o.defId),
    ),
    [save.owned, save.evolved],
  );
  const progress = dexProgress(save);
  // わすれかけ（サーバの期限。名乗っている子だけ）：つかまえた モンスターの項目の期限が来ていたら 🍂・少しうすく
  const { view: dueView } = useForgetting();

  // 「でんせつ」タブだけは別枠。ふだんの図鑑(151体)と混ざらないようにしている。
  const list = unit === 'legend'
    ? LEGEND_DEX
    : MONSTER_DEX.filter(m => unit === 'all' || m.unit === unit);
  const detail = selected ? getMonster(selected) ?? null : null;

  return (
    <Panel title={`ずかん  ${progress.caught} / ${progress.total}`} onClose={onClose} accent="#e11d48">
      <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
        <button
          onClick={() => setUnit('all')}
          className={`shrink-0 px-4 py-2 rounded-2xl font-black text-sm ${unit === 'all' ? 'bg-white text-slate-900' : 'bg-white/25 text-white'}`}
        >
          ぜんぶ
        </button>
        <button
          onClick={() => setUnit('legend')}
          className={`shrink-0 px-4 py-2 rounded-2xl font-black text-sm ${
            unit === 'legend' ? 'bg-amber-300 text-slate-900' : 'bg-amber-400/40 text-white'
          }`}
        >
          ✦ でんせつ
        </button>
        {TOWNS.map(t => (
          <button
            key={t.id}
            onClick={() => setUnit(t.unit)}
            className={`shrink-0 px-4 py-2 rounded-2xl font-black text-sm ${unit === t.unit ? 'bg-white text-slate-900' : 'bg-white/25 text-white'}`}
          >
            {t.name}
          </button>
        ))}
      </div>

      {unit === 'legend' && (
        <p className="text-white/90 font-bold mb-3 text-sm sm:text-base">
          単元ぜんぶを ひとまとめにした、1体しか いない モンスター。
          町の 祠を しらべると、伝承が 読める。
        </p>
      )}

      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-8 gap-2 sm:gap-3">
        {list.map(m => {
          const got = caughtIds.has(m.id);
          const seen = seenIds.has(m.id);
          const el = ELEMENTS[m.type];
          const due = got ? dueView.kindOf.get(m.subtopic) : undefined;
          return (
            <button
              key={m.id}
              data-due={due ?? undefined}
              onClick={() => (seen || got) && setSelected(m.id)}
              className={`rounded-2xl p-2 border-4 transition active:scale-95 ${
                got ? 'bg-white' : seen ? 'bg-white/70' : 'bg-slate-800/60'
              }`}
              style={{ borderColor: got ? el.color : 'transparent' }}
            >
              <div className="relative aspect-square">
                {got ? (
                  <img
                    src={getMonsterSprite(m.id)}
                    alt=""
                    className={`w-full h-full object-contain ${due === 'forgetting' ? 'opacity-60' : ''}`}
                    onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0.15'; }}
                  />
                ) : (
                  // まだ つかまえていない：本物の絵は読みこまない（長押しで見られないように）
                  <MonsterSilhouette className="w-full h-full" />
                )}
                {got && <span className="absolute -top-1 -right-1 text-lg">⚪</span>}
                {due === 'forgetting' && <span className="absolute -bottom-1 -left-1 text-xl" title="わすれかけ" role="img" aria-label="わすれかけ">🍂</span>}
                {due === 'weak' && <span className="absolute -bottom-1 -left-1 text-xl" title="にがて" role="img" aria-label="にがて">💪</span>}
              </div>
              <p className={`text-[11px] sm:text-xs font-black truncate ${got || seen ? 'text-slate-800' : 'text-white/50'}`}>
                {got || seen ? m.name : '？？？'}
              </p>
              <p className="text-[10px] font-bold text-slate-400">No.{m.no}</p>
            </button>
          );
        })}
      </div>

      {detail && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl bg-white p-5 sm:p-6 shadow-2xl border-8"
            style={{ borderColor: ELEMENTS[detail.type].color }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex gap-4">
              {caughtIds.has(detail.id) ? (
                <img
                  src={getMonsterSprite(detail.id)}
                  alt=""
                  className="w-32 h-32 sm:w-44 sm:h-44 object-contain shrink-0"
                  onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0.2'; }}
                />
              ) : (
                <MonsterSilhouette className="w-32 h-32 sm:w-44 sm:h-44 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-400">No.{detail.no}</p>
                <h3 className="text-3xl font-black text-slate-800">{detail.name}</h3>
                {caughtIds.has(detail.id) && dueView.kindOf.has(detail.subtopic) && (
                  <div className="mt-1 flex items-center gap-2 flex-wrap">
                    <ForgettingChip kind={dueView.kindOf.get(detail.subtopic)!} />
                    <span className="text-xs font-bold text-slate-500">「{detail.subtopic}」を ふくしゅうで おもいだそう</span>
                  </div>
                )}
                <span
                  className="inline-block mt-1 px-3 py-1 rounded-full text-white text-sm font-black"
                  style={{ backgroundColor: ELEMENTS[detail.type].color }}
                >
                  {ELEMENTS[detail.type].icon} {ELEMENTS[detail.type].name}タイプ
                </span>
                <p className="mt-2 text-sm sm:text-base font-bold text-slate-600 leading-relaxed">
                  {detail.flavor}
                </p>
              </div>
            </div>
            <div className="mt-4 grid sm:grid-cols-2 gap-2 text-sm font-bold">
              <div className="rounded-2xl bg-slate-100 p-3">
                <p className="text-slate-500 text-xs">でるところ</p>
                <p className="text-slate-800">{detail.unit}</p>
                <p className="text-slate-800">{detail.subtopic}</p>
              </div>
              <div className="rounded-2xl bg-slate-100 p-3">
                <p className="text-slate-500 text-xs">とくせい</p>
                <p className="text-slate-800">
                  {ABILITIES[detail.ability].icon} {ABILITIES[detail.ability].name}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">{ABILITIES[detail.ability].description}</p>
              </div>
            </div>
            <div className="mt-2 rounded-2xl bg-slate-100 p-3 text-sm font-bold">
              <p className="text-slate-500 text-xs mb-1">タイプ相性</p>
              <p className="text-slate-800">
                {ELEMENTS[getStrongAgainst(detail.type)].name} に つよい ／{' '}
                {ELEMENTS[getWeakAgainst(detail.type)].name} に よわい
              </p>
            </div>

            {/* 進化。「レベルではなく、その項目を解けるようになると進化する」ことを
                その場で読めるようにしておく(何をすれば進むのかを迷わせないため)。 */}
            {detail.evolution && (
              <div className="mt-2 rounded-2xl bg-amber-50 border-2 border-amber-300 p-3">
                <p className="text-amber-700 text-xs font-black mb-2">しんか</p>
                <div className="flex items-center gap-3">
                  {caughtIds.has(detail.id) ? (
                    <img
                      src={getMonsterSprite(detail.id)}
                      alt=""
                      className="w-16 h-16 object-contain shrink-0"
                    />
                  ) : (
                    <MonsterSilhouette faint className="w-16 h-16 shrink-0" />
                  )}
                  <span className="text-2xl">➡</span>
                  {evolvedIds.has(detail.id) ? (
                    <img
                      src={getMonsterSprite(detail.evolution.id)}
                      alt=""
                      className="w-20 h-20 object-contain shrink-0"
                      onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0.2'; }}
                    />
                  ) : (
                    <MonsterSilhouette faint className="w-20 h-20 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-lg font-black text-slate-800">
                      {evolvedIds.has(detail.id) ? detail.evolution.name : '？？？'}
                    </p>
                    <p className="text-xs font-bold text-slate-500">
                      「{detail.subtopic}」を 5問れんぞくで 正解すると しんかする
                    </p>
                  </div>
                </div>
                {evolvedIds.has(detail.id) && (
                  <p className="mt-2 text-xs font-bold text-slate-600">{detail.evolution.flavor}</p>
                )}
              </div>
            )}
            <button
              onClick={() => setSelected(null)}
              className="mt-4 w-full py-3 rounded-2xl bg-slate-800 text-white font-black text-xl"
            >
              とじる
            </button>
          </div>
        </div>
      )}
    </Panel>
  );
};

// ============================================================
// てもち
// ============================================================

export const PartyScreen: React.FC<{ onClose: () => void; onReleaseMp?: (mp: number) => void }> = ({ onClose, onReleaseMp }) => {
  const save = useAdventureStore(s => s.save);
  const setParty = useAdventureStore(s => s.setParty);
  const releaseMonster = useAdventureStore(s => s.releaseMonster);
  // 「にがす」モード（2026-11-12）。モードのときに 下の子を タップすると、たしかめの まどが 出る
  const [releaseMode, setReleaseMode] = useState(false);
  const [releasing, setReleasing] = useState<string | null>(null);
  const [releaseMsg, setReleaseMsg] = useState<string | null>(null);
  const shards = useLevelCaps(s => s.shards);
  const party = getPartyMonsters(save);
  // ナンバーリーグの 中では 伝説・幻に 🚫 を つける（つかえない。止めるのは AdventureMode の startBattle）
  const inLeague = save.townId === LEAGUE_TOWN.id;
  // いま「いれかえる」対象として選んでいる手持ちのマス(0〜2)。null なら未選択。
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);

  /** 手持ちの2マス(どちらも埋まっているマス)を入れかえる */
  const swapSlots = (i: number, j: number) => {
    if (i === j) return;
    const next = save.party.slice();
    if (i < 0 || j < 0 || i >= next.length || j >= next.length) return;
    const tmp = next[i];
    next[i] = next[j];
    next[j] = tmp;
    setParty(next);
  };

  /** ◀▶ボタン: 左右のマスと順番を入れかえる(せんとうに出す子を選ぶときに使う) */
  const moveSlot = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= save.party.length) return;
    swapSlots(i, j);
  };

  const selectSlot = (i: number) => {
    setSelectedSlot(cur => (cur === i ? null : i));
  };

  /** 箱(つかまえたモンスター全部)をタップしたときの処理 */
  const pickFromBox = (uid: string) => {
    if (releaseMode) { setReleasing(uid); return; }
    if (selectedSlot === null) {
      // 選択中でなければ、いままでどおり タップで手持ちに出し入れ
      if (save.party.includes(uid)) {
        // 手持ちが0になると戦えなくなるので、1体は必ず残す
        if (save.party.length <= 1) return;
        setParty(save.party.filter(p => p !== uid));
      } else if (save.party.length < 3) {
        setParty([...save.party, uid]);
      }
      return;
    }

    const existingIndex = save.party.indexOf(uid);
    if (existingIndex !== -1) {
      // すでに手持ちにいる子を選んだ場合は、選んだマスと順番を入れかえる
      // (選んでいたのが「あき」マスなら、もう手持ちにいる子なので何もしない)
      if (selectedSlot < save.party.length) swapSlots(selectedSlot, existingIndex);
    } else if (selectedSlot < save.party.length) {
      // マスが埋まっている: その子と入れかえる(外れた子は箱に戻るだけ)
      const next = save.party.slice();
      next[selectedSlot] = uid;
      setParty(next);
    } else if (save.party.length < 3) {
      // 「あき」のマスを選んでいた: そのまま追加する
      setParty([...save.party, uid]);
    }
    setSelectedSlot(null);
  };

  const box = save.owned;

  return (
    <Panel title={`てもち  ${save.party.length} / 3`} onClose={onClose} accent="#0284c7">
      <p className="text-white/90 font-bold mb-1 text-sm sm:text-base">
        せんとうに 出るのは いちばん左の1体。タイプ相性は その子で 決まるよ。
      </p>
      <p className="text-white/70 font-bold mb-3 text-xs sm:text-sm">
        ◀▶ で 順番を いれかえられるよ。マスを タップしてから 下の「つかまえた モンスター」を
        タップすると、その子と いれかわるよ。
      </p>
      {inLeague && (
        <p data-testid="league-ban-note" className="mb-3 rounded-2xl bg-rose-600 px-4 py-2 text-sm sm:text-base font-black text-white">
          🚫 ナンバーリーグでは 伝説・幻の モンスターは つかえないよ
        </p>
      )}
      {selectedSlot !== null && (
        <div className="mb-3 flex items-center gap-2 rounded-2xl bg-amber-400/90 px-4 py-2">
          <p className="text-amber-950 font-black text-sm sm:text-base flex-1">
            {selectedSlot + 1}ばんめと いれかえる子を、下から タップしてね。
          </p>
          <button
            onClick={() => setSelectedSlot(null)}
            className="px-3 py-1.5 rounded-xl bg-white text-amber-900 font-black text-xs sm:text-sm active:scale-95"
          >
            やめる
          </button>
        </div>
      )}

      <div className="grid sm:grid-cols-3 gap-3 mb-6">
        {[0, 1, 2].map(i => {
          const p = party[i];
          const selected = selectedSlot === i;
          if (!p) {
            return (
              <button
                key={i}
                onClick={() => selectSlot(i)}
                className={`rounded-3xl border-4 border-dashed h-40 flex items-center justify-center font-black transition active:scale-95 ${
                  selected ? 'border-amber-400 bg-amber-400/10 text-amber-200' : 'border-white/40 text-white/60'
                }`}
              >
                あき{selected && '(ここに いれる)'}
              </button>
            );
          }
          const el = ELEMENTS[p.def.type];
          const st = statsAtLevel(p.def, p.owned.level);
          return (
            <div
              key={p.owned.uid}
              onClick={() => selectSlot(i)}
              className={`rounded-3xl bg-white p-3 border-4 shadow-lg cursor-pointer transition ${selected ? 'ring-4 ring-amber-400' : ''}`}
              style={{ borderColor: selected ? '#f59e0b' : el.color }}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <button
                  onClick={e => { e.stopPropagation(); moveSlot(i, -1); }}
                  disabled={i === 0}
                  className="px-2 py-1 rounded-lg bg-slate-100 disabled:opacity-30 text-slate-700 font-black text-sm active:scale-95"
                >
                  ◀
                </button>
                <span className="text-[10px] font-black text-slate-400">{i + 1}ばんめ</span>
                <button
                  onClick={e => { e.stopPropagation(); moveSlot(i, 1); }}
                  disabled={i === party.length - 1}
                  className="px-2 py-1 rounded-lg bg-slate-100 disabled:opacity-30 text-slate-700 font-black text-sm active:scale-95"
                >
                  ▶
                </button>
              </div>
              <div className="flex gap-2 items-center">
                <img
                  src={getMonsterSprite(spriteIdFor(save, p.owned))}
                  alt=""
                  style={p.owned.shiny ? { filter: 'drop-shadow(0 0 8px #facc15)' } : undefined}
                  className={`${p.def.rarity ? 'w-32 h-32' : 'w-20 h-20'} object-contain shrink-0`}
                  onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0.2'; }}
                />
                <div className="min-w-0">
                  <p className="font-black text-slate-800 text-lg truncate">
                    {displayNameFor(save, p.owned)}
                    {save.evolved.includes(p.owned.uid) && (
                      <span className="ml-1 text-xs text-amber-500">✦</span>
                    )}
                  </p>
                  <p className="text-xs font-bold text-slate-500">
                    Lv.{p.owned.level}
                    {shards && <span className="text-slate-400">（じょうげん {levelCapOf(p.def, shards)}）</span>}
                    {' '}／ こうげき {st.atk}
                  </p>
                  <span
                    className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-white text-[10px] font-black"
                    style={{ backgroundColor: el.color }}
                  >
                    {el.icon} {el.name}
                  </span>
                </div>
              </div>
              <div className="mt-2 h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-sky-400"
                  style={{ width: `${(p.owned.exp / expToNext(p.owned.level)) * 100}%` }}
                />
              </div>
              {shards && p.owned.level >= levelCapOf(p.def, shards) && (
                <p className="mt-1 text-[11px] font-black text-amber-600">
                  レベルの じょうげん！ {p.def.unit} の アプリで「かけら」を あつめると あがるよ
                </p>
              )}
              <p className="mt-1 text-[10px] font-bold text-slate-400">
                「{p.def.subtopic || p.def.unit}」の もんだいを とくと よく そだつ
              </p>
              <p className="mt-1 text-[11px] font-bold text-slate-500">
                とくせい {ABILITIES[p.def.ability].icon} {ABILITIES[p.def.ability].name}
              </p>
              {p.owned.shiny && <p className="mt-0.5 text-[11px] font-black text-yellow-600">✦ ひかりのこ（色ちがい）</p>}
              {p.owned.god && <p className="mt-0.5 text-[11px] font-black text-fuchsia-600">✦ GOD を のりこえた（HP・こうげき 1.2ばい）／しょうごう「ナンバーランドの神」</p>}
              {p.owned.hell && !p.owned.god && <p className="mt-0.5 text-[11px] font-black text-red-600">🔥 HELL を のりこえた（HP・こうげき 1.1ばい）</p>}
              {(p.owned.powers ?? []).map(pw => (
                <p key={pw.id} className="mt-0.5 text-[11px] font-black text-amber-600">
                  アビリティ {powerLabel(pw)}
                  <span className="block text-[10px] font-bold text-slate-400">{powerEffect(pw)}</span>
                </p>
              ))}
              {inLeague && bannedInLeague(p.def.id) && (
                <p data-testid="league-ban-party" className="mt-1 text-xs font-black text-rose-600">🚫 リーグでは つかえない</p>
              )}
              {i === 0 && (
                <p className="mt-1 text-[11px] font-black text-sky-600">せんとう</p>
              )}
            </div>
          );
        })}
      </div>

      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-white text-xl font-black">つかまえた モンスター({box.length})</h3>
        <button
          onClick={() => { setReleaseMode(v => !v); setReleaseMsg(null); }}
          className={`shrink-0 px-3 py-1.5 rounded-xl font-black text-xs sm:text-sm active:scale-95 ${releaseMode ? 'bg-rose-500 text-white' : 'bg-white/90 text-slate-700'}`}
        >
          {releaseMode ? 'にがすのを やめる' : '🕊 にがす'}
        </button>
      </div>
      {releaseMode && (
        <p className="mb-2 rounded-xl bg-rose-500/20 px-3 py-2 text-xs sm:text-sm font-bold text-rose-100">
          にがしたい子を タップしてね。にがすと MPが もらえるよ（アビリティが めずらしいほど 多い）。図鑑の「つかまえた」は のこるよ。
        </p>
      )}
      {releaseMsg && <p className="mb-2 rounded-xl bg-emerald-500/20 px-3 py-2 text-sm font-black text-emerald-100">{releaseMsg}</p>}
      <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-9 gap-2">
        {box.map(o => {
          // 伝説も箱に入るので MONSTER_DEX ではなく全体から引く
          const def = getMonster(o.defId);
          if (!def) return null;
          const inParty = save.party.includes(o.uid);
          const el = ELEMENTS[def.type];
          return (
            <button
              key={o.uid}
              onClick={() => pickFromBox(o.uid)}
              className={`rounded-2xl p-2 border-4 transition active:scale-95 ${inParty ? 'bg-sky-100' : 'bg-white'} ${
                selectedSlot !== null ? 'ring-2 ring-amber-300' : ''
              }`}
              style={{ borderColor: inParty ? '#0284c7' : el.color }}
            >
              <img
                src={getMonsterSprite(spriteIdFor(save, o))}
                alt=""
                style={o.shiny ? { filter: 'drop-shadow(0 0 8px #facc15)' } : undefined}
                className="w-full aspect-square object-contain"
                onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0.2'; }}
              />
              <p className="text-[11px] font-black text-slate-800 truncate">
                {displayNameFor(save, o)}
              </p>
              <p className="text-[10px] font-bold text-slate-500">Lv.{o.level}{shards ? `／${levelCapOf(def, shards)}` : ''}</p>
              {inLeague && bannedInLeague(def.id) && <p className="text-xs font-black text-rose-600">🚫 リーグ</p>}
              {(o.shiny || o.hell || o.god || (o.powers ?? []).length > 0) && (
                <p className="text-[10px] font-black text-amber-600 truncate" title={(o.powers ?? []).map(pw => `${powerLabel(pw)}（${powerEffect(pw)}）`).join('／')}>
                  {o.god && <span className="text-fuchsia-600">✦GOD </span>}
                  {o.hell && !o.god && <span className="text-red-600">🔥</span>}
                  {o.shiny && <span className="text-yellow-500">✦</span>}
                  {(o.powers ?? []).map(pw => `${POWERS[pw.id].icon}Lv${pw.lv}`).join(' ')}
                </p>
              )}
            </button>
          );
        })}
      </div>

      {/* にがす たしかめ（window.confirm は使わない：一部の端末で出ずに false になるため） */}
      {releasing && (() => {
        const o = save.owned.find(x => x.uid === releasing);
        const def = o ? getMonster(o.defId) : undefined;
        if (!o || !def) return null;
        const pws = o.powers ?? [];
        const mp = releaseMp(o);
        return (
          <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 p-4" onClick={() => setReleasing(null)}>
            <div className="w-full max-w-sm rounded-3xl bg-white p-5 text-center shadow-2xl" onClick={e => e.stopPropagation()}>
              <img src={getMonsterSprite(spriteIdFor(save, o))} alt="" className="mx-auto h-24 w-24 object-contain" />
              <p className="mt-1 text-lg font-black text-slate-800">{displayNameFor(save, o)} Lv.{o.level} を にがす？</p>
              {o.shiny && <p className="mt-1 text-sm font-black text-yellow-600">✦ ひかりのこ（色ちがい）</p>}
              {pws.length > 0
                ? pws.map(pw => <p key={pw.id} className="mt-1 text-sm font-black text-amber-600">{powerLabel(pw)}<span className="block text-xs font-bold text-slate-500">{powerEffect(pw)}</span></p>)
                : <p className="mt-1 text-sm font-bold text-slate-400">アビリティ なし</p>}
              <p className="mt-2 text-sm font-bold text-slate-600">にがすと MP {mp} もらえるよ。もう もどってこないよ。</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button onClick={() => setReleasing(null)} className="rounded-2xl bg-slate-200 py-3 font-black text-slate-700 active:scale-95">やめる</button>
                <button
                  onClick={() => {
                    const r = releaseMonster(o.uid);
                    setReleasing(null);
                    if (r.ok) {
                      onReleaseMp?.(r.mp);
                      setReleaseMsg(`${def.name} は げんきに かえっていった。MP ${r.mp} もらった！`);
                    } else {
                      setReleaseMsg('reason' in r ? r.reason : null);
                    }
                  }}
                  className="rounded-2xl bg-rose-500 py-3 font-black text-white active:scale-95"
                >
                  にがす
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </Panel>
  );
};

// ============================================================
// マップ(町の いどう)
// ============================================================

export const MapScreen: React.FC<{
  onClose: () => void;
  onTravel: (townId: string) => void;
  onLeague: () => void;
  lockedUnits: Set<string>;
  /** 町ごとの「あと どれだけ」。とじた町に、開く条件を1行で出す */
  unitProgress?: SanmonUnitProgress[];
  /** 町のスタミナ（kit の SANMON_UNITS の key → その町で使える分）。名乗っているときだけ */
  townStamina?: Record<string, number>;
  /** おためし・体験（端末の台帳）。とじた町の1行を 体験のきまり（れんしゅう・ふくしゅうで 3項目 熟達）で出す（2026-11-26） */
  trialLedger?: boolean;
}> = ({ onClose, onTravel, onLeague, lockedUnits, unitProgress, townStamina, trialLedger }) => {
  const save = useAdventureStore(s => s.save);
  const allBadges = TOWNS.every(t => save.badges.includes(t.id));
  const inLeague = save.townId === LEAGUE_TOWN.id;
  // 町ごとの わすれかけの数（名乗っている子だけ。サーバの期限）
  const { view: dueView } = useForgetting();
  const forgetByUnit = forgettingByUnit(dueView, unitOfSubtopic);

  return (
    <Panel title="ナンバーランド ちほう" onClose={onClose} accent="#16a34a">
      <p className="text-white/90 font-bold mb-3 text-sm sm:text-base">
        行きたい 町を えらぼう。バッジは 何番目から 集めてもいいよ。
      </p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {TOWNS.map(t => {
          const locked = lockedUnits.has(t.unit);
          const has = save.badges.includes(t.id);
          const el = ELEMENTS[t.type];
          const here = save.townId === t.id;
          return (
            <button
              key={t.id}
              disabled={locked}
              onClick={() => { onTravel(t.id); onClose(); }}
              className={`text-left rounded-3xl p-4 border-4 shadow-lg transition active:scale-95 ${
                locked ? 'bg-slate-700/70 border-slate-600' : 'bg-white'
              }`}
              style={{ borderColor: locked ? undefined : here ? '#facc15' : el.color }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className={`text-xl font-black truncate ${locked ? 'text-white/60' : 'text-slate-800'}`}>
                    {t.no}. {t.name}
                  </p>
                  <p className={`text-xs font-bold truncate ${locked ? 'text-white/40' : 'text-slate-500'}`}>
                    {t.subtitle}
                  </p>
                </div>
                {has && <span className="text-2xl shrink-0">🏅</span>}
              </div>
              <div className="mt-2 flex items-center gap-2 flex-wrap">
                <span
                  className="px-2.5 py-0.5 rounded-full text-white text-[11px] font-black"
                  style={{ backgroundColor: locked ? '#64748b' : el.color }}
                >
                  {el.icon} {el.name}
                </span>
                <span className={`text-[11px] font-bold ${locked ? 'text-white/50' : 'text-slate-500'}`}>
                  {t.unit}
                </span>
                {here && <span className="text-[11px] font-black text-amber-600">いまここ</span>}
                {!locked && (forgetByUnit[t.unit] ?? 0) > 0 && (
                  <span className="text-[11px] font-black text-amber-700" data-town-forgetting={forgetByUnit[t.unit]}>🍂 わすれかけ {forgetByUnit[t.unit]}</span>
                )}
                {townStamina && (() => {
                  const k = sanmonTownKeyOf(t.unit);
                  return k && k in townStamina
                    ? <span className={`text-[10px] font-black tabular-nums ${locked ? 'text-white/50' : 'text-slate-500'}`}>町のスタミナ {townStamina[k]}/{SANMON_RULES.townCap}</span>
                    : null;
                })()}
              </div>
              {locked && (() => {
                const u = unitProgress?.find(x => x.name === t.unit);
                if (trialLedger) {
                  // おためし・体験：SANMON の れんしゅう・ふくしゅうで、その町の項目を 3つ 熟達（5れんぞくノーミス）にすると ひらく。ひらくと その町の スタミナ 20
                  return (
                    <div className="mt-2">
                      <p className="text-xs font-black text-amber-300">
                        🔒 れんしゅう・ふくしゅうで {u?.practice?.need ?? SANMON_TRIAL_RULES.unlockMastered}項目 熟達（{SANMON_TRIAL_RULES.masteryStreak}れんぞくノーミス）：{Math.min(u?.practice?.have ?? 0, u?.practice?.need ?? SANMON_TRIAL_RULES.unlockMastered)}/{u?.practice?.need ?? SANMON_TRIAL_RULES.unlockMastered}
                      </p>
                    </div>
                  );
                }
                // 4つの条件を1行で（✓ はできた、数は いま/ひつよう）。条件が読めないときは 前と同じ1行
                const items = u?.practice ? [
                  ['練習', u.practice], ['テスト', u.test], ['階段', u.trial], ['ひとりで', u.days],
                ] as const : null;
                return (
                  <div className="mt-2">
                    <p className="text-xs font-black text-amber-300">
                      🔒 {u?.appTitle ? `「${u.appTitle}」で がんばると ひらく` : '単元の アプリで がんばると ひらく 町'}
                    </p>
                    {items && (
                      <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] font-bold">
                        {items.map(([label, m]) => m && (
                          <span key={label} className={m.done ? 'text-emerald-300' : 'text-white/70'}>
                            {m.done ? '✓' : '□'}{label} {Math.min(m.have, m.need)}/{m.need}{label === 'ひとりで' ? '日' : label === '階段' ? '段' : label === 'テスト' ? '回' : ''}
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                );
              })()}
              {has && !locked && (
                <p className="mt-2 text-xs font-black text-emerald-600">
                  {BADGE_NAMES[t.id]} かくとくずみ
                </p>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        <button
          onClick={() => { if (allBadges) { onLeague(); onClose(); } }}
          disabled={!allBadges}
          className={`w-full rounded-3xl p-6 border-4 font-black text-2xl sm:text-3xl shadow-xl transition active:scale-95 ${
            allBadges
              ? 'bg-gradient-to-r from-amber-400 to-rose-400 text-white border-white animate-pulse'
              : 'bg-slate-700/70 text-white/50 border-slate-600'
          }`}
        >
          👑 ナンバーリーグ
          <span className="block text-sm font-bold mt-1">
            {!allBadges
              ? `バッジ ${save.badges.length} / ${TOWNS.length} ―― ぜんぶ 集めると ちょうせんできる`
              : inLeague
                ? `いま 回廊の 中（${save.leagueProgress} / 5人）。町へ もどると 連勝は おわり`
                : save.champion
                  ? 'チャンピオン！ もう一度 5連戦に いどめる'
                  : 'さいごの回廊へ ―― 5人に つづけて 勝とう'}
            {allBadges && <span className="block">🚫 伝説・幻の モンスターは つかえないよ</span>}
          </span>
        </button>
      </div>
    </Panel>
  );
};

// ============================================================
// ショップ
// ============================================================

export const ShopScreen: React.FC<{
  onClose: () => void;
  mathPoints: number;
  onBuy: (item: ItemId, cost: number) => void;
  /** ガチャ（サンスウカプセル）を ひらく。ガチャは ショップの中からだけ回せる */
  onOpenGacha: () => void;
}> = ({ onClose, mathPoints, onBuy, onOpenGacha }) => {
  const save = useAdventureStore(s => s.save);
  const order: ItemId[] = ['ball', 'greatball', 'potion', 'revive', 'hintbook'];

  return (
    <Panel title={`ショップ  もっているMP: ${mathPoints}`} onClose={onClose} accent="#7c3aed">
      <button
        onClick={onOpenGacha}
        className="w-full mb-3 rounded-3xl bg-gradient-to-r from-pink-500 to-amber-400 p-4 text-left text-white shadow-lg flex items-center gap-4 active:scale-[0.99]"
      >
        <span className="text-5xl shrink-0">🎰</span>
        <span className="min-w-0 flex-1">
          <span className="block text-xl font-black">サンスウカプセル（ガチャ）</span>
          <span className="block text-xs font-bold opacity-90">
            {GACHA_RULES.mpCost} MPか コイン1まいで 1回。どうぐや モンスターの シールが 出るよ
          </span>
        </span>
      </button>
      <div className="grid sm:grid-cols-2 gap-3">
        {order.map(id => {
          const item = ITEMS[id];
          const can = mathPoints >= item.price;
          return (
            <div key={id} className="rounded-3xl bg-white p-4 border-4 border-violet-200 shadow-lg flex items-center gap-4">
              <span className="text-5xl shrink-0">{item.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="text-xl font-black text-slate-800">{item.name}</p>
                <p className="text-xs font-bold text-slate-500 leading-snug">{item.description}</p>
                <p className="text-sm font-black text-violet-600 mt-1">
                  {item.price} MP ／ もっている数 {save.items[id] ?? 0}
                </p>
              </div>
              <button
                onClick={() => can && onBuy(id, item.price)}
                disabled={!can}
                className="shrink-0 px-5 py-3 rounded-2xl bg-violet-500 disabled:bg-slate-300 text-white font-black text-lg active:scale-95"
              >
                かう
              </button>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-white/80 font-bold text-sm">
        MPは バトルに かったり、れんしゅうモードで もんだいを といたり すると たまるよ。
      </p>
    </Panel>
  );
};


// ============================================================
// トレーナーカード(ステータス)
// ============================================================

const RARITY_STYLE: Record<string, string> = {
  common: 'bg-slate-100 text-slate-700 border-slate-300',
  rare: 'bg-sky-100 text-sky-800 border-sky-400',
  epic: 'bg-violet-100 text-violet-800 border-violet-400',
  legendary: 'bg-amber-100 text-amber-800 border-amber-400',
};

export const TrainerCardScreen: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const save = useAdventureStore(s => s.save);
  const st = adventureStats(save);
  const rank = adventureRank(save);
  const earned = earnedAdventureTitles(save);
  const earnedIds = new Set(earned.map(t => t.id));
  const next = nextAdventureTitles(save, 3);

  const rows: Array<[string, string, number, number | null]> = [
    ['🏅', 'バッジ', st.badges, TOWNS.length],
    ['📕', 'ずかん(つかまえた)', st.caught, st.dexTotal],
    ['👀', 'ずかん(出会った)', st.seen, st.dexTotal],
    ['⚔', 'かったトレーナー', st.trainersBeaten, null],
    ['✏️', 'せいかいした問題', st.correct, null],
    ['🗺', 'おとずれた町', st.towns, TOWNS.length],
    ['⭐', '手持ちの最高レベル', st.maxLevel, null],
  ];

  return (
    <Panel title="トレーナーカード" onClose={onClose} accent="#0f766e">
      {/* ランク */}
      <div className="rounded-3xl bg-white p-4 sm:p-5 shadow-lg border-4 border-teal-300 mb-4">
        <div className="flex items-center gap-4">
          <img
            src={getPlayerSprite(save.appearance, 'front')}
            alt=""
            className="w-20 h-20 sm:w-28 sm:h-28 object-contain shrink-0"
            onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0.2'; }}
          />
          <div className="min-w-0 flex-1">
            <p className="text-2xl sm:text-3xl font-black text-slate-800 truncate">
              {save.playerName || 'なまえなし'}
            </p>
            <p className="text-sm font-black text-teal-700 mt-0.5">
              トレーナーランク {rank.level} ／ {rank.name}
            </p>
            {earned.length > 0 && (
              <p className="text-xs font-bold text-slate-500 mt-1">
                いまの称号: {earned[earned.length - 1].icon} {earned[earned.length - 1].name}
              </p>
            )}
            <div className="mt-2 h-3 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-teal-400 to-emerald-400 transition-all"
                style={{ width: `${Math.min(100, rank.progress * 100)}%` }}
              />
            </div>
            <p className="text-[11px] font-bold text-slate-400 mt-0.5 text-right">
              {rank.nextPoints === null
                ? `${rank.points} ポイント(さいこうランク)`
                : `${rank.points} / ${rank.nextPoints} ポイント`}
            </p>
          </div>
        </div>
      </div>

      {/* ステータス */}
      <div className="grid sm:grid-cols-2 gap-2 mb-4">
        {rows.map(([icon, label, cur, max]) => (
          <div key={label} className="rounded-2xl bg-white p-3 shadow flex items-center gap-3">
            <span className="text-2xl shrink-0">{icon}</span>
            <span className="flex-1 text-sm font-bold text-slate-600 truncate">{label}</span>
            <span className="text-lg font-black text-slate-800 shrink-0">
              {cur}{max !== null && <span className="text-sm text-slate-400"> / {max}</span>}
            </span>
          </div>
        ))}
      </div>

      {/* つぎの称号 */}
      {next.length > 0 && (
        <>
          <h3 className="text-white text-lg font-black mb-2">もうすこしで もらえる 称号</h3>
          <div className="grid sm:grid-cols-3 gap-2 mb-4">
            {next.map(({ def, current }) => (
              <div key={def.id} className="rounded-2xl bg-white/95 p-3 shadow">
                <p className="font-black text-slate-800 text-sm">{def.icon} {def.name}</p>
                <p className="text-[11px] font-bold text-slate-500 mt-0.5">{def.description}</p>
                <div className="mt-1.5 h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.min(100, (current / def.value) * 100)}%` }}
                  />
                </div>
                <p className="text-[10px] font-bold text-slate-400 text-right mt-0.5">
                  {current} / {def.value}
                </p>
              </div>
            ))}
          </div>
        </>
      )}

      {/* 称号一覧 */}
      <h3 className="text-white text-lg font-black mb-2">
        称号 {earned.length} / {ADVENTURE_TITLES.length}
      </h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
        {ADVENTURE_TITLES.map(t => {
          const got = earnedIds.has(t.id);
          return (
            <div
              key={t.id}
              className={`rounded-2xl p-3 border-4 ${got ? RARITY_STYLE[t.rarity] : 'bg-slate-800/60 text-white/40 border-slate-700'}`}
            >
              <p className="font-black text-sm truncate">
                {got ? `${t.icon} ${t.name}` : '？？？'}
              </p>
              <p className="text-[11px] font-bold opacity-80 mt-0.5 leading-snug">
                {t.description}
              </p>
            </div>
          );
        })}
      </div>
    </Panel>
  );
};
