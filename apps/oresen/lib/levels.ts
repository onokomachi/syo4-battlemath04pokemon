// このファイルは単元アプリ syo4-oresenngurafutohyou の src/lib/levels.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 単元「折れ線グラフと表」の レベル表。ここが 記録の名前（skillId）の 正本。
 * 記録する skillId は、カタログ（learning-app-kit/catalog）の skill_id と 同じ文字列にする。
 * 前に 何も 足さない（モジュールの 接頭辞は skillId の はじめの 1語＝ yomi-value の yomi）。
 *
 * sanmon＝SANMON の「折れ線グラフと表」の町の 6項目（constants.ts の graph）の どれに あたるか。
 * 6項目が すべて どこかの レベルに 入っていることを scripts/verify-problems.ts が 確かめる。
 */
export type ModuleKey = 'yomi' | 'henka' | 'kaku' | 'kufuu' | 'erabu' | 'hyou';

/** 1問の 解答画面の 種類（同じ 画面を 練習・本番テスト・実力の階段・ボス戦で つかう） */
export type RoundKind = 'q' | 'seg' | 'plot' | 'tally';

export const SANMON_ITEMS = [
  '折れ線グラフのよみとり', '変わり方の大きさ', 'グラフのくふう', '二次元表のよみとり', '二次元表に整理する', '組み合わせグラフ',
] as const;
export type SanmonItem = (typeof SANMON_ITEMS)[number];

export interface LevelDef {
  id: string;
  module: ModuleKey;
  label: string;
  desc: string;
  kind: RoundKind;
  sanmon: SanmonItem;
}

const L = (id: string, module: ModuleKey, label: string, desc: string, sanmon: SanmonItem, kind: RoundKind = 'q'): LevelDef =>
  ({ id, module, label, desc, kind, sanmon });

export const MODULE_TITLES: Record<ModuleKey, { title: string; subtitle: string; desc: string }> = {
  yomi: { title: 'グラフを よもう', subtitle: '題・じく・1目もり。ある時の 数や 差を 読もう', desc: '折れ線グラフの 読みとり' },
  henka: { title: '変わり方を みよう', subtitle: 'ふえる？ へる？ いちばん 変わったのは どこ？', desc: '変わり方・線の かたむき' },
  kaku: { title: 'グラフを かこう', subtitle: '1目もりを きめて、点を うって、線で むすぼう', desc: '折れ線グラフを かく' },
  kufuu: { title: 'グラフの くふう', subtitle: '波線（〰）の グラフ・目もりの ちがう グラフ', desc: '波線・目もりの ちがう グラフ' },
  erabu: { title: 'えらぶ・組み合わせ', subtitle: '棒と 折れ線の 使い分け・左右の じく', desc: '使い分け・組み合わせグラフ' },
  hyou: { title: '表に まとめよう', subtitle: '2つの 見方で かぞえて、合計を たしかめよう', desc: '二次元の 表' },
};

