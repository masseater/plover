import { MutableRef, Option, Schema, Struct, pipe } from "effect";

import { behavior } from "#/behavior.ts";
import { stateless } from "#/flag.ts";
import { KEY } from "#/keys.ts";
import { bandedWithin, held } from "#/motion/index.ts";
import { ONE, TWO, ZERO } from "#/numbers.ts";

import { markedBy } from "./connect.ts";
import { Phase, trackPull } from "./drag.ts";

/** @hime5 dorvelin.behaviors.swipe-side-attribute */
const SIDE = "data-swipe-side";

/** @hime5 dorvelin.behaviors.flick */
const FLICK = 500;

/** @hime5 dorvelin.behaviors.stretch-room */
const ROOM = 60;

/** @hime5 dorvelin.behaviors.swipe-towards */
const TOWARDS = { leading: 1, trailing: -1 };

/**
 * @hime5 dorvelin.behaviors.swipe-side
 * @stability experimental
 */
export const SwipeSide = Schema.Literals(Struct.keys(TOWARDS));

/** @stability experimental */
export const swipeSideSchema = (): typeof SwipeSide => SwipeSide;

/** @stability experimental */
export type Side = typeof SwipeSide.Type;

/**
 * @hime5 dorvelin.behaviors.row-swipe
 * @stability experimental
 */
export const RowSwipe = Schema.Struct({
  phase: Phase,
  offset: Schema.Finite,
  opened: Schema.NullOr(SwipeSide),
});

/** @stability experimental */
export const rowSwipeSchema = (): typeof RowSwipe => RowSwipe;

/**
 * @hime5 dorvelin.behaviors.swipe-sizes
 * @stability experimental
 */
export interface SwipeSizes {
  readonly opened: Side | null;
  readonly leadingSize?: number | undefined;
  readonly trailingSize?: number | undefined;
}

/** @stability experimental */
export const swipeRest = ({
  opened,
  leadingSize = ZERO,
  trailingSize = ZERO,
}: SwipeSizes): number => {
  const sizes = { leading: leadingSize, trailing: trailingSize };
  return pipe(
    Option.fromNullOr(opened),
    Option.match({ onNone: () => ZERO, onSome: (side) => TOWARDS[side] * sizes[side] }),
  );
};

/** @stability experimental */
export const settledSwipe = (
  { offset, velocity }: Readonly<{ offset: number; velocity: number }>,
  { leadingSize = ZERO, trailingSize = ZERO }: Omit<SwipeSizes, "opened">,
): Side | null => {
  const aim = offset + held(velocity / FLICK, -ONE, ONE) * Math.max(leadingSize, trailingSize);
  const start: Option.Option<Side> = Option.liftPredicate(
    "leading" as const,
    () => leadingSize > ZERO && aim > leadingSize / TWO,
  );
  return pipe(
    start,
    Option.orElse(() =>
      Option.liftPredicate(
        "trailing" as const,
        () => trailingSize > ZERO && -aim > trailingSize / TWO,
      ),
    ),
    Option.getOrNull,
  );
};

/** @stability experimental */
export const TrackSwipeActions = behavior<typeof RowSwipe.Type>()(
  "DorvelinTrackSwipeActions",
  {
    opened: Schema.NullOr(SwipeSide),
    leadingSize: Schema.optional(Schema.Finite),
    trailingSize: Schema.optional(Schema.Finite),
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
        const { opened, leadingSize = ZERO, trailingSize = ZERO } = latest();
        if (phase === "start") {
          MutableRef.set(base, swipeRest(latest()));
        }
        const offset = MutableRef.get(base) + dx;
        if (phase === "end") {
          rest(settledSwipe({ offset, velocity: velocityX }, latest()));
        } else if (phase === "cancel") {
          rest(opened);
        } else {
          const shown = bandedWithin(offset, { low: -trailingSize, high: leadingSize, room: ROOM });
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
        if (key === KEY.Escape && latest().opened !== null) {
          rest(stateless());
        }
      },
      { signal },
    );
  },
);
