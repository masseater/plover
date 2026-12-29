import { Array as Arr, Effect, Number as Num, Option, Stream, pipe } from "effect";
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

const scrolledPart = (node: HTMLElement): number => {
  const { top, height } = node.getBoundingClientRect();
  const span = height - node.ownerDocument.documentElement.clientHeight;
  return pipe(-top / span, Num.clamp(WHOLE));
};

/** @hime5 plover.design-system.act-live.root */
const ROOT = ":scope > * > *";

const seekAll = (node: HTMLElement, at: number): void => {
  for (const animation of node.getAnimations({ subtree: true })) {
    animation.pause();
    animation.currentTime = at;
  }
};

const playAll = (node: HTMLElement): void => {
  for (const animation of node.getAnimations({ subtree: true })) {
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

const performed =
  ({ clock, still, play }: Performance) =>
  (node: HTMLElement): (() => void) => {
    const length = clock.seconds * SECOND;
    if (globalThis.matchMedia(REDUCED_MOTION).matches) {
      perform(node, play, () => still);
      return eachFrame(() => {
        seekAll(node, still * length);
      });
    }
    if (clock.kind === "scrolled") {
      perform(node, play, () => scrolledPart(node));
      return eachFrame(() => {
        seekAll(node, scrolledPart(node) * length);
      });
    }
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

/** @internal */
export const liveMount = (performance: Performance): ReturnType<typeof PlayWhenSeen> =>
  Mount.makeStream("LiveAct", {}, mounted(performed(performance)))();
