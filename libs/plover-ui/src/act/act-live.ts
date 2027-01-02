import { Array as Arr, Effect, Number as Num, Option, Predicate, Stream, pipe } from "effect";
import { Mount } from "effect/ui";

import { CLOCK_KIND } from "./act-clock.ts";
import type { ActClock } from "./act-clock.ts";

/**
 * @hime5 plover.design-system.act-live.play
 * @stability experimental
 */
export type Play = (root: HTMLElement, progress: () => number) => void;

/**
 * @hime5 plover.design-system.act-live.performance
 * @internal
 */
export interface Performance {
  readonly clock: ActClock;
  readonly still: number;
  readonly play: Option.Option<Play>;
}

/**
 * @hime5 plover.design-system.act-live.state-attribute
 * @internal
 */
export const ACT_STATE = "data-act-state";

/** @hime5 plover.design-system.act-live.playing */
const PLAYING = "playing";

/** @hime5 plover.design-system.act-live.millis-per-second */
const MILLIS_PER_SECOND = 1000;

/** @hime5 plover.design-system.act-live.seen-share */
const SEEN = { threshold: 0.5 };

/** @hime5 plover.design-system.act-live.reduced-motion */
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** @hime5 plover.design-system.act-live.whole */
const WHOLE = { minimum: 0, maximum: 1 };

const onceSeen = (node: HTMLElement, run: () => void): (() => void) => {
  const observer = new IntersectionObserver((entries) => {
    const seen = pipe(
      entries,
      Arr.some(({ isIntersecting }) => isIntersecting),
    );
    if (seen) {
      observer.disconnect();
      run();
    }
  }, SEEN);
  observer.observe(node);
  return () => {
    observer.disconnect();
  };
};

/** @hime5 plover.design-system.act-live.start */
type Start = (node: HTMLElement) => Effect.Effect<() => void>;

const mounted =
  (start: Start) =>
  (node: HTMLElement): Stream.Stream<never> =>
    Stream.unwrap(
      Effect.acquireRelease(start(node), (stop) => Effect.sync(stop)).pipe(Effect.as(Stream.never)),
    );

const startedWhenSeen: Start = (node) =>
  Effect.sync(() =>
    onceSeen(node, () => {
      node.setAttribute(ACT_STATE, PLAYING);
    }),
  );

const PlayWhenSeen = Mount.makeStream("PlayWhenSeen", {}, mounted(startedWhenSeen));

/**
 * @hime5 plover.design-system.act-live.play-when-seen-mount
 * @internal
 */
export const PLAY_WHEN_SEEN = PlayWhenSeen();

/** @hime5 plover.design-system.act-live.pointer */
const POINTER = "plover-act-on";

const isPointer = (animation: Animation): boolean =>
  animation instanceof CSSAnimation && animation.animationName === POINTER;

const scrolledPart = (node: HTMLElement, still: number): number =>
  pipe(
    node.getAnimations(),
    Arr.findFirst(isPointer),
    Option.flatMapNullishOr(({ effect }) => effect),
    Option.flatMapNullishOr((effect) => effect.getComputedTiming().progress),
    Option.getOrElse(() => still),
  );

/** @hime5 plover.design-system.act-live.root */
const ROOT = ":scope > * > *";

const playedIn = (node: HTMLElement): readonly Animation[] =>
  pipe(node.getAnimations({ subtree: true }), Arr.filter(Predicate.not(isPointer)));

const soughtAt = (node: HTMLElement, at: number): readonly Animation[] => {
  const animations = playedIn(node);
  for (const animation of animations) {
    animation.pause();
    animation.currentTime = at;
  }
  return animations;
};

const eachFrame = (run: () => void): (() => void) => {
  let next = 0;
  const step = (): void => {
    run();
    next = requestAnimationFrame(step);
  };
  step();
  return () => {
    cancelAnimationFrame(next);
  };
};

const rootOf = (node: HTMLElement): Option.Option<HTMLElement> =>
  Option.liftPredicate(node.querySelector(ROOT), (root) => root instanceof HTMLElement);

/** @hime5 plover.design-system.act-live.staged */
interface Staged {
  readonly node: HTMLElement;
  readonly length: number;
  readonly perform: (progress: () => number) => void;
  readonly now: () => number;
}

const followed = ({ node, length, perform }: Staged, progress: () => number): (() => void) => {
  perform(progress);
  return eachFrame(() => {
    soughtAt(node, progress() * length);
  });
};

const playedOnce = ({ node, length, perform, now }: Staged): (() => void) => {
  const release = eachFrame(() => {
    soughtAt(node, WHOLE.minimum);
  });
  const unwatch = onceSeen(node, () => {
    const from = now();
    release();
    for (const animation of playedIn(node)) {
      animation.play();
    }
    perform(() => pipe((now() - from) / length, Num.clamp(WHOLE)));
  });
  return () => {
    release();
    unwatch();
  };
};

const clocked = ({ clock, still }: Performance, staged: Staged): (() => void) => {
  const { node, length, now } = staged;
  if (globalThis.matchMedia(REDUCED_MOTION).matches) {
    return followed(staged, () => still);
  }
  if (clock.kind === CLOCK_KIND.scrolled) {
    return followed(staged, () => scrolledPart(node, still));
  }
  if (clock.kind === CLOCK_KIND.looped) {
    const from = now();
    return followed(staged, () => ((now() - from) % length) / length);
  }
  return playedOnce(staged);
};

const performed =
  (performance: Performance): Start =>
  (node) =>
    Effect.sync(() =>
      clocked(performance, {
        node,
        length: performance.clock.seconds * MILLIS_PER_SECOND,
        now: () => globalThis.performance.now(),
        perform: (progress): void => {
          for (const [root, play] of Option.toArray(Option.all([rootOf(node), performance.play]))) {
            play(root, progress);
          }
        },
      }),
    );

/** @internal */
export const liveMount = (performance: Performance): ReturnType<typeof PlayWhenSeen> =>
  Mount.makeStream("LiveAct", {}, mounted(performed(performance)))();
