import { MutableRef, Predicate, Schema } from "effect";

import { behavior, trackPull } from "#/behaviors/index.ts";
import { prefersReducedMotion } from "#/motion/index.ts";
import { ONE, TWO } from "#/numbers.ts";

import type { Pushed } from "./places.ts";

/**
 * @hime5 dorvelin.carousel.track-slides
 * @internal
 */
export const TrackSlides = behavior<typeof Pushed.Type>()(
  "DorvelinTrackSlides",
  { shown: Schema.Finite, disabled: Schema.Boolean },
  ({ node, signal, latest, tell }) => {
    node.style.touchAction = "pan-y";
    trackPull(node, {
      signal,
      accepts: () => !latest().disabled,
      pulled: ({ phase, dx, velocityX }) => {
        const width = node.getBoundingClientRect().width / latest().shown;
        const side = ONE - TWO * Number(getComputedStyle(node).direction === "rtl");
        const settled = phase === "end" || phase === "cancel";
        const moved = Number(phase !== "cancel") * side;
        tell({ slides: (dx * moved) / width, velocity: (velocityX * moved) / width, settled });
      },
    });
  },
);

/**
 * @hime5 dorvelin.carousel.turn-by-itself
 * @internal
 */
export const TurnByItself = behavior<"turn">()(
  "DorvelinTurnByItself",
  { every: Schema.optional(Schema.Finite), playing: Schema.Boolean, index: Schema.Finite },
  ({ node, signal, latest, tell, whenChanged, after }) => {
    const state = { held: false };
    const turning = MutableRef.make(() => {
      state.held = false;
    });
    const wait = (): void => {
      MutableRef.get(turning)();
      const { every, playing } = latest();
      if (Predicate.isNotUndefined(every) && playing && !state.held && !prefersReducedMotion()) {
        const stop = after(every, () => {
          if (!node.ownerDocument.hidden) {
            tell("turn");
          }
          wait();
        });
        MutableRef.set(turning, stop);
      }
    };
    const hold = (held: boolean) => (): void => {
      state.held = held;
      wait();
    };
    node.addEventListener("pointerenter", hold(true), { signal });
    node.addEventListener("pointerleave", hold(false), { signal });
    node.addEventListener("focusin", hold(true), { signal });
    node.addEventListener("focusout", hold(false), { signal });
    whenChanged(wait);
    wait();
  },
);
