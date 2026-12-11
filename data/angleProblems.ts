/**
 * data/angleProblems.ts — 単元「角の大きさ」(東書4上④)
 *
 * 学習アプリの性質上、分度器での実測・作図はできないため出題しない。
 * かわりにテスト頻出の以下の形式を厚くする:
 *  - 三角じょうぎ2まいの角の知識(90°,60°,30° / 90°,45°,45°)
 *  - 三角じょうぎを組み合わせた・重ねた角の計算(75°,105°,135°,15°など)
 *  - 直角何こ分・1回転/半回転などの角の量感
 *  - 見当づけ(直角とくらべて大きい/小さい) — 実測せず判断できる2択
 *  - 180°をこえる角は「のこりの角」を問題文で示し、計算で求める形式
 */
import type { Problem } from '../types';
import { appRound } from './appRounds';
import {
  angleSvg,
  crossingLinesSvg,
  sankakuJougiAddSvg,
  sankakuJougiOnLineSvg,
  sankakuJougiSingleSvg,
  sankakuJougiSubSvg,
  type JougiCorner,
  type JougiKind,
} from '../utils/mathSvg';

interface TextExtra {
  svg?: string;
  options?: string[];
  multiple?: boolean;
  hint?: string | string[];
}

const t = (question: string, answer: string, extra?: TextExtra): Problem => ({
  type: 'text',
  data: { question, ...extra },
  answer,
});

// ---- 交わる直線の角(となり合う角・向かい合う角) ----
const majiwaru: Problem[] = [
  ...([
    [140, true, 40], [140, false, 140], [120, true, 60], [60, false, 60], [110, true, 70], [75, false, 75],
    [100, true, 80], [100, false, 100], [130, true, 50], [130, false, 130], [150, true, 30], [150, false, 150],
    [95, true, 85], [95, false, 95], [65, true, 115], [65, false, 65], [125, true, 55], [125, false, 125],
  ] as const).map(
    ([given, adjacent, ans]) =>
      t(`2本の直線が 交わっています。${given}°の角の ${adjacent ? 'となり' : '向かい'}にある「あ」の角度は 何度ですか。`, String(ans), {
        svg: crossingLinesSvg(given, adjacent),
        hint: adjacent
          ? ['一直線の角は 180°だよ。', `180 − ${given} を 計算しよう。となり合う角と あわせて 180°に なるよ。`]
          : ['向かい合う角(対頂角)は 同じ大きさだよ。', '図で「あ」と 向かい合っている角を さがそう。'],
      }),
  ),
  t('1回転の角は 何度ですか。', '360', {
    hint: ['ぐるっと 1回転で 360°。半回転(一直線)は 180°だね。'],
  }),
  t('半回転(一直線)の角は 何度ですか。', '180', {
    hint: ['1回転(360°)の 半分だよ。'],
  }),
];

// ---- 分度器と角(知識・量感。実測は出題しない) ----
const bundoki: Problem[] = [
  // -- 分度器・角の基本知識 --
  t('直角は 何度ですか。', '90', {
    hint: ['三角じょうぎの かどの 角だね。'],
  }),
  t('分度器で 角を はかるとき、まず 何を あわせますか。', '分度器の中心を角の頂点に', {
    options: ['分度器の中心を角の頂点に', '分度器のはしを線のはしに', '分度器の90°を線に'],
    hint: ['中心を 頂点に、0°の線を へんに あわせて よむよ。'],
  }),
  t('半直線とは 何ですか。', '一方にだけ限りなくのびる直線', {
    options: ['一方にだけ限りなくのびる直線', '両方に限りなくのびる直線', '長さが決まっている直線'],
    hint: ['「半」は かたほうだけ という意味だよ。'],
  }),
  t('角の大きさは 何によって 決まりますか。', '辺の開き具合', {
    options: ['辺の開き具合', '辺の長さ', '頂点の位置'],
    hint: ['辺が どれだけ 開いているかで 角の大きさが 決まるよ。辺の長さは 関係ないよ。'],
  }),
  t('90°より小さい角を 何といいますか。', '鋭角', {
    options: ['鋭角', '鈍角', '直角'],
    hint: ['「鋭い」角、つまり とがった 角だよ。'],
  }),
  t('90°より大きく180°より小さい角を 何といいますか。', '鈍角', {
    options: ['鈍角', '鋭角', '直角'],
    hint: ['「鈍い」角、つまり ひらいた 角だよ。'],
  }),
  // -- 直角何こ分(テスト頻出の量感問題) --
  t('180°は 直角 何こ分ですか。', '2', {
    hint: ['直角は 90°。180 の 中に 90 が いくつ 入るかな？'],
  }),
  t('270°は 直角 何こ分ですか。', '3', {
    hint: ['直角は 90°。270 の 中に 90 が いくつ 入るかな？'],
  }),
  t('360°(1回転)は 直角 何こ分ですか。', '4', {
    hint: ['直角は 90°。360 の 中に 90 が いくつ 入るかな？'],
  }),
  t('直角 2こ分の角は 何度ですか。', '180', {
    hint: ['90 + 90 を 計算しよう。一直線の角に なるね。'],
  }),
  t('直角 3こ分の角は 何度ですか。', '270', {
    hint: ['90 × 3 を 計算しよう。'],
  }),
  t('直角 4こ分の角は 何度ですか。', '360', {
    hint: ['90 × 4 を 計算しよう。ちょうど 1回転だね。'],
  }),
  // -- 見当づけ(実測せず、直角とくらべて判断する2択) --
  ...([
    [130, '大きい'], [50, '小さい'], [160, '大きい'], [30, '小さい'], [110, '大きい'], [70, '小さい'],
  ] as const).map(([deg, ans]) =>
    t('図の角は、直角(90°)より 大きいですか、小さいですか。', ans, {
      svg: angleSvg(deg, { showLabel: false, label: '?' }),
      options: ['大きい', '小さい'],
      hint: ['直角(90°)は 三角じょうぎの かどの 角。それより ひらいているか どうかを 見よう。'],
    })),
  // -- 単位の知識 --
  t('角の大きさを 表す単位「°」は 何と よみますか。', '度', {
    options: ['度', 'ど・分', 'センチ'],
    hint: ['「90°」は「90度」と よむよ。'],
  }),
  t('1回転(360°)を 360等分した 1つ分の角の大きさは どれですか。', '1°', {
    options: ['1°', '10°', '90°'],
    hint: ['360° ÷ 360 を 計算しよう。'],
  }),
];

