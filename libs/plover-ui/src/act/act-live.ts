import { Array as Arr, Effect, Number as Num, Option, Predicate, Stream, pipe } from "effect";
import { Mount } from "effect/ui";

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

/** @hime5 plover.design-system.act-live.second */
const SECOND = 1000;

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
type Start = (node: HTMLElement) => () => void;

const mounted =
  (start: Start) =>
  (node: HTMLElement): Stream.Stream<never> =>
    Stream.unwrap(
      Effect.acquireRelease(
        Effect.sync(() => start(node)),
        (stop) => Effect.sync(stop),
      ).pipe(Effect.as(Stream.never)),
    );

const startedWhenSeen = (node: HTMLElement): (() => void) =>
  onceSeen(node, () => {
    node.setAttribute(ACT_STATE, PLAYING);
  });

/** @hime5 plover.design-system.act-live.play-when-seen */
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

const seekAll = (node: HTMLElement, at: number): void => {
  for (const animation of playedIn(node)) {
    animation.pause();
    animation.currentTime = at;
  }
};

const playAll = (node: HTMLElement): void => {
  for (const animation of playedIn(node)) {
    animation.play();
  }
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

const perform = (node: HTMLElement, play: Option.Option<Play>, progress: () => number): void => {
  const root = node.querySelector(ROOT);
  if (root instanceof HTMLElement && Option.isSome(play)) {
    play.value(root, progress);
  }
};

/** @hime5 plover.design-system.act-live.staged */
interface Staged {
  readonly node: HTMLElement;
  readonly length: number;
  readonly play: Option.Option<Play>;
}

const followed = ({ node, length, play }: Staged, progress: () => number): (() => void) => {
  perform(node, play, progress);
  return eachFrame(() => {
    seekAll(node, progress() * length);
  });
};

const playedOnce = ({ node, length, play }: Staged): (() => void) => {
  const release = eachFrame(() => {
    seekAll(node, WHOLE.minimum);
  });
  const unwatch = onceSeen(node, () => {
    const from = performance.now();
    release();
    playAll(node);
    perform(node, play, () => pipe((performance.now() - from) / length, Num.clamp(WHOLE)));
  });
  return () => {
    release();
    unwatch();
  };
};

const performed =
  ({ clock, still, play }: Performance) =>
  (node: HTMLElement): (() => void) => {
    const length = clock.seconds * SECOND;
    const staged = { node, length, play };
    if (globalThis.matchMedia(REDUCED_MOTION).matches) {
      return followed(staged, () => still);
    }
    if (clock.kind === "scrolled") {
      return followed(staged, () => scrolledPart(node, still));
    }
    if (clock.kind === "looped") {
      const from = performance.now();
      return followed(staged, () => ((performance.now() - from) % length) / length);
    }
    return playedOnce(staged);
  };

/** @internal */
export const liveMount = (performance: Performance): ReturnType<typeof PlayWhenSeen> =>
  Mount.makeStream("LiveAct", {}, mounted(performed(performance)))();
