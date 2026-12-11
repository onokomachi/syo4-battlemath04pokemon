// このファイルは単元アプリ syo4-kakunoookisa の src/lib/levels.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 単元「角の大きさ」の レベル表。ここが 記録の名前（skillId）の 正本。
 * 記録する skillId は、カタログ（learning-app-kit/catalog）の skill_id と 同じ文字列にする。
 * 前に 何も 足さない（モジュールの 接頭辞は skillId の はじめの 1語＝ hakaru-read の hakaru）。
 *
 * SANMON「角の大きさ」の 町の 4項目との 対応:
 *   分度器と角 → hakaru-*／交わる直線の角 → keisan-cross／180°をこえる角 → ookii-*／三角じょうぎの角 → jougi-*
 */
export type ModuleKey = 'imi' | 'hakaru' | 'ookii' | 'kaku' | 'jougi' | 'keisan';

/** 1問の 解答画面の 種類（同じ 画面を 練習・本番テスト・実力の階段・ボス戦で つかう） */
export type RoundKind = 'q' | 'measure' | 'draw';

export interface LevelDef {
  id: string;
  module: ModuleKey;
  label: string;
  desc: string;
  kind: RoundKind;
}

const L = (id: string, module: ModuleKey, label: string, desc: string, kind: RoundKind = 'q'): LevelDef => ({ id, module, label, desc, kind });

export const MODULE_TITLES: Record<ModuleKey, { title: string; subtitle: string; desc: string }> = {
  imi: { title: '角の 大きさとは', subtitle: '辺の ひらきぐあい・直角いくつ分', desc: '角の 大きさ・直角・半回転・1回転' },
  hakaru: { title: '分度器で はかる', subtitle: '中心・0°の 線・内がわ外がわ', desc: '分度器の つかい方・目もりの 読み方' },
  ookii: { title: '180°より 大きい 角', subtitle: '180°＋○° と 360°−○°', desc: '大きい 角の 求め方' },
  kaku: { title: '角を かく', subtitle: '分度器で かく・三角形を かく', desc: '角・大きい角・三角形の かき方' },
  jougi: { title: '三角じょうぎの 角', subtitle: '30°・60°・45°を くみあわせよう', desc: 'ならべた 角・重ねた 角' },
  keisan: { title: '計算で 求める', subtitle: '一直線・向かい合う角・1回転・時計', desc: '角の 計算・文章題' },
};

export const MODULE_LEVELS: Record<ModuleKey, LevelDef[]> = {
  imi: [
    L('imi-hiraki', 'imi', '角の 大きさ くらべ', '辺の ひらきぐあいで くらべよう'),
    L('imi-nagasa', 'imi', '辺の 長さと 角', '辺を のばしたら 角は 大きくなる？'),
    L('imi-choku', 'imi', '直角 いくつ分', '90°・180°・270°・360° を 直角で 考えよう'),
    L('imi-kaiten', 'imi', '半回転・1回転', '180°と 360°の 角を 見わけよう'),
    L('imi-kentou', 'imi', '見当づけ', '直角より 大きい？ およそ 何度？'),
    L('imi-explain', 'imi', '正しい 説明は どれ？', '角の 大きさの 説明を えらぼう'),
  ],
  hakaru: [
    L('hakaru-scale', 'hakaru', '内がわ？ 外がわ？', '0°の 線から 数える 目もりを えらぼう'),
    L('hakaru-read', 'hakaru', '目もりを 読もう', '分度器の 目もりを 読んで 答えよう'),
    L('hakaru-measure', 'hakaru', '分度器を あわせて はかろう', '中心・0°の 線・目もりを じゅんに きめよう', 'measure'),
    L('hakaru-order', 'hakaru', 'はかる 手順', '分度器で はかる じゅんばんを えらぼう'),
  ],
  ookii: [
    L('ookii-plus', 'ookii', '180°＋○°', '一直線より 大きい 角を 求めよう'),
    L('ookii-minus', 'ookii', '360°−○°', '1回転から のこりを 求めよう'),
    L('ookii-which', 'ookii', '式を えらぼう', '大きい 角を 求める 式は どれ？'),
    L('ookii-measure', 'ookii', '分度器と 計算', '小さい 角を はかって 大きい 角を 求めよう'),
  ],
  kaku: [
    L('kaku-angle', 'kaku', '角を かこう', '分度器で 指定の 角を かこう', 'draw'),
    L('kaku-reflex', 'kaku', '180°より 大きい 角を かこう', '180°＋○° や 360°−○° で かこう', 'draw'),
    L('kaku-tri', 'kaku', '三角形を かこう', '1つの 辺と 両はしの 角から かこう', 'draw'),
    L('kaku-order', 'kaku', 'かき方の 手順', 'かく じゅんばんを えらぼう'),
  ],
  jougi: [
    L('jougi-know', 'jougi', '三角じょうぎの 角', '30°・60°・90° と 45°・45°・90°'),
    L('jougi-add', 'jougi', 'ならべた 角', '2まいを ならべて できる 角'),
    L('jougi-sub', 'jougi', '重ねた 角', '2まいを 重ねて できる 角'),
    L('jougi-make', 'jougi', 'つくれる 角は？', '組み合わせて つくれる 角を えらぼう'),
  ],
  keisan: [
    L('keisan-line', 'keisan', '一直線（180°−○°）', '一直線の 角から のこりを 求めよう'),
    L('keisan-cross', 'keisan', '向かい合う 角', '交わる 2本の 直線の 角を 求めよう'),
    L('keisan-around', 'keisan', '1回転（360°−○°）', '1点の まわりの 角を 求めよう'),
    L('keisan-clock', 'keisan', '時計の はり', '長針と 短針の 角を 求めよう'),
    L('keisan-word', 'keisan', '文章題（時計・道・ドア）', '図を 見て 式を 考えよう'),
  ],
};

export const ALL_LEVELS: LevelDef[] = (Object.keys(MODULE_LEVELS) as ModuleKey[]).flatMap((m) => MODULE_LEVELS[m]);
export const LEVEL_BY_ID: Record<string, LevelDef> = Object.fromEntries(ALL_LEVELS.map((l) => [l.id, l]));
export const levelKind = (id: string): RoundKind => LEVEL_BY_ID[id]?.kind ?? 'q';
