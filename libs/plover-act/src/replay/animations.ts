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
  readonly problems: readonly Problem[];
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

/** @internal */
export const reelOf = (stage: Element): Reel => {
  const held: Held[] = [];
  const problems: Problem[] = [];
  const known = new Set<Animation>();
  const adopt = (time: number): void => {
    for (const animation of stage.getAnimations({ subtree: true })) {
      if (!known.has(animation)) {
        known.add(animation);
        if (animation.timeline !== document.timeline) {
          problems.push({ part: nameOf(animation), what: OWN_TIMELINE });
        }
        animation.pause();
        held.push({ animation, born: time });
      }
    }
  };
  const seek = (time: number): void => {
    adopt(time);
    for (const { animation, born } of held) {
      if (animation.playState !== "idle") {
        animation.currentTime = time - born;
      }
    }
  };
  return { seek, problems };
};