// ---- 180°をこえる角(のこりの角を示して計算で求める) ----
const koeruKaku: Problem[] = [
  // 形式A: 小さいほうの角を示し、360°からひく
  ...([
    [130, 230], [110, 250], [155, 205], [60, 300], [40, 320],
    [170, 190], [145, 215], [135, 225], [100, 260], [90, 270],
  ] as const).map(
    ([small, ans]) =>
      t(`図で、小さいほうの角は ${small}°です。ぐるっとまわった 大きいほうの角「き」は 何度ですか。`, String(ans), {
        svg: angleSvg(ans, { showLabel: false, label: 'き' }),
        hint: [
          '1回転は 360°。ぜんぶから 小さいほうの角を ひけば いいね。',
          `360 − ${small} を 計算しよう。`,
        ],
      }),
  ),
  // 形式B: 一直線(180°)からさらに開いた分をたす
  ...([
    [50, 230], [70, 250], [25, 205], [15, 195], [35, 215],
    [45, 225], [80, 260], [120, 300], [140, 320], [160, 340],
  ] as const).map(
    ([extra, ans]) =>
      t(`図の「き」の角は、一直線(180°)から さらに ${extra}°ひらいた角です。「き」の角度は 何度ですか。`, String(ans), {
        svg: angleSvg(ans, { showLabel: false, label: 'き' }),
        hint: [
          '一直線の角(180°)に、ひらいた分を たせば いいね。',
          `180 + ${extra} を 計算しよう。`,
        ],
      }),
  ),
];

// ---- 三角じょうぎの角(2まいの角の知識+組み合わせ・重ね合わせ) ----
//
// 図(SVG)にも問題文にも「30°」のような具体的な数値は置かない。
// かわりに「細長いほうの いちばん小さい角」のように 角を名前で指し示し、
// 三角じょうぎ2まいの角(90°・60°・30° と 90°・45°・45°)を 覚えているかどうかを ためす。
// ヒントでは 2まいぶんの角の一覧(一般知識)までは 教えてよいが、
// この問題で どの2つを 使っているか・答えの数そのものは 教えない。
const JOUGI_SETS_HINT = '細長いほうの三角じょうぎは 90°・60°・30°、直角二等辺三角形のほうは 90°・45°・45°だよ。';

/** 角を名前で指し示す文言(数値は出さない) */
const refOf = (kind: JougiKind, corner: JougiCorner): string => {
  if (kind === 'long') {
    if (corner === 30) return '細長いほうの三角じょうぎの いちばん小さい角';
    if (corner === 60) return '細長いほうの三角じょうぎの 直角のつぎに大きい角';
    return '細長いほうの三角じょうぎの 直角';
  }
  return corner === 45 ? '直角二等辺三角形の三角じょうぎの角' : '直角二等辺三角形の三角じょうぎの 直角';
};

type Combo = readonly [JougiKind, JougiCorner, JougiKind, JougiCorner, number];

