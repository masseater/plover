import type { ActNode } from "@r_masseater/plover-ui/design-system/index.ts";
import { Array as Arr, Option, pipe } from "effect";

import { firstPlan } from "./first-plan.ts";
import { partLines } from "./part-lines.ts";
import type { Plan } from "./plan.ts";
import { problemsIn, takeProblems } from "./problems.ts";
import { scoreIn } from "./score.ts";
import { stagingOf } from "./staging.ts";
import { styleSheet } from "./stylesheet.ts";
import type { Problem, Take } from "./take.ts";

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
