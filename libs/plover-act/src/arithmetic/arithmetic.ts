import { Array as Arr, Number as Num, Option, String as Str, pipe } from "effect";

/**
 * @hime5 plover.plover-act.arithmetic.no-amount
 * @internal
 */
export const NO_AMOUNT = 0;

/**
 * @hime5 plover.plover-act.arithmetic.lowest-allowed
 * @internal
 */
export const LOWEST_ALLOWED = 0;

/**
 * @hime5 plover.plover-act.arithmetic.start-index
 * @internal
 */
export const START_INDEX = 0;

/**
 * @hime5 plover.plover-act.arithmetic.after-head
 * @internal
 */
export const AFTER_HEAD = 1;

/**
 * @hime5 plover.plover-act.arithmetic.no-entries
 * @internal
 */
export const NO_ENTRIES = 0;

/**
 * @hime5 plover.plover-act.arithmetic.place-step
 * @internal
 */
export const PLACE_STEP = 1;

/**
 * @hime5 plover.plover-act.arithmetic.only-entry
 * @internal
 */
export const ONLY_ENTRY = 1;

/**
 * @hime5 plover.plover-act.arithmetic.no-remainder
 * @internal
 */
export const NO_REMAINDER = 0;

/**
 * @hime5 plover.plover-act.arithmetic.midway
 * @internal
 */
export const MIDWAY = 0.5;

/**
 * @hime5 plover.plover-act.arithmetic.single-unit
 * @internal
 */
export const SINGLE_UNIT = 1;

/**
 * @hime5 plover.plover-act.arithmetic.origin
 * @internal
 */
export const ORIGIN = 0;

/**
 * @hime5 plover.plover-act.arithmetic.full-share
 * @internal
 */
export const FULL_SHARE = 1;

/**
 * @hime5 plover.plover-act.arithmetic.pair-size
 * @internal
 */
export const PAIR_SIZE = 2;

/**
 * @hime5 plover.plover-act.arithmetic.both-sides
 * @internal
 */
export const BOTH_SIDES = 2;

/**
 * @hime5 plover.plover-act.arithmetic.parity
 * @internal
 */
export const PARITY = 2;

/**
 * @hime5 plover.plover-act.arithmetic.halves
 * @internal
 */
export const HALVES = 2;

/**
 * @hime5 plover.plover-act.arithmetic.percent
 * @internal
 */
export const PERCENT = 100;

/**
 * @hime5 plover.plover-act.arithmetic.millis-per-second
 * @internal
 */
export const MILLIS_PER_SECOND = 1000;

/** @hime5 plover.plover-act.arithmetic.digits */
const DIGITS = { most: 3, close: 0.0006 };

/** @internal */
export const at = (row: readonly number[], index: number): number => row[index] ?? NO_AMOUNT;

/** @internal */
export const largest = (values: readonly number[]): number => Math.max(LOWEST_ALLOWED, ...values);

/** @internal */
export const indices = (length: number): readonly number[] =>
  Arr.takeWhile(Arr.range(START_INDEX, length), (index) => index < length);

/** @internal */
export const nice = (value: number): number =>
  pipe(
    indices(DIGITS.most),
    Arr.map((digits) => Num.round(value, digits)),
    Arr.findFirst((rounded) => Math.abs(rounded - value) < DIGITS.close),
    Option.getOrElse(() => Num.round(value, DIGITS.most)),
  );

/** @hime5 plover.plover-act.arithmetic.number-text */
const NUMBER_TEXT = /-?[\d.]+(?:e-?\d+)?/gu;

/** @internal */
export const numbersIn = (text: string): readonly number[] =>
  pipe(
    [...Str.matchAll(NUMBER_TEXT)(text)],
    Arr.map(([found]) => Number(found)),
  );

/** @internal */
export const numberIn = (text: string): number => at(numbersIn(text), START_INDEX);
