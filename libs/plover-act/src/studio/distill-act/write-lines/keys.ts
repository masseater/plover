import { Array as Arr, Number as Num, Option, Order, pipe } from "effect";

import {
  BOTH_SIDES,
  NO_ENTRIES,
  ORIGIN,
  PAIR_SIZE,
  PLACE_STEP,
  START_INDEX,
  at,
  indices,
  largest,
} from "#/arithmetic/index.ts";

/**
 * @hime5 plover.plover-act.keys.series
 * @internal
 */
export type Series = readonly (readonly number[])[];

/**
 * @hime5 plover.plover-act.keys.key
 * @internal
 */
export interface Key {
  readonly place: number;
  readonly values: readonly number[];
}

/** @hime5 plover.plover-act.keys.limits */
const LIMITS = {
  split: 1,
  still: 1,
  line: 0.12,
  prune: 0.35,
  repair: 1.4,
  near: 0.02,
  apart: 0.03,
};

/** @hime5 plover.plover-act.keys.parallel */
const PARALLEL = 1e-9;

/** @hime5 plover.plover-act.keys.rounds */
const ROUNDS = 6;

const between = (from: Key, to: Key, place: number): readonly number[] => {
  const part = (place - from.place) / (to.place - from.place);
  return Arr.zipWith(from.values, to.values, (one, other) => one + (other - one) * part);
};

const gapOf = (one: readonly number[], other: readonly number[]): number =>
  largest(Arr.zipWith(one, other, (left, right) => Math.abs(left - right)));

const keyAt =
  (series: Series) =>
  (place: number): Key => ({
    place,
    values: pipe(
      series,
      Arr.map((row) => at(row, place)),
    ),
  });

const farthest = (series: Series, from: number, to: number): Option.Option<number> => {
  const read = keyAt(series);
  const [first, last] = [read(from), read(to)];
  let far = { gap: LIMITS.split, place: from };
  for (const place of indices(to)) {
    const gap = gapOf(
      between(first, last, Math.max(place, from)),
      read(Math.max(place, from)).values,
    );
    if (gap > far.gap) {
      far = { gap, place };
    }
  }
  return Option.liftPredicate(far.place, (place) => place > from);
};

const splitPlaces = (series: Series, from: number, to: number): readonly number[] =>
  Option.match(farthest(series, from, to), {
    onNone: () => [],
    onSome: (place) => [
      ...splitPlaces(series, from, place),
      place,
      ...splitPlaces(series, place, to),
    ],
  });

const isLine = (series: Series, middle: number): boolean =>
  pipe(
    series,
    Arr.every(
      (row) =>
        Math.abs(
          at(row, middle - PLACE_STEP) -
            BOTH_SIDES * at(row, middle) +
            at(row, middle + PLACE_STEP),
        ) < LIMITS.line,
    ),
  );

const crossing = (series: Series, left: number, right: number): Option.Option<number> => {
  let top = 0;
  let bottom = 0;
  for (const row of series) {
    const before = at(row, left) - at(row, left - PLACE_STEP);
    const after = at(row, right + PLACE_STEP) - at(row, right);
    const turn = before - after;
    top += turn * (at(row, right) - after * right - (at(row, left) - before * left));
    bottom += turn * turn;
  }
  return pipe(
    Option.liftPredicate(top / bottom, () => bottom >= PARALLEL),
    Option.filter(Num.between({ minimum: left, maximum: right })),
  );
};

const extended = (series: Series, left: number, place: number): Key => ({
  place,
  values: pipe(
    series,
    Arr.map((row) => at(row, left) + (at(row, left) - at(row, left - PLACE_STEP)) * (place - left)),
  ),
});

const corner = (series: Series, last: number, left: number): Option.Option<Key> => {
  const right = left + PLACE_STEP;
  const inside = left >= PAIR_SIZE && right <= last - PAIR_SIZE;
  if (!inside || !isLine(series, left - PLACE_STEP) || !isLine(series, right + PLACE_STEP)) {
    return Option.none();
  }
  return pipe(
    crossing(series, left, right),
    Option.map((found) => extended(series, left, found)),
  );
};

const sharpened =
  (series: Series, last: number) =>
  (place: number): Key =>
    pipe(
      corner(series, last, place),
      Option.orElse(() => corner(series, last, place - PLACE_STEP)),
      Option.getOrElse(() => keyAt(series)(place)),
    );

const spaced = (keys: readonly Key[]): readonly Key[] => {
  const kept: Key[] = [];
  for (const key of keys) {
    const last = Arr.last(kept);
    if (Option.isNone(last) || key.place - last.value.place > LIMITS.apart) {
      kept.push(key);
    }
  }
  return kept;
};

const pruned = (keys: readonly Key[]): readonly Key[] =>
  pipe(
    keys,
    Arr.filter((key, order) => {
      const around = Option.all([
        Arr.get(keys, order - PLACE_STEP),
        Arr.get(keys, order + PLACE_STEP),
      ]);
      return Option.match(around, {
        onNone: () => true,
        onSome: ([before, after]) =>
          gapOf(between(before, after, key.place), key.values) > LIMITS.prune,
      });
    }),
  );

const valuesAt = (keys: readonly Key[], place: number): readonly number[] => {
  const before = pipe(
    keys,
    Arr.findLast((key) => key.place <= place),
  );
  const after = pipe(
    keys,
    Arr.findFirst((key) => key.place > place),
  );
  if (Option.isSome(before) && Option.isSome(after)) {
    return between(before.value, after.value, place);
  }
  return before.pipe(
    Option.orElse(() => after),
    Option.match({
      onNone: () => [],
      onSome: ({ values }) => values,
    }),
  );
};

const repaired = (
  series: Series,
  { last, rounds }: Readonly<{ last: number; rounds: number }>,
  keys: readonly Key[],
): readonly Key[] => {
  const read = keyAt(series);
  const missing = pipe(
    indices(last + PLACE_STEP),
    Arr.filter((place) => gapOf(valuesAt(keys, place), read(place).values) > LIMITS.repair),
    Arr.filter(
      (place) =>
        !pipe(
          keys,
          Arr.some((key) => Math.abs(key.place - place) < LIMITS.near),
        ),
    ),
    Arr.map(read),
  );
  if (missing.length === NO_ENTRIES || rounds === ORIGIN) {
    return keys;
  }
  const all = pipe(
    [...keys, ...missing],
    Arr.sortWith(({ place }) => place, Order.Number),
  );
  return repaired(series, { last, rounds: rounds - PLACE_STEP }, all);
};

const isStill = (series: Series): boolean =>
  pipe(
    series,
    Arr.every((row) =>
      pipe(
        row,
        Arr.every((value) => Math.abs(value - at(row, START_INDEX)) < LIMITS.still),
      ),
    ),
  );

/** @internal */
export const keysOf = (series: Series, last: number): readonly Key[] => {
  if (isStill(series)) {
    return [];
  }
  const inner = pipe(splitPlaces(series, START_INDEX, last), Arr.map(sharpened(series, last)));
  const read = keyAt(series);
  const keys = pruned(spaced([read(START_INDEX), ...inner, read(last)]));
  return repaired(series, { last, rounds: ROUNDS }, keys);
};