export const MODULE_LEVELS: Record<ModuleKey, LevelDef[]> = {
  yomi: [
    L('yomi-axis', 'yomi', '題・じく・単位', 'グラフの 題や たて・横の じくが 表す ものを 読もう', '折れ線グラフのよみとり'),
    L('yomi-tick', 'yomi', '1目もりは いくつ？', '1目もりの 大きさを 自分で 見つけよう', '折れ線グラフのよみとり'),
    L('yomi-value', 'yomi', 'ある時の 数を 読む', '目もりを 数えて、点の 高さを 読もう', '折れ線グラフのよみとり'),
    L('yomi-maxmin', 'yomi', 'いちばん 高い・低い 時', 'いちばん 大きい・小さい 時を 見つけよう', '折れ線グラフのよみとり'),
    L('yomi-diff', 'yomi', '2つの 時の ちがい', 'ふえた 数・へった 数を 求めよう', '折れ線グラフのよみとり'),
    L('yomi-word', 'yomi', '文章題（気温・体温・成長・人数）', 'グラフから 場面を 考えよう', '折れ線グラフのよみとり'),
  ],
  henka: [
    L('henka-trend', 'henka', 'ふえる？ へる？ 変わらない？', '区間ごとの 変わり方を 言おう', '変わり方の大きさ'),
    L('henka-tap', 'henka', '変わり方が 大きい（小さい）区間', '線を タップして 見つけよう', '変わり方の大きさ', 'seg'),
    L('henka-slope', 'henka', '線の かたむきと 変わり方', 'かたむきが 急な ところは どうなる？', '変わり方の大きさ'),
    L('henka-amount', 'henka', '変わった 量は いくつ？', 'いちばん 変わった 区間の 量を 求めよう', '変わり方の大きさ'),
    L('henka-word', 'henka', '文章題（変わり方）', 'グラフから 変わり方を 読みとろう', '変わり方の大きさ'),
  ],
  kaku: [
    L('kaku-scale', 'kaku', '1目もりを きめよう', 'データが のる 目もりを えらぼう・まちがった 目もりを 見つけよう', 'グラフのくふう'),
    L('kaku-dots', 'kaku', '点を うとう', '表の とおりに 方眼を タップして 点を うとう', '折れ線グラフのよみとり', 'plot'),
    L('kaku-line', 'kaku', '点を うって 線で むすぼう', '点を うったら、左から じゅんに 線で むすぼう', '折れ線グラフのよみとり', 'plot'),
    L('kaku-full', 'kaku', '目もり → 点 → 線 → 題', 'グラフを はじめから さいごまで かこう', '折れ線グラフのよみとり', 'plot'),
    L('kaku-use', 'kaku', 'かいて 読もう（活用）', '表から グラフを かいて、変わり方を 読もう', '変わり方の大きさ', 'plot'),
  ],
  kufuu: [
    L('kufuu-wave', 'kufuu', '波線（〰）の グラフを 読む', '0から はじまらない グラフを 読もう', 'グラフのくふう'),
    L('kufuu-omit', 'kufuu', 'どこを 省くと よい？', '変わり方が 見やすい 目もりを えらぼう', 'グラフのくふう'),
    L('kufuu-two', 'kufuu', '目もりの ちがう 2つの グラフ', 'かたむきだけで くらべない', 'グラフのくふう'),
    L('kufuu-word', 'kufuu', '文章題（グラフの くふう）', '目もりに 気をつけて 考えよう', 'グラフのくふう'),
  ],
  erabu: [
    L('erabu-choose', 'erabu', '棒グラフ？ 折れ線グラフ？', '調べたい ことに 合う グラフを えらぼう', '組み合わせグラフ'),
    L('erabu-axis', 'erabu', '左右の じくを 見わけよう', '折れ線と 棒は どちらの 目もりで 読む？', '組み合わせグラフ'),
    L('erabu-combo', 'erabu', '組み合わせグラフを 読む', '気温（折れ線）と 降水量（棒）を 読もう', '組み合わせグラフ'),
    L('erabu-explain', 'erabu', '正しい 説明は どれ？', 'グラフ・表の 見方を 説明した 文を えらぼう', '組み合わせグラフ'),
    L('erabu-word', 'erabu', '文章題（組み合わせグラフ）', '2つの グラフを つなげて 考えよう', '組み合わせグラフ'),
  ],
  hyou: [
    L('hyou-read', 'hyou', '二次元の 表を 読む', 'たて・横の 見方で ますを 読もう', '二次元表のよみとり'),
    L('hyou-find', 'hyou', 'いちばん 多い 組・合計の 確かめ', '表から 気づいた ことを 言おう', '二次元表のよみとり'),
    L('hyou-total', 'hyou', '合計・あいている ますを 求める', 'たて・横の 合計から 考えよう', '二次元表に整理する'),
    L('hyou-tally', 'hyou', 'カードを 数えて 表に まとめる', '1まいずつ 表の ますに 数えよう（正の字）', '二次元表に整理する', 'tally'),
    L('hyou-word', 'hyou', '文章題（人数の 表）', '表を つかって 人数を 考えよう', '二次元表のよみとり'),
  ],
};

export const ALL_LEVELS: LevelDef[] = (Object.keys(MODULE_LEVELS) as ModuleKey[]).flatMap((m) => MODULE_LEVELS[m]);
export const LEVEL_BY_ID: Record<string, LevelDef> = Object.fromEntries(ALL_LEVELS.map((l) => [l.id, l]));
export const levelKind = (id: string): RoundKind => LEVEL_BY_ID[id]?.kind ?? 'q';
