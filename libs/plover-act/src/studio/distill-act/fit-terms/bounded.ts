import { Array as Arr, Number as Num, Option, Order, Record as Rec, pipe } from "effect";

import { NO_AMOUNT, NO_ENTRIES, ONLY_ENTRY, at, indices, nice } from "#/arithmetic/index.ts";

import { errorOf, termText } from "./terms.ts";
import type { Fitting, Solution, Term } from "./terms.ts";

/** @hime5 plover.plover-act.bounded.side */
const SIDE = { least: "min", most: "max" } as const;

type Side = (typeof SIDE)[keyof typeof SIDE];

const otherOf = (side: Side): Side => {
  if (side === SIDE.least) {
    return SIDE.most;
  }
  return SIDE.least;
};

/** @hime5 plover.plover-act.bounded.units */
const UNITS = ["px", "wide", "high"];

/** @hime5 plover.plover-act.bounded.same-size */
const SAME_SIZE = 0.002;

/** @hime5 plover.plover-act.bounded.most-atoms */
const MOST_ATOMS = 3;

const madeBy = (fitting: Fitting, { size, unit }: Term, view: number): number =>
  size * at(fitting.bases[unit] ?? [], view);

const atomsOf = ({ values, bases }: Fitting): readonly Term[] =>
  pipe(
    UNITS,
    Arr.flatMap((unit) =>
      pipe(
        Arr.zipWith(values, bases[unit] ?? [], (value, base) => nice(value / base)),
        Arr.map((size) => ({ size, unit })),
      ),
    ),
    Arr.dedupeWith(
      (one, other) => one.unit === other.unit && Math.abs(one.size - other.size) < SAME_SIZE,
    ),
  );

const beyond = (side: Side, value: number, limit: number): number => {
  if (side === SIDE.least) {
    return limit - value;
  }
  return value - limit;
};

const covering = (
  fitting: Fitting,
  atoms: readonly Term[],
  views: readonly number[],
): Option.Option<readonly Term[]> => {
  const { values, tolerance } = fitting;
  if (views.length === NO_ENTRIES) {
    return Option.some([]);
  }
  const hits = (atom: Term, view: number): boolean =>
    Math.abs(madeBy(fitting, atom, view) - at(values, view)) <= tolerance;
  return pipe(
    atoms,
    Arr.map((atom) => ({
      atom,
      left: pipe(
        views,
        Arr.filter((view) => !hits(atom, view)),
      ),
    })),
    Arr.filter(({ left }) => left.length < views.length),
    Arr.sortWith(({ left }) => left.length, Order.Number),
    Arr.head,
    Option.flatMap(({ atom, left }) =>
      pipe(
        covering(fitting, atoms, left),
        Option.map((rest) => [atom, ...rest]),
      ),
    ),
  );
};

const extreme = (side: Side, values: Arr.NonEmptyReadonlyArray<number>): number => {
  if (side === SIDE.least) {
    return Arr.min(values, Order.Number);
  }
  return Arr.max(values, Order.Number);
};

/** @hime5 plover.plover-act.bounded.shape */
interface Shape {
  readonly side: Side;
  readonly stop: Option.Option<number>;
  readonly atoms: readonly Term[];
}

const shapeText = ({ side, stop, atoms }: Shape): string => {
  const texts = pipe(atoms, Arr.map(termText));
  const body = Option.match(
    Option.liftPredicate(texts, ({ length }) => length > ONLY_ENTRY),
    {
      onNone: () => Arr.join(texts, ""),
      onSome: (several) => `${side}(${Arr.join(several, ", ")})`,
    },
  );
  return Option.match(stop, {
    onNone: () => body,
    onSome: (limit) => `${otherOf(side)}(${nice(limit)}px, ${body})`,
  });
};

const shapeMade = (fitting: Fitting, { side, stop, atoms }: Shape): readonly number[] =>
  pipe(
    indices(fitting.values.length),
    Arr.map((view) => {
      const inner = pipe(
        atoms,
        Arr.map((atom) => madeBy(fitting, atom, view)),
      );
      return Arr.match(inner, {
        onEmpty: () => NO_AMOUNT,
        onNonEmpty: (sizes) =>
          extreme(otherOf(side), [extreme(side, sizes), ...Option.toArray(stop)]),
      });
    }),
  );

const attempt = (
  fitting: Fitting,
  side: Side,
  stop: Option.Option<number>,
): Option.Option<Shape> => {
  const { values, tolerance } = fitting;
  const free = pipe(
    indices(values.length),
    Arr.filter(
      (view) => !Option.exists(stop, (limit) => Math.abs(at(values, view) - limit) <= tolerance),
    ),
  );
  const usable = pipe(
    atomsOf(fitting),
    Arr.filter((atom) =>
      pipe(
        free,
        Arr.every(
          (view) => beyond(side, at(values, view), madeBy(fitting, atom, view)) >= -tolerance,
        ),
      ),
    ),
  );
  return pipe(
    covering(fitting, usable, free),
    Option.filter(({ length }) => length > NO_ENTRIES && length <= MOST_ATOMS),
    Option.map((atoms) => ({ side, stop, atoms })),
    Option.filter((shape) => errorOf(shapeMade(fitting, shape), values) <= tolerance),
  );
};

const sizeOf = ({ stop, atoms }: Shape): number =>
  Num.sum(atoms.length, Option.toArray(stop).length);

/** @internal */
export const bounded = (fitting: Fitting): Option.Option<Solution> => {
  const sides = Rec.values(SIDE);
  const stops = pipe(
    Option.toArray(Option.liftPredicate(fitting.values, Arr.isReadonlyArrayNonEmpty)),
    Arr.flatMap((values) =>
      pipe(
        sides,
        Arr.map((side) => ({ side, stop: Option.some(extreme(side, values)) })),
      ),
    ),
  );
  const free = pipe(
    sides,
    Arr.map((side) => ({ side, stop: Option.none<number>() })),
  );
  return pipe(
    [...free, ...stops],
    Arr.flatMap(({ side, stop }) => Option.toArray(attempt(fitting, side, stop))),
    Arr.sortWith(sizeOf, Order.Number),
    Arr.head,
    Option.map((shape) => ({
      text: shapeText(shape),
      error: errorOf(shapeMade(fitting, shape), fitting.values),
    })),
  );
};
