import { FULL_SHARE, LOWEST_ALLOWED, NO_AMOUNT } from "#/numbers.ts";

import { held } from "./range.ts";
import { springAt } from "./spring.ts";
import type { Moment, Spring } from "./spring.ts";

/** @hime5 dorvelin.motion.time-constant */
const TIME_CONSTANT = 0.325;

/** @hime5 dorvelin.motion.still */
const STILL = 1;

/**
 * @hime5 dorvelin.motion.throw
 * @stability experimental
 */
export interface Throw {
  readonly from: number;
  readonly velocity: number;
  readonly timeConstant?: number | undefined;
}

/**
 * @hime5 dorvelin.motion.walls
 * @stability experimental
 */
export interface Walls {
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly spring?: typeof Spring.Type | undefined;
}

/** @stability experimental */
export const inertiaAt = (
  { from, velocity, timeConstant = TIME_CONSTANT }: Throw,
  seconds: number,
): Moment => {
  const left = Math.exp(-Math.max(LOWEST_ALLOWED, seconds) / timeConstant);
  return { value: from + velocity * timeConstant * (FULL_SHARE - left), velocity: velocity * left };
};

/** @stability experimental */
export const restingPlace = ({ from, velocity, timeConstant = TIME_CONSTANT }: Throw): number =>
  from + velocity * timeConstant;

/** @stability experimental */
export const inertiaSeconds = ({ velocity, timeConstant = TIME_CONSTANT }: Throw): number =>
  Math.max(LOWEST_ALLOWED, Math.log(Math.abs(velocity) / STILL) * timeConstant);

const secondsTo = (
  wall: number,
  { from, velocity, timeConstant = TIME_CONSTANT }: Throw,
): number => {
  const used = (wall - from) / (velocity * timeConstant);
  if (used >= FULL_SHARE) {
    return NO_AMOUNT;
  }
  return Math.max(LOWEST_ALLOWED, -timeConstant * Math.log(FULL_SHARE - used));
};

/** @stability experimental */
export const boundedInertiaAt = (
  thrown: Throw,
  { min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY, spring = {} }: Walls,
  seconds: number,
): Moment => {
  const rest = restingPlace(thrown);
  const wall = held(rest, min, max);
  if (wall === rest) {
    return inertiaAt(thrown, seconds);
  }
  const reached = secondsTo(wall, thrown);
  if (seconds < reached) {
    return inertiaAt(thrown, seconds);
  }
  const hit = inertiaAt(thrown, reached);
  const travel = { from: hit.value, to: wall, velocity: hit.velocity };
  return springAt(spring, travel, seconds - reached);
};
