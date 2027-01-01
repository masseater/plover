import { Array as Arr, MutableRef, Option, pipe } from "effect";

import { NONE } from "#/arithmetic/index.ts";
import type { Problem } from "#/take/index.ts";

/** @hime5 plover.plover-act.replay.animations.mark */
interface Mark {
  readonly from: number;
  readonly born: number;
  readonly rate: number;
  readonly at: number;
}

/**
 * @hime5 plover.plover-act.replay.animations.reel
 * @internal
 */
export interface Reel {
  readonly seek: (time: number) => void;
  readonly changed: () => boolean;
  readonly problems: () => readonly Problem[];
}

/** @hime5 plover.plover-act.replay.animations.own-timeline */
const OWN_TIMELINE =
  "Sets animation-timeline. Write the animation in plain seconds: the clock of the act ties it to the scroll or to time";

const nameOf = ({ effect }: Animation): string => {
  if (effect instanceof KeyframeEffect && effect.target !== null) {
    return effect.target.getAttribute("class") ?? effect.target.localName;
  }
  return "";
};

const timeOf = ({ currentTime }: Animation): number => Number(currentTime);

const settle = (animation: Animation): void => {
  if (animation.pending) {
    const at = timeOf(animation);
    animation.startTime = document.timeline.currentTime;
    animation.currentTime = at;
  }
};

const beatOf = ({ effect, playState }: Animation): string => {
  if (effect === null) {
    return playState;
  }
  const { currentIteration, delay, localTime } = effect.getComputedTiming();
  return `${playState} ${currentIteration} ${Number(localTime) >= Number(delay)}`;
};

const within = ({ effect, playbackRate }: Animation, time: number): number => {
  if (effect === null) {
    return time;
  }
  if (playbackRate < NONE) {
    return Math.max(time, NONE);
  }
  return Math.min(time, Number(effect.getComputedTiming().endTime));
};

const isMoving = ({ pending, playState }: Animation): boolean =>
  !pending && playState !== "paused" && playState !== "idle";

const isKept = ({ at, rate }: Mark, animation: Animation): boolean =>
  isMoving(animation) && at === timeOf(animation) && rate === animation.playbackRate;

const stepOf = (
  last: MutableRef.MutableRef<number>,
): ((animation: Animation, time: number) => void) => {
  const marks = new WeakMap<Animation, Mark>();
  const markOf = (animation: Animation): Mark =>
    pipe(
      Option.fromUndefinedOr(marks.get(animation)),
      Option.filter((mark) => isKept(mark, animation)),
      Option.getOrElse(() => {
        const at = timeOf(animation);
        return { from: at, born: MutableRef.get(last), rate: animation.playbackRate, at };
      }),
    );
  return (animation: Animation, time: number): void => {
    const mark = markOf(animation);
    marks.set(animation, mark);
    if (animation.playState === "running") {
      settle(animation);
      const { playbackRate: rate } = animation;
      animation.currentTime = within(animation, mark.from + (time - mark.born) * rate);
      marks.set(animation, { ...mark, rate, at: timeOf(animation) });
    }
  };
};

/** @internal */
export const reelOf = (stage: Element, heard: boolean): Reel => {
  const news = MutableRef.make(false);
  const last = MutableRef.make(NONE);
  const strays = new Set<string>();
  const beats = new Map<Animation, string>();
  const step = stepOf(last);
  const note = (animation: Animation): void => {
    const beat = beatOf(animation);
    if (beats.get(animation) !== beat) {
      beats.set(animation, beat);
      MutableRef.set(news, heard);
    }
  };
  const seek = (time: number): void => {
    for (const animation of new Set([...beats.keys(), ...stage.getAnimations({ subtree: true })])) {
      if (animation.timeline === document.timeline) {
        step(animation, time);
      } else {
        strays.add(nameOf(animation));
      }
      note(animation);
    }
    MutableRef.set(last, time);
  };
  const changed = (): boolean => MutableRef.getAndSet(news, false);
  const problems = (): readonly Problem[] =>
    pipe(
      [...strays],
      Arr.map((part) => ({ part, what: OWN_TIMELINE })),
    );
  return { seek, changed, problems };
};
