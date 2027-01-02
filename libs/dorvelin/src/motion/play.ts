import { Effect, Queue, Stream, pipe } from "effect";

import { NO_AMOUNT } from "#/numbers.ts";

import { settleSeconds, springAt } from "./spring.ts";
import type { Moment, Spring, Travel } from "./spring.ts";

/** @hime5 dorvelin.motion.reduced-query */
const REDUCED = "(prefers-reduced-motion: reduce)";

/** @hime5 dorvelin.motion.millis-in-second */
const MILLIS = 1000;

/** @stability experimental */
export const prefersReducedMotion = (): boolean => globalThis.matchMedia(REDUCED).matches;

/**
 * @hime5 dorvelin.motion.motion
 * @stability experimental
 */
export interface Motion {
  readonly at: (seconds: number) => Moment;
  readonly seconds: number;
  readonly reduced?: boolean | undefined;
}

const running = (
  { at, seconds, reduced = prefersReducedMotion() }: Motion,
  shown: (moment: Moment) => void,
  finished: () => void,
): Effect.Effect<() => void> =>
  Effect.sync(() => {
    const start = performance.now();
    const state = { frame: NO_AMOUNT };
    const step = (now: number): void => {
      const passed = (now - start) / MILLIS;
      if (reduced || passed >= seconds) {
        shown(at(seconds));
        finished();
        return;
      }
      shown(at(passed));
      state.frame = requestAnimationFrame(step);
    };
    state.frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(state.frame);
    };
  });

/** @stability experimental */
export const played = (motion: Motion): Stream.Stream<Moment> =>
  Stream.callback<Moment>((queue) =>
    pipe(
      Effect.acquireRelease(
        running(
          motion,
          (moment) => {
            Queue.offerUnsafe(queue, moment);
          },
          () => {
            Queue.endUnsafe(queue);
          },
        ),
        (stop) => Effect.sync(stop),
      ),
      Effect.asVoid,
    ),
  );

/** @stability experimental */
export const playedSpring = (spring: typeof Spring.Type, travel: Travel): Stream.Stream<Moment> =>
  played({ at: (seconds) => springAt(spring, travel, seconds), seconds: settleSeconds(spring) });
