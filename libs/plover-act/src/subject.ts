import { Array as Arr, pipe } from "effect";

import { problem } from "./lines.ts";
import type { Line } from "./lines.ts";
import { MASKED } from "./paint-names.ts";
import { foreignIn, hexText } from "./paints.ts";
import { lookIn, viewsOf } from "./plan.ts";
import type { Plan, View } from "./plan.ts";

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
