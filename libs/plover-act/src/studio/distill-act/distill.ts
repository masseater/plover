import type { ActNode } from "@r_masseater/plover-ui/act";
import { Array as Arr, Option, pipe } from "effect";

import { firstPlan } from "#/studio/distill-act/plan-act/index.ts";
import type { Plan } from "#/studio/distill-act/plan-act/index.ts";
import { partLines, stagingOf, styleSheet } from "#/studio/distill-act/write-lines/index.ts";
import type { Problem, Take } from "#/take/index.ts";

import { problemsIn, takeProblems } from "./problems.ts";
import { scoreIn } from "./score.ts";

/**
 * @hime5 plover.plover-act.distill.distilled
 * @internal
 */
export interface Distilled {
  readonly score: ActNode;
  readonly css: readonly string[];
  readonly problems: readonly Problem[];
}

/** @hime5 plover.plover-act.distill.options */
interface Options {
  readonly id: string;
  readonly still: number;
}

const converted = (first: Plan, id: string): Distilled => {
  const { plan, kept, layout, lettering } = stagingOf(first);
  const named = new Map(
    pipe(
      kept,
      Arr.map((part, order) => [part, `${id}-${order}`] as const),
    ),
  );
  const naming = (part: number): string => named.get(part) ?? id;
  const looks = pipe(
    kept,
    Arr.flatMap((part) => partLines({ plan, part })),
  );
  const lines = [...lettering, ...layout, ...looks];
  return {
    score: scoreIn({ plan, naming, kept: new Set(kept) }),
    css: styleSheet(naming, lines),
    problems: problemsIn(plan, lines),
  };
};

/** @internal */
export const distill = (takes: readonly Take[], { id, still }: Options): Distilled => {
  const problems = takeProblems(takes);
  return pipe(
    firstPlan(takes, still),
    Option.match({
      onNone: () => ({ score: { tag: "" }, css: [], problems }),
      onSome: (plan) => {
        const made = converted(plan, id);
        return { ...made, problems: [...problems, ...made.problems] };
      },
    }),
  );
};
