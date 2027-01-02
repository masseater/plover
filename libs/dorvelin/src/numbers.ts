/**
 * @hime5 dorvelin.numbers.single-unit
 * @internal
 */
export const SINGLE_UNIT = 1;

/**
 * @hime5 dorvelin.numbers.place-step
 * @internal
 */
export const PLACE_STEP = 1;

/**
 * @hime5 dorvelin.numbers.lowest-allowed
 * @internal
 */
export const LOWEST_ALLOWED = 0;

/**
 * @hime5 dorvelin.numbers.start-index
 * @internal
 */
export const START_INDEX = 0;

/**
 * @hime5 dorvelin.numbers.full-share
 * @internal
 */
export const FULL_SHARE = 1;

/**
 * @hime5 dorvelin.numbers.no-amount
 * @internal
 */
export const NO_AMOUNT = 0;

/**
 * @hime5 dorvelin.numbers.percent-scale
 * @internal
 */
export const PERCENT_SCALE = 100;

/**
 * @hime5 dorvelin.numbers.origin
 * @internal
 */
export const ORIGIN = 0;

/**
 * @hime5 dorvelin.numbers.halves
 * @internal
 */
export const HALVES = 2;

/**
 * @hime5 dorvelin.numbers.only-entry
 * @internal
 */
export const ONLY_ENTRY = 1;

/**
 * @hime5 dorvelin.numbers.after-head
 * @internal
 */
export const AFTER_HEAD = 1;

/**
 * @hime5 dorvelin.numbers.no-entries
 * @internal
 */
export const NO_ENTRIES = 0;

/**
 * @hime5 dorvelin.numbers.both-sides
 * @internal
 */
export const BOTH_SIDES = 2;

/**
 * @hime5 dorvelin.numbers.count-start
 * @internal
 */
export const COUNT_START = 1;

/**
 * @hime5 dorvelin.numbers.pair-size
 * @internal
 */
export const PAIR_SIZE = 2;

/**
 * @hime5 dorvelin.numbers.neighbors
 * @internal
 */
export const NEIGHBORS = { previous: -1, next: 1 } as const;

/** @internal */
export type Neighbor = keyof typeof NEIGHBORS;
