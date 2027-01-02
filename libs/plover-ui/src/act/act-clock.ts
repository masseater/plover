import { Duration, pipe } from "effect";

/**
 * @hime5 plover.design-system.act-clock.clock-kind
 * @stability experimental
 */
export const CLOCK_KIND = { scrolled: "scrolled", timed: "timed", looped: "looped" } as const;

/**
 * @hime5 plover.design-system.act-clock.act-clock
 * @stability experimental
 */
export interface ActClock {
  readonly kind: keyof typeof CLOCK_KIND;
  readonly seconds: number;
}

/** @stability experimental */
export const scrolled = (options: Readonly<{ screens: number }>): ActClock => ({
  kind: CLOCK_KIND.scrolled,
  seconds: options.screens,
});

const secondsOf = (length: Duration.Input): number =>
  pipe(Duration.fromInputUnsafe(length), Duration.toSeconds);

/** @stability experimental */
export const timed = (length: Duration.Input): ActClock => ({
  kind: CLOCK_KIND.timed,
  seconds: secondsOf(length),
});

/** @stability experimental */
export const looped = (length: Duration.Input): ActClock => ({
  kind: CLOCK_KIND.looped,
  seconds: secondsOf(length),
});
