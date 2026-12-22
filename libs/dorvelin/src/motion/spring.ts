import { Array as Arr, Option, Schema, pipe } from "effect";

import { HUNDRED, ONE, TWO, ZERO } from "#/numbers.ts";

import { held } from "./range.ts";

/**
 * @hime5 dorvelin.motion.spring
 * @stability experimental
 */
export const Spring = Schema.Struct({
  stiffness: Schema.optional(Schema.Finite),
  damping: Schema.optional(Schema.Finite),
  mass: Schema.optional(Schema.Finite),
});

/** @stability experimental */
export const springSchema = (): typeof Spring => Spring;

/** @stability experimental */
export type SpringConfig = typeof Spring.Type;

/**
 * @hime5 dorvelin.motion.travel
 * @stability experimental
 */
export interface Travel {
  readonly from: number;
  readonly to: number;
  readonly velocity?: number | undefined;
}

/**
 * @hime5 dorvelin.motion.moment
 * @stability experimental
 */
export interface Moment {
  readonly value: number;
  readonly velocity: number;
}

/** @hime5 dorvelin.motion.default-stiffness */
const STIFFNESS = 210;

/** @hime5 dorvelin.motion.default-damping */
const DAMPING = 26;

/** @hime5 dorvelin.motion.settled-part */
const SETTLED = 0.001;

/** @hime5 dorvelin.motion.longest-seconds */
const LONGEST = 10;

/** @hime5 dorvelin.motion.easing-stops */
const EASING_STOPS = 40;

/** @hime5 dorvelin.motion.easing-digits */
const EASING_DIGITS = 4;

/** @hime5 dorvelin.motion.millis */
const MILLIS = 1000;

const rates = ({
  stiffness = STIFFNESS,
  damping = DAMPING,
  mass = ONE,
}: SpringConfig): { readonly natural: number; readonly ratio: number } => ({
  natural: Math.sqrt(stiffness / mass),
  ratio: damping / (TWO * Math.sqrt(stiffness * mass)),
});

/** @hime5 dorvelin.motion.release */
interface Release {
  readonly natural: number;
  readonly ratio: number;
  readonly away: number;
  readonly velocity: number;
  readonly seconds: number;
}

const bouncing = ({ natural, ratio, away, velocity, seconds }: Release): Moment => {
  const decay = ratio * natural;
  const turn = natural * Math.sqrt(ONE - ratio * ratio);
  const swing = (velocity + decay * away) / turn;
  const fade = Math.exp(-decay * seconds);
  const cos = Math.cos(turn * seconds);
  const sin = Math.sin(turn * seconds);
  const value = fade * (away * cos + swing * sin);
  return { value, velocity: fade * turn * (swing * cos - away * sin) - decay * value };
};

const critical = ({ natural, away, velocity, seconds }: Release): Moment => {
  const slope = velocity + natural * away;
  const fade = Math.exp(-natural * seconds);
  const value = fade * (away + slope * seconds);
  return { value, velocity: fade * slope - natural * value };
};

const creeping = ({ natural, ratio, away, velocity, seconds }: Release): Moment => {
  const spread = natural * Math.sqrt(ratio * ratio - ONE);
  const slow = -ratio * natural + spread;
  const fast = -ratio * natural - spread;
  const second = (velocity - slow * away) / (fast - slow);
  const slowPart = (away - second) * Math.exp(slow * seconds);
  const fastPart = second * Math.exp(fast * seconds);
  return { value: slowPart + fastPart, velocity: slow * slowPart + fast * fastPart };
};

const releasedAt = (release: Release): Moment => {
  if (release.ratio < ONE) {
    return bouncing(release);
  }
  if (release.ratio === ONE) {
    return critical(release);
  }
  return creeping(release);
};

/** @stability experimental */
export const springAt = (spring: SpringConfig, travel: Travel, seconds: number): Moment => {
  const { value, velocity } = releasedAt({
    ...rates(spring),
    away: travel.from - travel.to,
    velocity: travel.velocity ?? ZERO,
    seconds: Math.max(ZERO, seconds),
  });
  return { value: travel.to + value, velocity };
};

/** @hime5 dorvelin.motion.settle-tries */
const TRIES = 12;

/** @hime5 dorvelin.motion.settle-stretch */
const STRETCH = 0.25;

const isStill = (spring: SpringConfig, seconds: number): boolean => {
  const { value, velocity } = springAt(spring, { from: ONE, to: ZERO }, seconds);
  return Math.hypot(value, velocity / rates(spring).natural) <= SETTLED;
};

/** @stability experimental */
export const settleSeconds = (spring: SpringConfig): number => {
  const { natural, ratio } = rates(spring);
  const slowest = ratio * natural - natural * Math.sqrt(Math.max(ZERO, ratio * ratio - ONE));
  const envelope = -Math.log(SETTLED) / slowest;
  const seconds = pipe(
    Arr.range(ZERO, TRIES),
    Arr.map((tried) => envelope * (ONE + tried * STRETCH)),
    Arr.findFirst((tried) => isStill(spring, tried)),
    Option.getOrElse(() => LONGEST),
  );
  return held(seconds, ONE / HUNDRED, LONGEST);
};

/** @stability experimental */
export const springEasing = (
  spring: SpringConfig,
): { readonly easing: string; readonly millis: number } => {
  const seconds = settleSeconds(spring);
  const stops = pipe(
    Arr.range(ONE, EASING_STOPS - ONE),
    Arr.map((stop) => {
      const at = (stop / EASING_STOPS) * seconds;
      const { value } = springAt(spring, { from: ZERO, to: ONE }, at);
      return String(Number(value.toFixed(EASING_DIGITS)));
    }),
    Arr.join(", "),
  );
  return { easing: `linear(0, ${stops}, 1)`, millis: Math.round(seconds * MILLIS) };
};
