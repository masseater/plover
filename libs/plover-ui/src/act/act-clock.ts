import { Duration, pipe } from "effect";

/**
 * @hime5 plover.design-system.act-clock.act-clock
 * @stability experimental
 */
export interface ActClock {
  readonly kind: "scrolled" | "timed" | "looped";
  readonly seconds: number;
}

/** @stability experimental */
export const scrolled = (options: Readonly<{ screens: number }>): ActClock => ({
  kind: "scrolled",
  seconds: options.screens,
});

const secondsOf = (length: Duration.Input): number =>
  pipe(Duration.fromInputUnsafe(length), Duration.toSeconds);

/** @stability experimental */
export const timed = (length: Duration.Input): ActClock => ({
  kind: "timed",
  seconds: secondsOf(length),
});

/** @stability experimental */
export const looped = (length: Duration.Input): ActClock => ({
  kind: "looped",
  seconds: secondsOf(length),
});
