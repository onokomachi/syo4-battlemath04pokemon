/**
 * data/cardDefinitions.ts — 問題カード（全問題に id・単元・難易度を付けたもの）
 *
 * constants.ts から切り出した（2026-12-14）。全問題のデータ（約3,300問）を読みこむので、
 * 起動のとき（App・constants）には読まず、使う画面（ふくしゅう・スピード・クラス対戦）が
 * 動的 import で読む。id は並び順で決まる（決定的）。単元・難易度の表（difficultyMap・MATH_CATEGORIES）は constants.ts にある。
 */
import type { ProblemCard, Ability, AbilityType } from '../types';
import { difficultyMap } from '../constants';
import {
  fractionBasicsProblems,
  fractionKindsProblems,
  fractionConversionProblems,
  fractionSizeProblems,
  fractionAdditionProblems,
  fractionSubtractionProblems,
  fractionApplicationProblems,
} from './fractionProblems';
import { bigNumberProblems } from './bigNumberProblems';
import { graphTableProblems } from './graphTableProblems';
import { division1Problems, division2Problems } from './divisionProblems';
import { angleProblems } from './angleProblems';
import { decimalProblems, decimalMulDivProblems } from './decimalProblems';
import { roundingProblems } from './roundingProblems';
import { calcRulesProblems, areaProblems, changeProblems, solidProblems } from './mixedUnitsProblems';
import { ratioProblems } from './ratioProblems';

const getDifficulty = (category: string): number => {
    return difficultyMap[category] || 3;
};

const ABILITIES: Ability[] = [
    { type: 'DEFENSIVE_STANCE', description: '[防御] このラウンドで敗北しても失点しない。' },
    { type: 'TIME_PRESSURE', value: 3, description: '[速攻] 相手の解答時間を3秒短縮する。' },
    { type: 'SCORE_BOOST', value: 1, description: '[激励] このラウンドで勝利した場合、追加で1スコアを得る。' },
];

/**
 * 能力の付与は id から決まる決定的なハッシュで行う。
 * (Math.random だとクライアントごとにカード能力が食いちがい、PvPで不整合が起きるため)
 */
const assignAbility = (card: ProblemCard): Ability | undefined => {
    if (card.difficulty < 3) return undefined;
    const abilityMap: { [key: string]: AbilityType[] } = {
        "大きい数のしくみ": ['SCORE_BOOST'],
        "折れ線グラフと表": ['DEFENSIVE_STANCE'],
        "わり算の筆算(÷1けた)": ['TIME_PRESSURE'],
        "角の大きさ": ['DEFENSIVE_STANCE'],
        "小数のしくみ": ['SCORE_BOOST'],
        "わり算の筆算(÷2けた)": ['TIME_PRESSURE', 'SCORE_BOOST'],
        "がい数": ['DEFENSIVE_STANCE', 'SCORE_BOOST'],
        "計算のきまり": ['TIME_PRESSURE'],
        "面積": ['DEFENSIVE_STANCE'],
        "小数のかけ算とわり算": ['TIME_PRESSURE'],
        "分数": ['TIME_PRESSURE', 'SCORE_BOOST'],
        "変わり方調べ": ['SCORE_BOOST'],
        "直方体と立方体": ['DEFENSIVE_STANCE'],
        "倍の見方": ['DEFENSIVE_STANCE', 'SCORE_BOOST'],
    };
    const possibleTypes = abilityMap[card.mainCategory];
    if (!possibleTypes) return undefined;
    const hash = (card.id * 2654435761) >>> 0;
    if (hash % 100 < 25) {
        const randomType = possibleTypes[hash % possibleTypes.length];
        return ABILITIES.find(a => a.type === randomType);
    }
    return undefined;
}

const processProblems = (): ProblemCard[] => {
    const allProblems: ProblemCard[] = [];
    let idCounter = 0;
    const fractionAll = {
        ...fractionBasicsProblems,
        ...fractionKindsProblems,
        ...fractionConversionProblems,
        ...fractionSizeProblems,
        ...fractionAdditionProblems,
        ...fractionSubtractionProblems,
        ...fractionApplicationProblems,
    };
    const sets = [
        { mainCat: "大きい数のしくみ", problems: bigNumberProblems },
        { mainCat: "折れ線グラフと表", problems: graphTableProblems },
        { mainCat: "わり算の筆算(÷1けた)", problems: division1Problems },
        { mainCat: "角の大きさ", problems: angleProblems },
        { mainCat: "小数のしくみ", problems: decimalProblems },
        { mainCat: "わり算の筆算(÷2けた)", problems: division2Problems },
        { mainCat: "がい数", problems: roundingProblems },
        { mainCat: "計算のきまり", problems: calcRulesProblems },
        { mainCat: "面積", problems: areaProblems },
        { mainCat: "小数のかけ算とわり算", problems: decimalMulDivProblems },
        { mainCat: "分数", problems: fractionAll },
        { mainCat: "変わり方調べ", problems: changeProblems },
        { mainCat: "直方体と立方体", problems: solidProblems },
        { mainCat: "倍の見方", problems: ratioProblems },
    ];
    for (const set of sets) {
        for (const category in set.problems) {
            const difficulty = getDifficulty(category);
            for (const problem of set.problems[category]) {
                const card: ProblemCard = {
                    id: idCounter++,
                    mainCategory: set.mainCat,
                    category,
                    difficulty,
                    problem,
                };
                card.ability = assignAbility(card);
                allProblems.push(card);
            }
        }
    }
    return allProblems;
}

export const CARD_DEFINITIONS: ProblemCard[] = processProblems();
