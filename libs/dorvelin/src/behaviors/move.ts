import { Effect, Option, Schema } from "effect";

import { behavior } from "#/behavior.ts";
import { SINGLE_UNIT } from "#/numbers.ts";
import { ownGestures } from "#/own-gestures.ts";

import { AT_REST, Phase, StepArgs, onArrows, trackPull } from "./drag.ts";
import type { Pull, Way } from "./drag.ts";

/**
 * @hime5 dorvelin.behaviors.drag
 * @stability experimental
 */
export const Drag = Schema.Struct({
  phase: Phase,
  dx: Schema.Finite,
  dy: Schema.Finite,
  velocityX: Schema.Finite,
  velocityY: Schema.Finite,
  by: Schema.Literals(["pointer", "keyboard"]),
});

/** @stability experimental */
export const dragSchema = (): typeof Drag => Drag;

/** @stability experimental */
export type AnyDrag = typeof Drag.Type;

/** @internal */
export const dragOf = ({ phase, dx, dy, velocityX, velocityY }: Pull): AnyDrag => ({
  phase,
  dx,
  dy,
  velocityX,
  velocityY,
  by: "pointer",
});

/** @internal */
export const nudgeOf = ({ dx, dy }: Way): AnyDrag => ({
  phase: "end",
  dx,
  dy,
  velocityX: AT_REST,
  velocityY: AT_REST,
  by: "keyboard",
});

/** @stability experimental */
export const TrackMove = behavior<AnyDrag>()("DorvelinTrackMove", StepArgs, (attached) =>
  Effect.gen(function* attach() {
    const { node, signal, latest, tell } = attached;
    yield* ownGestures(node);
    yield* trackPull(node, {
      signal,
      accepts: () => latest().disabled !== true,
      pulled: (pull) => {
        tell(dragOf(pull));
      },
    });
    const step = (): number =>
      Option.getOrElse(Option.fromUndefinedOr(latest().step), () => SINGLE_UNIT);
    yield* onArrows(node, { signal, step }, (way, event) => {
      if (latest().disabled === true || event.target !== node) {
        return false;
      }
      tell(nudgeOf(way));
      return true;
    });
  }),
);
