import { Array as Arr, Number as Num, Option, pipe } from "effect";

import { NO_ENTRIES, PERCENT, PLACE_STEP, START_INDEX, at } from "#/arithmetic/index.ts";
import { lookIn } from "#/studio/distill-act/plan-act/index.ts";
import type { View } from "#/studio/distill-act/plan-act/index.ts";

import { keysOf } from "./keys.ts";
import type { Key, Series } from "./keys.ts";
import { rule } from "./lines.ts";
import type { Attempt, Draft, Stop } from "./lines.ts";

/** @hime5 plover.plover-act.animate.agree */
const AGREE = 2;

/** @hime5 plover.plover-act.animate.place-digits */
const PLACE_DIGITS = 3;

/**
 * @internal
 * @hime5 plover.plover-act.src.animate.written
 */
export type Written = (key: Key) => Option.Option<string>;

/** @internal */
export const shareOf = (place: number, last: number): number =>
  Num.round((place / last) * PERCENT, PLACE_DIGITS);

const stopsOf = (
  keys: readonly Key[],
  last: number,
  write: Written,
): Option.Option<readonly Stop[]> =>
  Option.all(
    pipe(
      keys,
      Arr.map((key) =>
        pipe(
          write(key),
          Option.map((value) => ({ place: shareOf(key.place, last), value })),
        ),
      ),
    ),
  );

/** @internal */
export const animated = (
  { prop, rest }: Readonly<{ prop: string; rest: string }>,
  { series, last }: Readonly<{ series: Series; last: number }>,
  write: Written,
): Option.Option<readonly Draft[]> => {
  const keys = keysOf(series, last);
  if (keys.length > NO_ENTRIES) {
    return pipe(
      stopsOf(keys, last, write),
      Option.map((stops) => [{ kind: "track", prop, stops, stepped: false }]),
    );
  }
  const values = pipe(
    series,
    Arr.map((row) => at(row, START_INDEX)),
  );
  return pipe(
    write({ place: START_INDEX, values }),
    Option.map((value) =>
      pipe(
        [rule({ [prop]: value })],
        Arr.filter(() => value !== rest),
      ),
    ),
  );
};

/** @internal */
export const scaled =
  (step: number) =>
  (row: readonly number[]): readonly number[] =>
    pipe(
      row,
      Arr.map((value) => value / step),
    );

const agreed = (all: readonly Series[]): Option.Option<Series> => {
  const [first = []] = all;
  const same = pipe(
    all,
    Arr.every((series) =>
      pipe(
        series,
        Arr.every((row, order) =>
          pipe(
            row,
            Arr.every((value, place) => Math.abs(value - at(first[order] ?? [], place)) < AGREE),
          ),
        ),
      ),
    ),
  );
  return Option.liftPredicate(first, () => same);
};

/** @internal */
export const rowOf = (view: View, name: string, last: number): readonly string[] =>
  view.shot.changes[name] ?? Arr.makeBy(last + PLACE_STEP, () => lookIn(view, name));

/** @internal */
export const alike = (
  names: Readonly<{ prop: string; rest: string; what: string }>,
  last: number,
  { read, write }: Readonly<{ read: (view: View) => Series; write: Written }>,
): Attempt => ({
  what: names.what,
  make: (views) =>
    pipe(
      views,
      Arr.map(read),
      agreed,
      Option.flatMap((series) => animated(names, { series, last }, write)),
    ),
});
