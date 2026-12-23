import { Array as Arr, Number as Num, Option, pipe } from "effect";

import { ONE, TWO, ZERO } from "#/numbers.ts";

/** @stability experimental */
export const mix = (from: number, to: number, amount: number): number =>
  from + (to - from) * amount;

/** @stability experimental */
export const fractionIn = (value: number, from: number, to: number): number => {
  if (from === to) {
    return ZERO;
  }
  return (value - from) / (to - from);
};

/** @stability experimental */
export const held = (value: number, minimum: number, maximum: number): number =>
  pipe(value, Num.clamp({ minimum, maximum: Math.max(minimum, maximum) }));

/**
 * @hime5 dorvelin.motion.stop
 * @stability experimental
 */
export interface Stop {
  readonly at: number;
  readonly value: number;
}

const between = (value: number, before: Stop, after: Stop): number =>
  mix(before.value, after.value, fractionIn(value, before.at, after.at));

/** @stability experimental */
export const interpolated = (stops: Arr.NonEmptyReadonlyArray<Stop>, value: number): number => {
  const first = Arr.headNonEmpty(stops);
  const last = Arr.lastNonEmpty(stops);
  const at = held(value, first.at, last.at);
  return pipe(
    Arr.zip(stops, Arr.drop(stops, ONE)),
    Arr.findFirst(([, after]) => at <= after.at),
    Option.match({
      onNone: () => last.value,
      onSome: ([before, after]) => between(at, before, after),
    }),
  );
};

/** @hime5 dorvelin.motion.band-stiffness */
const BAND_STIFFNESS = 0.55;

/** @stability experimental */
export const rubberBanded = (
  over: number,
  room: number,
  stiffness: number = BAND_STIFFNESS,
): number => {
  if (room <= ZERO) {
    return ZERO;
  }
  const pulled = (Math.abs(over) * stiffness * room) / (room + stiffness * Math.abs(over));
  return Math.sign(over) * pulled;
};

/** @stability experimental */
export const bandedWithin = (
  value: number,
  { low, high, room }: Readonly<{ low: number; high: number; room: number }>,
): number => {
  if (value < low) {
    return low + rubberBanded(value - low, room);
  }
  if (value > high) {
    return high + rubberBanded(value - high, room);
  }
  return value;
};

/** @internal */
export const midpoint = (from: number, to: number): number => (from + to) / TWO;

/** @hime5 dorvelin.motion.snap-digits */
const DIGITS = 10;

/** @stability experimental */
export const snapped = (value: number, step: number, from: number = ZERO): number => {
  if (step <= ZERO) {
    return value;
  }
  return Number((Math.round((value - from) / step) * step + from).toFixed(DIGITS));
};
