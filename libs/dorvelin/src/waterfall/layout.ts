import { Array as Arr, HashSet, Number as Num, Option, Record as Rec, Schema, pipe } from "effect";

import { fractionIn, held } from "#/motion/index.ts";
import {
  FULL_SHARE,
  LOWEST_ALLOWED,
  NO_AMOUNT,
  ORIGIN,
  PERCENT_SCALE,
  SINGLE_UNIT,
  START_INDEX,
} from "#/numbers.ts";
import type { TreeItem, TreeRow } from "#/tree/index.ts";

/**
 * @hime5 dorvelin.waterfall.span
 * @stability experimental
 */
export const WaterfallSpan = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  start: Schema.Finite,
  end: Schema.Finite,
  parent: Schema.optional(Schema.String),
});

/** @internal */
export type TimedSpan = typeof WaterfallSpan.Type;

/**
 * @hime5 dorvelin.waterfall.window
 * @stability experimental
 */
export const TimeWindow = Schema.Struct({ start: Schema.Finite, end: Schema.Finite });

/** @stability experimental */
export const timeWindowSchema = (): typeof TimeWindow => TimeWindow;

/** @stability experimental */
export type Shown = typeof TimeWindow.Type;

/** @hime5 dorvelin.waterfall.root */
const ROOT = "";

/** @internal */
export const spanTree = (spans: readonly TimedSpan[]): readonly TreeItem[] => {
  const ids = pipe(
    spans,
    Arr.map(({ id }) => id),
    HashSet.fromIterable,
  );
  const byParent = pipe(
    spans,
    Arr.groupBy(({ parent = ROOT }) => {
      if (HashSet.has(ids, parent)) {
        return parent;
      }
      return ROOT;
    }),
  );
  const under = (parent: string): readonly TreeItem[] =>
    pipe(
      Rec.get(byParent, parent),
      Option.getOrElse((): readonly TimedSpan[] => []),
      Arr.map(({ id, label }) => ({ value: id, label, children: under(id) })),
    );
  return under(ROOT);
};

/** @internal */
export const wholeWindow = (spans: readonly TimedSpan[]): Shown =>
  pipe(
    Option.liftPredicate(spans, Arr.isReadonlyArrayNonEmpty),
    Option.map((some) => ({
      start: pipe(
        some,
        Arr.map(({ start }) => start),
        Arr.min(Num.Order),
      ),
      end: pipe(
        some,
        Arr.map(({ end }) => end),
        Arr.max(Num.Order),
      ),
    })),
    Option.getOrElse(() => ({ start: START_INDEX, end: FULL_SHARE })),
  );

/**
 * @hime5 dorvelin.waterfall.bar
 * @internal
 */
export interface Bar {
  readonly left: number;
  readonly width: number;
  readonly cut: boolean;
}

const barOf = ({ start, end }: TimedSpan, shown: Shown): Bar => {
  const within = Num.clamp({ minimum: LOWEST_ALLOWED, maximum: FULL_SHARE });
  const from = fractionIn(start, shown.start, shown.end);
  const to = fractionIn(end, shown.start, shown.end);
  return {
    left: within(from) * PERCENT_SCALE,
    width: (within(to) - within(from)) * PERCENT_SCALE,
    cut: from < ORIGIN || to > FULL_SHARE,
  };
};

/** @hime5 dorvelin.waterfall.tick-steps */
const TICK_STEPS = { one: 1, two: 2, five: 5, ten: 10 } as const;

/** @hime5 dorvelin.waterfall.tick-base */
const TICK_BASE = 10;

/** @stability experimental */
export const ticksIn = ({ start, end }: Shown, most: number): readonly number[] => {
  const rough = (end - start) / Math.max(most, SINGLE_UNIT);
  if (rough <= ORIGIN) {
    return [start];
  }
  const scale = TICK_BASE ** Math.floor(Math.log10(rough));
  const step = pipe(
    Rec.values(TICK_STEPS),
    Arr.map((size) => size * scale),
    Arr.findFirst((size) => size >= rough),
    Option.getOrElse(() => rough),
  );
  const first = Math.ceil(start / step);
  const last = Math.floor(end / step);
  if (first > last) {
    return [];
  }
  return pipe(
    Arr.range(first, last),
    Arr.map((count) => held(count * step, start, end)),
  );
};

/** @internal */
export const placesOf = (rows: readonly TreeRow[], id: string): readonly number[] =>
  pipe(
    rows,
    Arr.findFirstIndex((row) => row.value === id),
    Option.toArray,
  );

/** @internal */
export const placeOf = (rows: readonly TreeRow[], id: string): number =>
  pipe(
    Arr.head(placesOf(rows, id)),
    Option.getOrElse(() => NO_AMOUNT),
  );

/** @internal */
export const rowsAt = (rows: readonly TreeRow[], places: readonly number[]): readonly TreeRow[] =>
  pipe(
    places,
    Arr.flatMap((place) => Option.toArray(Arr.get(rows, place))),
  );

/** @hime5 dorvelin.waterfall.no-bar */
const NO_BAR: Bar = { left: 0, width: 0, cut: true };

/** @internal */
export const barFor = (spans: readonly TimedSpan[], shown: Shown, id: string): Bar =>
  pipe(
    spans,
    Arr.findFirst((span) => span.id === id),
    Option.map((span) => barOf(span, shown)),
    Option.getOrElse(() => NO_BAR),
  );

/** @internal */
export const percentAt = (at: number, shown: Shown): string =>
  `${fractionIn(at, shown.start, shown.end) * PERCENT_SCALE}%`;
