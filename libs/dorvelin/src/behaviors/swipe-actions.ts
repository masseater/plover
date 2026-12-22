import { MutableRef, Option, Schema, pipe } from "effect";

import { stateless } from "#/flag.ts";
import { bandedWithin, held } from "#/motion/index.ts";
import { ONE, TWO, ZERO } from "#/numbers.ts";

import { behavior } from "./behavior.ts";
import { markedBy } from "./connect.ts";
import { Phase, trackPull } from "./drag.ts";

/** @hime5 dorvelin.behaviors.swipe-side-attribute */
const SIDE = "data-swipe-side";

/** @hime5 dorvelin.behaviors.flick */
const FLICK = 500;

/** @hime5 dorvelin.behaviors.stretch-room */
const ROOM = 60;

/**
 * @hime5 dorvelin.behaviors.swipe-side
 * @stability experimental
 */
export const SwipeSide = Schema.Literals(["start", "end"]);

type Side = typeof SwipeSide.Type;

/**
 * @hime5 dorvelin.behaviors.row-swipe
 * @stability experimental
 */
export const RowSwipe = Schema.Struct({
  phase: Phase,
  offset: Schema.Finite,
  opened: Schema.NullOr(SwipeSide),
});

/** @hime5 dorvelin.behaviors.swipe-sizes */
export interface SwipeSizes {
  readonly opened: Side | null;
  readonly startSize?: number | undefined;
  readonly endSize?: number | undefined;
}

/** @stability experimental */
export const swipeRest = ({ opened, startSize = ZERO, endSize = ZERO }: SwipeSizes): number => {
  if (opened === "start") {
    return startSize;
  }
  if (opened === "end") {
    return -endSize;
  }
  return ZERO;
};

/** @stability experimental */
export const settledSwipe = (
  { offset, velocity }: Readonly<{ offset: number; velocity: number }>,
  { startSize = ZERO, endSize = ZERO }: Omit<SwipeSizes, "opened">,
): Side | null => {
  const aim = offset + held(velocity / FLICK, -ONE, ONE) * Math.max(startSize, endSize);
  const start = Option.liftPredicate(
    "start" as const,
    () => startSize > ZERO && aim > startSize / TWO,
  );
  return pipe(
    start,
    Option.orElse(() =>
      Option.liftPredicate("end" as const, () => endSize > ZERO && -aim > endSize / TWO),
    ),
    Option.getOrNull,
  );
};

/** @stability experimental */
export const TrackSwipeActions = behavior<typeof RowSwipe.Type>()(
  "DorvelinTrackSwipeActions",
  {
    opened: Schema.NullOr(SwipeSide),
    startSize: Schema.optional(Schema.Finite),
    endSize: Schema.optional(Schema.Finite),
  },
  ({ node, signal, latest, tell }) => {
    node.style.touchAction = "pan-y";
    const base = MutableRef.make(ZERO);
    const rest = (opened: Side | null): void => {
      tell({ phase: "end", offset: swipeRest({ ...latest(), opened }), opened });
    };
    trackPull(node, {
      signal,
      pulled: ({ phase, dx, velocityX }) => {
        const { opened, startSize = ZERO, endSize = ZERO } = latest();
        if (phase === "start") {
          MutableRef.set(base, swipeRest(latest()));
        }
        const offset = MutableRef.get(base) + dx;
        if (phase === "end") {
          rest(settledSwipe({ offset, velocity: velocityX }, latest()));
        } else if (phase === "cancel") {
          rest(opened);
        } else {
          const shown = bandedWithin(offset, { low: -endSize, high: startSize, room: ROOM });
          tell({ phase, offset: shown, opened });
        }
      },
    });
    node.addEventListener(
      "focusin",
      ({ target }) => {
        const side = pipe(
          markedBy(target, SIDE),
          Option.filter(Schema.is(SwipeSide)),
          Option.getOrNull,
        );
        if (side !== latest().opened) {
          rest(side);
        }
      },
      { signal },
    );
    node.addEventListener(
      "keydown",
      ({ key }) => {
        if (key === "Escape" && latest().opened !== null) {
          rest(stateless());
        }
      },
      { signal },
    );
  },
);
