import { Effect, Function, MutableRef, Predicate, Schema } from "effect";

import { behavior, isSettled, trackPull } from "#/behaviors/index.ts";
import { prefersReducedMotion } from "#/motion/index.ts";
import { BOTH_SIDES, FULL_SHARE } from "#/numbers.ts";

import type { Pushed } from "./places.ts";

/**
 * @internal
 */
export const TrackSlides = behavior<typeof Pushed.Type>()(
  "DorvelinTrackSlides",
  { shown: Schema.Finite, disabled: Schema.Boolean },
  ({ node, signal, latest, tell }) =>
    Effect.gen(function* attach() {
      node.style.touchAction = "pan-y";
      yield* trackPull(node, {
        signal,
        accepts: () => !latest().disabled,
        pulled: ({ phase, dx, velocityX }) => {
          const width = node.getBoundingClientRect().width / latest().shown;
          const side = FULL_SHARE - BOTH_SIDES * Number(getComputedStyle(node).direction === "rtl");
          const settled = isSettled(phase);
          const moved = Number(phase !== "cancel") * side;
          tell({ slides: (dx * moved) / width, velocity: (velocityX * moved) / width, settled });
        },
      });
    }),
);

/**
 * @internal
 */
export const TurnByItself = behavior<"turn">()(
  "DorvelinTurnByItself",
  { every: Schema.optional(Schema.Finite), playing: Schema.Boolean, index: Schema.Finite },
  ({ node, signal, latest, tell, whenChanged, after }) =>
    Effect.sync(() => {
      const holds = { pointed: false, focused: false };
      const turning = MutableRef.make(Function.constVoid);
      const wait = (): void => {
        MutableRef.get(turning)();
        const { every, playing } = latest();
        if (
          Predicate.isNotUndefined(every) &&
          playing &&
          !holds.pointed &&
          !holds.focused &&
          !prefersReducedMotion()
        ) {
          const stop = after(every, () => {
            if (!node.ownerDocument.hidden) {
              tell("turn");
            }
            wait();
          });
          MutableRef.set(turning, stop);
        }
      };
      const hold = (by: keyof typeof holds, held: boolean) => (): void => {
        holds[by] = held;
        wait();
      };
      node.addEventListener("pointerenter", hold("pointed", true), { signal });
      node.addEventListener("pointerleave", hold("pointed", false), { signal });
      node.addEventListener("focusin", hold("focused", true), { signal });
      node.addEventListener("focusout", hold("focused", false), { signal });
      whenChanged(wait);
      wait();
    }),
);
