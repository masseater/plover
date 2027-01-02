import { Effect, Option, Schema, Struct, pipe } from "effect";

import { behavior } from "#/behavior.ts";
import { held, snapped } from "#/motion/index.ts";
import { FULL_SHARE, LOWEST_ALLOWED, NO_AMOUNT, ORIGIN, PERCENT_SCALE } from "#/numbers.ts";
import { ownGestures } from "#/own-gestures.ts";

import { markedBy } from "./connect.ts";
import { Phase, onArrows, trackPull } from "./drag.ts";

/** @hime5 dorvelin.behaviors.span-attribute */
const SPAN = "data-span";

/** @hime5 dorvelin.behaviors.grip-attribute */
const GRIP = "data-span-grip";

/**
 * @hime5 dorvelin.behaviors.span
 * @stability experimental
 */
export const Span = Schema.Struct({ start: Schema.Finite, end: Schema.Finite });

/** @stability experimental */
export const spanSchema = (): typeof Span => Span;

/** @stability experimental */
export type AnySpan = typeof Span.Type;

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

const pulledStart = (
  { start, end }: AnySpan,
  by: number,
  { min = LOWEST_ALLOWED, step = NO_AMOUNT, shortest = NO_AMOUNT }: SpanLimits,
): AnySpan => ({ start: held(snapped(start + by, step, min), min, end - shortest), end });

const pulledEnd = (
  { start, end }: AnySpan,
  by: number,
  { min = LOWEST_ALLOWED, max = FULL_SHARE, step = NO_AMOUNT, shortest = NO_AMOUNT }: SpanLimits,
): AnySpan => ({ start, end: held(snapped(end + by, step, min), start + shortest, max) });

const pulledBody = (
  { start, end }: AnySpan,
  by: number,
  { min = LOWEST_ALLOWED, max = FULL_SHARE, step = NO_AMOUNT }: SpanLimits,
): AnySpan => {
  const length = end - start;
  const next = held(snapped(start + by, step, min), min, max - length);
  return { start: next, end: next + length };
};

/** @hime5 dorvelin.behaviors.pulled-by-grip */
const PULLED_BY = { start: pulledStart, end: pulledEnd, body: pulledBody };

/**
 * @hime5 dorvelin.behaviors.span-grip
 * @stability experimental
 */
export const SpanGrip = Schema.Literals(Struct.keys(PULLED_BY));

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
  (attached) =>
    Effect.gen(function* attach() {
      const { node, signal, latest, tell } = attached;
      yield* ownGestures(node);
      yield* trackPull(node, {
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
      const step = (): number => latest().step ?? FULL_SHARE / PERCENT_SCALE;
      yield* onArrows(node, { signal, step }, ({ dx }, { target }) =>
        pipe(
          markedBy(target, SPAN),
          Option.filter(() => dx !== ORIGIN),
          Option.map((id) => {
            tell({ phase: "end", id, grip: gripOf(target), by: dx });
            return id;
          }),
          Option.isSome,
        ),
      );
    }),
);

/** @stability experimental */
export const editedSpan = (
  span: AnySpan,
  { grip, by }: Pick<typeof SpanPull.Type, "grip" | "by">,
  limits: SpanLimits = {},
): AnySpan => PULLED_BY[grip](span, by, limits);
