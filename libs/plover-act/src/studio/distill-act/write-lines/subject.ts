import { Array as Arr, Option, pipe } from "effect";

import { ONLY_ENTRY } from "#/arithmetic/index.ts";
import { foreignIn, hexText } from "#/studio/distill-act/paints/index.ts";
import { MASKED, lookIn, viewsOf } from "#/studio/distill-act/plan-act/index.ts";
import type { Plan, View } from "#/studio/distill-act/plan-act/index.ts";

import { problem } from "./lines.ts";
import type { Line } from "./lines.ts";

/**
 * @hime5 plover.plover-act.subject.subject
 * @internal
 */
export interface Subject {
  readonly plan: Plan;
  readonly part: number;
}

/** @internal */
export const lookOf =
  (name: string) =>
  (view: View): string =>
    lookIn(view, name);

/** @internal */
export const looksIn = (views: readonly View[], name: string): readonly string[] =>
  pipe(views, Arr.map(lookOf(name)));

/** @internal */
export const lookShared = (views: readonly View[], name: string): Option.Option<string> =>
  pipe(
    Arr.dedupe(looksIn(views, name)),
    Option.liftPredicate((looks) => looks.length === ONLY_ENTRY),
    Option.flatMap(Arr.head),
  );

/** @internal */
export const isEverywhere = ({ plan, part }: Subject, name: string, value: string): boolean =>
  pipe(
    viewsOf(plan, plan, part),
    Arr.every((view) => lookIn(view, name) === value),
  );

const changes = ({ plan, part }: Subject, names: readonly string[]): readonly string[] =>
  pipe(
    names,
    Arr.filter((name) =>
      pipe(
        viewsOf(plan, plan, part),
        Arr.some(({ shot }) => name in shot.changes),
      ),
    ),
  );

/** @internal */
export const changeProblems = (subject: Subject, names: readonly string[]): readonly Line[] =>
  pipe(
    changes(subject, names),
    Arr.map((name) =>
      problem(
        subject.part,
        `Its ${name} changes during the act. An act moves position, rotation, scale, opacity, color, background color, visibility and stacking order`,
      ),
    ),
  );

/** @internal */
export const foreignProblems = (subject: Subject, name: string): readonly Line[] => {
  const { plan, part } = subject;
  if (MASKED.has(name)) {
    return [];
  }
  return pipe(
    viewsOf(plan, plan, part),
    Arr.flatMap((view) => foreignIn(plan.palette)(lookIn(view, name))),
    Arr.dedupe,
    Arr.map((color) =>
      problem(
        part,
        `Its ${name} uses ${hexText(color)}, which is not a color of the theme. Write var(--ds-...) or color-mix(in oklab, ...) of two of them`,
      ),
    ),
  );
};
