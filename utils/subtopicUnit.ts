/**
 * utils/subtopicUnit.ts — サブトピック（＝モンスター1体・記録の skill_id）→ 単元名（町）。わすれかけの数え方・練習への近道に使う。
 */
import { MATH_CATEGORIES } from '../constants';

const UNIT_OF = new Map<string, string>(
  MATH_CATEGORIES.flatMap((c) => c.groups.flatMap((g) => g.subtopics.map((t) => [t, c.name] as [string, string]))),
);

export const unitOfSubtopic = (subtopic: string): string | undefined => UNIT_OF.get(subtopic);
