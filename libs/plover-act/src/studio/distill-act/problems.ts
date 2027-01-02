import { Array as Arr, Option, pipe } from "effect";

import { ONLY_ENTRY } from "#/arithmetic/index.ts";
import { wordingProblems } from "#/studio/distill-act/plan-act/index.ts";
import type { Plan } from "#/studio/distill-act/plan-act/index.ts";
import type { Line } from "#/studio/distill-act/write-lines/index.ts";
import type { Problem, Take } from "#/take/index.ts";

const wordsIn = ({ parts }: Take): string =>
  pipe(
    parts,
    Arr.flatMap(({ texts }) => texts),
    Arr.join("\n"),
  );

/** @internal */
export const takeProblems = (takes: readonly Take[]): readonly Problem[] => {
  const told = pipe(
    takes,
    Arr.flatMap((take) => [...take.problems, ...wordingProblems(take)]),
    Arr.dedupeWith((one, other) => one.part === other.part && one.what === other.what),
  );
  const words = pipe(takes, Arr.map(wordsIn), Arr.dedupe);
  return [
    ...told,
    ...pipe(
      [{ part: "act", what: "Its words differ between screen sizes" }],
      Arr.filter(() => words.length > ONLY_ENTRY),
    ),
  ];
};

const labelIn = ({ parts }: Plan, part: number): string =>
  Option.match(Arr.get(parts, part), { onNone: () => "act", onSome: ({ label }) => label });

/** @internal */
export const problemsIn = (plan: Plan, lines: readonly Line[]): readonly Problem[] =>
  pipe(
    lines,
    Arr.flatMap((line) => {
      if (line.kind === "problem") {
        return [{ part: labelIn(plan, line.part), what: line.what }];
      }
      return [];
    }),
    Arr.dedupeWith((one, other) => one.part === other.part && one.what === other.what),
  );
