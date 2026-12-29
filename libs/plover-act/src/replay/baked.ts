import { Effect } from "effect";

import { NONE } from "#/arithmetic/index.ts";

import { placed, settled } from "./theater.ts";
import type { Seek } from "./theater.ts";

const lengthOf = ({ effect }: Animation): number => {
  if (effect === null) {
    return NONE;
  }
  return Number(effect.getComputedTiming().duration);
};

const seekIn =
  (stage: Element): Seek =>
  (part) =>
    Effect.sync(() => {
      for (const animation of stage.getAnimations({ subtree: true })) {
        animation.timeline = document.timeline;
        animation.pause();
        animation.currentTime = part * lengthOf(animation);
      }
    });

/** @internal */
export const bakedTheater = (markup: string, css: string): Effect.Effect<Seek> =>
  Effect.gen(function* theater() {
    const sheet = yield* Effect.promise(() => new CSSStyleSheet().replace(css));
    document.adoptedStyleSheets = [sheet];
    const stage = placed(markup);
    yield* settled(stage);
    return seekIn(stage);
  });
