import { Array as Arr, Number as Num, Option, Order, Record as Rec, pipe } from "effect";

import { NONE, ONE, PAIR, at, indices, nice } from "#/arithmetic/index.ts";

import { bounded } from "./bounded.ts";
import { leastSquares } from "./solve.ts";
import { errorOf, sumText } from "./terms.ts";
import type { Fitting, Solution } from "./terms.ts";

const picks = (names: readonly string[], count: number): readonly (readonly string[])[] => {
  if (count === NONE) {
    return [[]];
  }
  return pipe(
    names,
    Arr.flatMap((name, order) =>
      pipe(
        picks(Arr.drop(names, order + ONE), count - ONE),
        Arr.map((rest) => [name, ...rest]),
      ),
    ),
  );
};

const solved =
  ({ values, bases }: Fitting) =>
  (names: readonly string[]): Option.Option<Solution> => {
    const columns = pipe(
      names,
      Arr.map((name) => bases[name] ?? []),
    );
    const rows = pipe(
      indices(values.length),
      Arr.map((row) =>
        pipe(
          columns,
          Arr.map((column) => at(column, row)),
        ),
      ),
    );
    const sizesOf = Option.map(leastSquares(rows, values), Arr.map(nice));
    return pipe(
      sizesOf,
      Option.map((sizes) => {
        const made = pipe(
          rows,
          Arr.map((row) => Num.sumAll(Arr.zipWith(row, sizes, (one, size) => one * size))),
        );
        const terms = Arr.zipWith(names, sizes, (unit, size) => ({ unit, size }));
        return { text: sumText(terms), error: errorOf(made, values) };
      }),
    );
  };

const smallestError = (found: readonly Solution[], tolerance: number): Option.Option<Solution> =>
  pipe(
    found,
    Arr.filter(({ error }) => error <= tolerance),
    Arr.sortWith(({ error }) => error, Order.Number),
    Arr.head,
  );

const linear = (fitting: Fitting, count: number): Option.Option<Solution> => {
  const { values, bases, tolerance } = fitting;
  const names = Rec.keys(bases);
  if (count >= values.length) {
    return Option.none();
  }
  const attempt = solved(fitting);
  const found = pipe(
    picks(names, count),
    Arr.flatMap((picked) => Option.toArray(attempt(picked))),
  );
  return smallestError(found, tolerance);
};

/** @hime5 plover.plover-act.fit.most-terms */
const MOST_TERMS = 3;

const still = ({ values, tolerance }: Fitting): Option.Option<Solution> => {
  const error = errorOf(
    values,
    pipe(
      values,
      Arr.map(() => NONE),
    ),
  );
  return Option.liftPredicate({ text: sumText([]), error }, () => error <= tolerance);
};

const limitsOf = (fitting: Fitting): Option.Option<Solution> => {
  if (fitting.limits === false) {
    return Option.none();
  }
  return bounded(fitting);
};

/** @internal */
export const fit = (fitting: Fitting): Option.Option<string> => {
  const most = fitting.most ?? MOST_TERMS;
  const longer = pipe(
    indices(most + ONE),
    Arr.filter((count) => count > PAIR),
  );
  return pipe(
    still(fitting),
    Option.orElse(() => linear(fitting, ONE)),
    Option.orElse(() => linear(fitting, PAIR)),
    Option.orElse(() => limitsOf(fitting)),
    Option.orElse(() =>
      Option.firstSomeOf(
        pipe(
          longer,
          Arr.map((count) => linear(fitting, count)),
        ),
      ),
    ),
    Option.map(({ text }) => text),
  );
};