const ADD_COMBOS: Combo[] = [
  ['long', 30, 'iso', 45, 75],
  ['long', 60, 'iso', 45, 105],
  ['iso', 90, 'long', 30, 120],
  ['long', 90, 'iso', 45, 135],
  ['iso', 90, 'long', 60, 150],
  ['long', 60, 'long', 30, 90],
  ['long', 30, 'long', 30, 60],
  ['iso', 45, 'iso', 45, 90],
  ['long', 60, 'long', 60, 120],
  ['long', 90, 'iso', 90, 180],
];

const SUB_COMBOS: Combo[] = [
  ['iso', 45, 'long', 30, 15],
  ['long', 60, 'iso', 45, 15],
  ['iso', 90, 'long', 60, 30],
  ['iso', 90, 'long', 30, 60],
  ['long', 90, 'iso', 45, 45],
  ['long', 60, 'long', 30, 30],
];

const LINE_COMBOS: (readonly [JougiKind, JougiCorner, number])[] = [
  ['long', 30, 150],
  ['iso', 45, 135],
  ['long', 60, 120],
  ['iso', 90, 90],
];

const sankakujougi: Problem[] = [
  // -- 三角じょうぎそのものの角の知識(自由記述。数値の選択肢は出さない) --
  t('1組の三角じょうぎ(2まい)に つかわれている 角の大きさは、ぜんぶで何しゅるいありますか。', '4', {
    hint: [JOUGI_SETS_HINT, '同じ角(90°)が 2まいに 共通していることに 気をつけて 数えよう。'],
  }),
  t('細長いほうの三角じょうぎの 3つの角のうち、いちばん大きい角は 何度ですか。', '90', {
    svg: sankakuJougiSingleSvg('long', 90),
    hint: ['三角じょうぎを 思い出そう。かどが 四角い 角が あるね。', 'その 四角い かどの 角は 何という 角だったかな？'],
  }),
  t('直角二等辺三角形の三角じょうぎの 3つの角のうち、いちばん小さい角は 何度ですか。', '45', {
    svg: sankakuJougiSingleSvg('iso', 45),
    hint: ['直角二等辺三角形は、直角の ほかに 同じ大きさの 角が 2つ あるよ。', '三角形の 3つの角を あわせると 180°。(180 − 90) ÷ 2 を 計算しよう。'],
  }),
  t('細長いほうの三角じょうぎで、いちばん小さい角は 何度ですか。', '30', {
    svg: sankakuJougiSingleSvg('long', 30),
    hint: ['細長いほうの角は 90°・60°・30°。いちばん小さいのは?'],
  }),
  t('細長いほうの三角じょうぎで、直角の つぎに大きい角は 何度ですか。', '60', {
    svg: sankakuJougiSingleSvg('long', 60),
    hint: ['細長いほうの角は 90°・60°・30°だね。'],
  }),
  t('直角二等辺三角形の三角じょうぎで、直角いがいの角は 何度ですか。', '45', {
    svg: sankakuJougiSingleSvg('iso', 45),
    hint: ['のこりの 2つの角は 同じ大きさ。(180 − 90) ÷ 2 を 計算しよう。'],
  }),
  t('2まいの三角じょうぎに 共通してある角は 何度ですか。', '90', {
    hint: ['どちらの三角じょうぎにも 直角が あるね。'],
  }),
  t('細長いほうの三角じょうぎの いちばん小さい角と、直角と、直角二等辺三角形の三角じょうぎの角を ぜんぶ あわせると 何度ですか。', '165', {
    hint: [JOUGI_SETS_HINT, '3つの角を それぞれ思い出して、たし算しよう。'],
  }),
  t('細長いほうの三角じょうぎの 直角のつぎに大きい角と、直角と、直角二等辺三角形の三角じょうぎの角を ぜんぶ あわせると 何度ですか。', '195', {
    hint: [JOUGI_SETS_HINT, '3つの角を それぞれ思い出して、たし算しよう。180°を こえる角も つくれるね。'],
  }),
  t('細長いほうの三角じょうぎの 3つの角を ぜんぶ たすと 何度に なりますか。', '180', {
    svg: sankakuJougiSingleSvg('long'),
    hint: ['三角形の 3つの角を たすと、いつも 同じ大きさに なるよ。', JOUGI_SETS_HINT],
  }),
  t('直角二等辺三角形の三角じょうぎの 3つの角を ぜんぶ たすと 何度に なりますか。', '180', {
    svg: sankakuJougiSingleSvg('iso'),
    hint: ['三角形の 3つの角を たすと、いつも 同じ大きさに なるよ。', JOUGI_SETS_HINT],
  }),
  t('直角二等辺三角形の三角じょうぎの角を 2つと、細長いほうの三角じょうぎの 直角のつぎに大きい角を ぜんぶ あわせると 何度ですか。', '150', {
    hint: [JOUGI_SETS_HINT, '3つぶんを たし算しよう。'],
  }),
  // -- 組み合わせ(となりに並べる=たし算) --
  ...ADD_COMBOS.map(([k1, c1, k2, c2, ans]) => {
    const sameRef = k1 === k2 && c1 === c2;
    const question = sameRef
      ? `1組の三角じょうぎを 組み合わせて、${refOf(k1, c1)}を 2つ あわせた「あ」の角を つくりました。あの角度は 何度ですか。`
      : `1組の三角じょうぎを 組み合わせて、${refOf(k1, c1)}と ${refOf(k2, c2)}を あわせた「あ」の角を つくりました。あの角度は 何度ですか。`;
    return t(question, String(ans), {
      svg: sankakuJougiAddSvg(k1, c1, k2, c2),
      hint: [JOUGI_SETS_HINT, '図の「あ」が どの角と どの角を あわせた形か 見きわめて、たし算しよう。'],
    });
  }),
  // -- 重ね合わせ(半透明のほうを 上に重ねる=ひき算) --
  ...SUB_COMBOS.map(([bk, bc, sk, sc, ans]) =>
    t(`1組の三角じょうぎを かさねて、${refOf(bk, bc)}から ${refOf(sk, sc)}の分を のぞいた「あ」の角を つくりました。あの角度は 何度ですか。`, String(ans), {
      svg: sankakuJougiSubSvg(bk, bc, sk, sc),
      hint: [JOUGI_SETS_HINT, '半透明で 上に重なっているほうを 引き算しよう。のこった部分が「あ」だよ。'],
    })),
  // -- 一直線(180°)の上に角をおく ----
  ...LINE_COMBOS.map(([k, c, ans]) =>
    t(`一直線(180°)の上に、${refOf(k, c)}を おきました。のこりの「あ」の角は 何度ですか。`, String(ans), {
      svg: sankakuJougiOnLineSvg(k, c),
      hint: [JOUGI_SETS_HINT, '一直線は 180°。おいた角の分だけ 図から 読みとって、180から ひこう。'],
    })),
];

