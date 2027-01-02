import { Array as Arr, Option, pipe } from "effect";

import { NO_AMOUNT, ORIGIN, at, indices, largest } from "#/arithmetic/index.ts";
import { fit } from "#/studio/distill-act/fit-terms/index.ts";
import { column, screenBases, sizeOfText, viewsOf } from "#/studio/distill-act/plan-act/index.ts";
import type { Camp, Plan, Size } from "#/studio/distill-act/plan-act/index.ts";

import { problem, rule, split, stamped } from "./lines.ts";
import type { Line } from "./lines.ts";

/** @hime5 plover.plover-act.sizes.same */
const SAME = 0.01;

/** @hime5 plover.plover-act.sizes.tolerance */
const TOLERANCE = 0.06;

/** @hime5 plover.plover-act.sizes.lettering */
interface Lettering {
  readonly sizes: readonly Size[];
  readonly lines: readonly Line[];
}

const valuesOf = (plan: Plan, part: number): readonly number[] => {
  const values = pipe(
    plan.takes,
    Arr.map(() => NO_AMOUNT),
  );
  for (const view of viewsOf(plan, plan, part)) {
    values[view.take] = sizeOfText(view);
  }
  return values;
};

const isSame = (one: readonly number[], other: readonly number[]): boolean =>
  pipe(
    Arr.zip(one, other),
    Arr.every(
      ([left, right]) => left === ORIGIN || right === ORIGIN || Math.abs(left - right) < SAME,
    ),
  );

const linesFor = (plan: Plan, part: number, { name, values }: Size): readonly Line[] => {
  const inCamp = ({ takes, test }: Camp): Option.Option<readonly Line[]> => {
    const found = pipe(
      takes,
      Arr.filter((take) => at(values, plan.takes.indexOf(take)) > ORIGIN),
    );
    return pipe(
      fit({
        values: column(found, (take) => at(values, plan.takes.indexOf(take))),
        bases: screenBases(found),
        tolerance: TOLERANCE,
      }),
      Option.map((text) => [stamped(rule({ [name]: text }), NO_AMOUNT, test)]),
    );
  };
  return Option.getOrElse(split(plan, inCamp), () => [
    problem(part, "Its font size follows no rule of the screen size"),
  ]);
};

/** @hime5 plover.plover-act.sizes.found */
interface Found {
  readonly part: number;
  readonly values: readonly number[];
}

const merged = (one: readonly number[], other: readonly number[]): readonly number[] =>
  Arr.zipWith(one, other, (left, right) => Math.max(left, right));

const foundIn = (plan: Plan): readonly Found[] => {
  const found: Found[] = [];
  for (const part of indices(plan.parts.length)) {
    const values = valuesOf(plan, part);
    const known = pipe(
      found,
      Arr.findFirstIndex((size) => isSame(size.values, values)),
      Option.getOrElse(() => found.length),
    );
    const own = found[known] ?? { part, values };
    found[known] = { ...own, values: merged(own.values, values) };
  }
  return found;
};

/** @internal */
export const letteringOf = (plan: Plan): Lettering => {
  const sizes = pipe(
    foundIn(plan),
    Arr.filter(({ values }) => largest(values) > ORIGIN),
    Arr.map((found, order) => ({ ...found, name: `--act-f${order}` })),
  );
  return {
    sizes,
    lines: pipe(
      sizes,
      Arr.flatMap((size) => linesFor(plan, size.part, size)),
    ),
  };
};

/** @internal */
export const sizeLines = (plan: Plan, part: number): readonly Line[] => {
  const values = valuesOf(plan, part);
  return pipe(
    plan.sizes,
    Arr.findFirst((size) => isSame(size.values, values)),
    Option.toArray,
    Arr.map(({ name }) => stamped(rule({ "font-size": `var(${name})` }), part, "")),
  );
};
