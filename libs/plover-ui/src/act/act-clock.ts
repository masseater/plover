import { Duration, pipe } from "effect";

/**
 * @hime5 plover.design-system.act-clock.act-clock
 * @stability experimental
 */
export interface ActClock {
  readonly kind: "scrolled" | "timed";
  readonly seconds: number;
}

/** @stability experimental */
export const scrolled = (options: Readonly<{ screens: number }>): ActClock => ({
  kind: "scrolled",
  seconds: options.screens,
});

/** @stability experimental */
export const timed = (length: Duration.Input): ActClock => ({
  kind: "timed",
  seconds: pipe(Duration.fromInputUnsafe(length), Duration.toSeconds),
});