export const angleProblems: Record<string, Problem[]> = {
  '交わる直線の角': [...majiwaru, ...appRound('kakudo', 'keisan-line', "一直線（180°−○°）", 3), ...appRound('kakudo', 'keisan-cross', "向かい合う 角", 3), ...appRound('kakudo', 'keisan-around', "1回転（360°−○°）", 3), ...appRound('kakudo', 'keisan-clock', "時計の はり", 3), ...appRound('kakudo', 'keisan-word', "文章題（時計・道・ドア）", 3)],
  '分度器と角': [...bundoki, ...appRound('kakudo', 'imi-hiraki', "角の 大きさ くらべ", 3), ...appRound('kakudo', 'imi-nagasa', "辺の 長さと 角", 3), ...appRound('kakudo', 'imi-choku', "直角 いくつ分", 3), ...appRound('kakudo', 'imi-kaiten', "半回転・1回転", 3), ...appRound('kakudo', 'imi-kentou', "見当づけ", 3), ...appRound('kakudo', 'imi-explain', "正しい 説明は どれ？", 3), ...appRound('kakudo', 'hakaru-scale', "内がわ？ 外がわ？", 3), ...appRound('kakudo', 'hakaru-read', "目もりを 読もう", 3), ...appRound('kakudo', 'hakaru-measure', "分度器を あわせて はかろう", 3), ...appRound('kakudo', 'hakaru-order', "はかる 手順", 3), ...appRound('kakudo', 'kaku-angle', "角を かこう", 3), ...appRound('kakudo', 'kaku-reflex', "180°より 大きい 角を かこう", 3), ...appRound('kakudo', 'kaku-tri', "三角形を かこう", 3), ...appRound('kakudo', 'kaku-order', "かき方の 手順", 3)],
  '180°をこえる角': [...koeruKaku, ...appRound('kakudo', 'ookii-plus', "180°＋○°", 3), ...appRound('kakudo', 'ookii-minus', "360°−○°", 3), ...appRound('kakudo', 'ookii-which', "式を えらぼう", 3), ...appRound('kakudo', 'ookii-measure', "分度器と 計算", 3)],
  '三角じょうぎの角': [...sankakujougi, ...appRound('kakudo', 'jougi-know', "三角じょうぎの 角", 3), ...appRound('kakudo', 'jougi-add', "ならべた 角", 3), ...appRound('kakudo', 'jougi-sub', "重ねた 角", 3), ...appRound('kakudo', 'jougi-make', "つくれる 角は？", 3)],
};
