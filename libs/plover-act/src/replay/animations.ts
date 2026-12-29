import { Array as Arr, MutableRef, pipe } from "effect";

import { NONE } from "#/arithmetic/index.ts";
import type { Problem } from "#/take/index.ts";

/** @hime5 plover.plover-act.replay.animations.held */
interface Held {
  readonly animation: Animation;
  readonly born: number;
}

/**
 * @hime5 plover.plover-act.replay.animations.reel
 * @internal
 */
export interface Reel {
  readonly seek: (time: number) => void;
  readonly ended: () => boolean;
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

const isOver = ({ effect, playbackRate }: Animation, time: number): boolean =>
  effect !== null && playbackRate > NONE && time >= Number(effect.getComputedTiming().endTime);

const rewind = (animation: Animation, time: number): void => {
  if (animation.playState === "finished") {
    animation.pause();
  }
  animation.currentTime = time;
};

/** @internal */
export const reelOf = (stage: Element, heard: boolean): Reel => {
  const news = MutableRef.make(false);
  const held: Held[] = [];
  const strays = new Set<string>();
  const known = new Set<Animation>();
  const adopt = (time: number): void => {
    for (const animation of stage.getAnimations({ subtree: true })) {
      if (!known.has(animation)) {
        known.add(animation);
        if (animation.timeline !== document.timeline) {
          strays.add(nameOf(animation));
        }
        animation.pause();
        held.push({ animation, born: time });
      }
    }
  };
  const moveTo = (animation: Animation, time: number): void => {
    if (!isOver(animation, time)) {
      rewind(animation, time);
    } else if (animation.playState !== "finished") {
      animation.finish();
      MutableRef.set(news, heard);
    }
  };
  const seek = (time: number): void => {
    adopt(time);
    for (const { animation, born } of held) {
      if (animation.playState !== "idle") {
        moveTo(animation, time - born);
      }
    }
  };
  const ended = (): boolean => MutableRef.getAndSet(news, false);
  const problems = (): readonly Problem[] =>
    pipe(
      [...strays],
      Arr.map((part) => ({ part, what: OWN_TIMELINE })),
    );
  return { seek, ended, problems };
};
