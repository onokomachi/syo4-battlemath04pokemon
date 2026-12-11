// このファイルは単元アプリ syo4-ookiikazunosikumi の src/lib/levels.ts の写し（scripts/sync-app-sources.mjs）。手で直さない。
/**
 * 単元「大きい数のしくみ」の レベル表。ここが 記録の名前（skillId）の 正本。
 * 記録する skillId は、カタログ（learning-app-kit/catalog）の skill_id と 同じ文字列にする。
 * 前に 何も 足さない（モジュールの 接頭辞は skillId の はじめの 1語＝ yomi-oku の yomi）。
 */
export type ModuleKey = 'yomi' | 'shikumi' | 'suuchoku' | 'bai' | 'kurabe' | 'keisan';

/** 1問の 解答画面の 種類（同じ 画面を 練習・本番テスト・実力の階段・ボス戦で つかう） */
export type RoundKind = 'q' | 'table' | 'place' | 'cards' | 'hissan' | 'kufuu';

export interface LevelDef {
  id: string;
  module: ModuleKey;
  label: string;
  desc: string;
  kind: RoundKind;
}

const L = (id: string, module: ModuleKey, label: string, desc: string, kind: RoundKind = 'q'): LevelDef => ({ id, module, label, desc, kind });

export const MODULE_TITLES: Record<ModuleKey, { title: string; subtitle: string; desc: string }> = {
  yomi: { title: '大きい数の よみかき', subtitle: '万・億・兆。0の位も わすれずに', desc: '万・億・兆の 数を 読む・書く' },
  shikumi: { title: '数の しくみ', subtitle: '何の位？ いくつ分？ いろいろな 見方', desc: '位・いくつ分・いろいろな見方' },
  suuchoku: { title: '数直線', subtitle: '1目もりの 大きさを たしかめよう', desc: '億・兆の 数直線を 読む・かく' },
  bai: { title: '10倍と 10分の1', subtitle: '数字が 位ごと ずれるよ', desc: '10倍・100倍・1000倍・10分の1' },
  kurabe: { title: 'くらべる・数づくり', subtitle: '大きい順・カードで 整数づくり', desc: '大小のくらべ方・カードで数づくり' },
  keisan: { title: '大きい数の 計算', subtitle: 'たし算・ひき算・かけ算・筆算', desc: '億・兆の計算・3けた×3けたの筆算' },
};

export const MODULE_LEVELS: Record<ModuleKey, LevelDef[]> = {
  yomi: [
    L('yomi-man', 'yomi', '万までの 数', '数字を 読む・漢字の 数を 数字で 書く'),
    L('yomi-oku', 'yomi', '億の 数', '0が ある 数も 読んだり 書いたり しよう'),
    L('yomi-chou', 'yomi', '兆の 数', '4けたごとに 区切って 兆まで'),
    L('yomi-table', 'yomi', '位取り表に 書こう', '漢字の 数を 位取り表の ますに 入れよう', 'table'),
    L('yomi-word', 'yomi', '人口・予算を 数字で', '文章の 数を 数字で 書こう'),
  ],
  shikumi: [
    L('shikumi-place', 'shikumi', '何の位？ □の位の 数字', '位の 名前と 数字を 見つけよう'),
    L('shikumi-sum', 'shikumi', '合わせた 数', '1億を 3こ、1000万を 5こ… 合わせた 数は？'),
    L('shikumi-collect', 'shikumi', '何こ 集めた 数？', '1000万を 何こ 集めた 数かな'),
    L('shikumi-view', 'shikumi', 'いろいろな 見方', '1兆は 1000億の 何こ分？ 1億は 1万の 何倍？'),
    L('shikumi-word', 'shikumi', '文章題（人口・予算）', '数の しくみを つかって 考えよう'),
    L('shikumi-explain', 'shikumi', '正しい 説明は どれ？', '数の しくみを 説明した 文を えらぼう'),
  ],
  suuchoku: [
    L('suuchoku-read', 'suuchoku', '目もりを 読もう', '億・兆の 数直線の ↓は いくつ？'),
    L('suuchoku-place', 'suuchoku', '点を おこう', '目もりを タップして 数の 場所を しめそう', 'place'),
    L('suuchoku-scale', 'suuchoku', '1目もりは いくつ？', '1目もりの 大きさを 自分で 見つけよう'),
  ],
  bai: [
    L('bai-10', 'bai', '10倍・100倍・1000倍', '位が 左へ ずれるよ'),
    L('bai-tenth', 'bai', '10分の1・100分の1', '位が 右へ ずれるよ'),
    L('bai-mix', 'bai', 'もとの数・何倍？', '10倍や 10分の1から もとの数を 見つけよう'),
    L('bai-word', 'bai', '文章題（10倍・10分の1）', '場面から 考えよう'),
  ],
  kurabe: [
    L('kurabe-sign', 'kurabe', '数の 大小（けた数が ちがう）', '＞ ＜ を えらぼう'),
    L('kurabe-sign2', 'kurabe', '数の 大小（けた数が 同じ）', '上の位から 順に くらべよう'),
    L('kurabe-make', 'kurabe', 'カードで いちばん 大きい・小さい数', '0〜9の カードを ならべよう', 'cards'),
    L('kurabe-near', 'kurabe', '○に いちばん 近い数', 'カードで ○に 近い数を つくろう', 'cards'),
    L('kurabe-cond', 'kurabe', '条件つきの 数づくり', '偶数・5の倍数の 数を つくろう', 'cards'),
  ],
  keisan: [
    L('keisan-unit', 'keisan', '億・兆の たし算・ひき算', '3億＋5億 のように 単位で 考えよう'),
    L('keisan-addsub', 'keisan', '単位が ちがう たし算・ひき算', '2兆−8000億 を 数字で 書こう'),
    L('keisan-mul', 'keisan', '○万×○・○億×○', '万・億を ひとまとまりと 見よう'),
    L('keisan-kufuu', 'keisan', '0の ある かけ算の くふう', '3600×250 を くふうして 計算', 'kufuu'),
    L('keisan-hissan', 'keisan', '3けた×3けたの 筆算', '部分積を 位ごと ずらして 書こう', 'hissan'),
    L('keisan-word', 'keisan', '文章題（予算・人口）', '式を 考えて 計算しよう'),
  ],
};

export const ALL_LEVELS: LevelDef[] = (Object.keys(MODULE_LEVELS) as ModuleKey[]).flatMap((m) => MODULE_LEVELS[m]);
export const LEVEL_BY_ID: Record<string, LevelDef> = Object.fromEntries(ALL_LEVELS.map((l) => [l.id, l]));
export const levelKind = (id: string): RoundKind => LEVEL_BY_ID[id]?.kind ?? 'q';
