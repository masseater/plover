/**
 * @hime5 dorvelin.numbers.zero
 * @internal
 */
export const ZERO = 0;

/**
 * @hime5 dorvelin.numbers.one
 * @internal
 */
export const ONE = 1;

/**
 * @hime5 dorvelin.numbers.two
 * @internal
 */
export const TWO = 2;

/**
 * @hime5 dorvelin.numbers.hundred
 * @internal
 */
export const HUNDRED = 100;

/**
 * @hime5 dorvelin.numbers.neighbors
 * @internal
 */
export const NEIGHBORS = { previous: -1, next: 1 } as const;

/** @internal */
export type Neighbor = keyof typeof NEIGHBORS;
