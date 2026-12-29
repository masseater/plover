import { Array as Arr, Number as Num, Option, String as Str, pipe } from "effect";

/**
 * @hime5 plover.plover-act.arithmetic.none
 * @internal
 */
export const NONE = 0;

/**
 * @hime5 plover.plover-act.arithmetic.one
 * @internal
 */
export const ONE = 1;

/**
 * @hime5 plover.plover-act.arithmetic.pair
 * @internal
 */
export const PAIR = 2;

/**
 * @hime5 plover.plover-act.arithmetic.half
 * @internal
 */
export const HALF = 0.5;

/**
 * @hime5 plover.plover-act.arithmetic.percent
 * @internal
 */
export const PERCENT = 100;

/**
 * @hime5 plover.plover-act.arithmetic.second
 * @internal
 */
export const SECOND = 1000;

/** @hime5 plover.plover-act.arithmetic.digits */
const DIGITS = { most: 3, close: 0.0006 };

/** @internal */
export const at = (row: readonly number[], index: number): number => row[index] ?? NONE;

/** @internal */
export const largest = (values: readonly number[]): number => Math.max(NONE, ...values);

/** @internal */
export const indices = (length: number): readonly number[] =>
  Arr.takeWhile(Arr.range(NONE, length), (index) => index < length);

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
export const numberIn = (text: string): number => at(numbersIn(text), NONE);
