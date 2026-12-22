import { Option, Schema, pipe } from "effect";

import { held, snapped } from "#/motion/index.ts";
import { HUNDRED, ONE, ZERO } from "#/numbers.ts";

import { behavior } from "./behavior.ts";
import { markedBy } from "./connect.ts";
import { Phase, onArrows, trackPull } from "./drag.ts";

/** @hime5 dorvelin.behaviors.span-attribute */
const SPAN = "data-span";

/** @hime5 dorvelin.behaviors.grip-attribute */
const GRIP = "data-span-grip";

/**
 * @hime5 dorvelin.behaviors.span-grip
 * @stability experimental
 */
export const SpanGrip = Schema.Literals(["start", "end", "body"]);

/**
 * @hime5 dorvelin.behaviors.span-pull
 * @stability experimental
 */
export const SpanPull = Schema.Struct({
  phase: Phase,
  id: Schema.String,
  grip: SpanGrip,
  by: Schema.Finite,
});

/** @stability experimental */
export const spanPullSchema = (): typeof SpanPull => SpanPull;

/**
 * @hime5 dorvelin.behaviors.span
 * @stability experimental
 */
export const Span = Schema.Struct({ start: Schema.Finite, end: Schema.Finite });

/** @stability experimental */
export const spanSchema = (): typeof Span => Span;

/** @stability experimental */
export type AnySpan = typeof Span.Type;

const gripOf = (target: EventTarget | null): typeof SpanGrip.Type =>
  pipe(
    markedBy(target, GRIP),
    Option.filter(Schema.is(SpanGrip)),
    Option.getOrElse(() => "body" as const),
  );

/** @stability experimental */
export const TrackSpans = behavior<typeof SpanPull.Type>()(
  "DorvelinTrackSpans",
  { step: Schema.optional(Schema.Finite) },
  ({ node, signal, latest, tell }) => {
    node.style.touchAction = "none";
    trackPull(node, {
      signal,
      accepts: ({ target }) => Option.isSome(markedBy(target, SPAN)),
      pulled: ({ phase, origin, dx }) => {
        pipe(
          markedBy(origin, SPAN),
          Option.map((id) => {
            tell({ phase, id, grip: gripOf(origin), by: dx / node.clientWidth });
            return id;
          }),
        );
      },
    });
    const step = (): number => latest().step ?? ONE / HUNDRED;
    onArrows(node, { signal, step }, ({ dx }, { target }) =>
      pipe(
        markedBy(target, SPAN),
        Option.filter(() => dx !== ZERO),
        Option.map((id) => {
          tell({ phase: "end", id, grip: gripOf(target), by: dx });
          return id;
        }),
        Option.isSome,
      ),
    );
  },
);

/**
 * @hime5 dorvelin.behaviors.span-limits
 * @stability experimental
 */
export interface SpanLimits {
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly step?: number | undefined;
  readonly shortest?: number | undefined;
}

/** @stability experimental */
export const editedSpan = (
  { start, end }: AnySpan,
  { grip, by }: Pick<typeof SpanPull.Type, "grip" | "by">,
  { min = ZERO, max = ONE, step = ZERO, shortest = ZERO }: SpanLimits = {},
): AnySpan => {
  if (grip === "start") {
    return { start: held(snapped(start + by, step, min), min, end - shortest), end };
  }
  if (grip === "end") {
    return { start, end: held(snapped(end + by, step, min), start + shortest, max) };
  }
  const length = end - start;
  const next = held(snapped(start + by, step, min), min, max - length);
  return { start: next, end: next + length };
};
