import { Effect } from "effect";

import { NO_AMOUNT } from "#/arithmetic/index.ts";
import { placed, settled } from "#/replay/theater/index.ts";
import type { Seek } from "#/replay/theater/index.ts";

const lengthOf = ({ effect }: Animation): number => {
  if (effect === null) {
    return NO_AMOUNT;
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
export const bakedTheater = Effect.fnUntraced(function* bakedTheater(
  markup: string,
  css: string,
): Effect.fn.Return<Seek> {
  const sheet = yield* Effect.promise(() => new CSSStyleSheet().replace(css));
  document.adoptedStyleSheets = [sheet];
  const stage = placed(document, markup);
  yield* settled(stage);
  return seekIn(stage);
});
