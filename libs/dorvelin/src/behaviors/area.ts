import { Effect, Schema } from "effect";

import { behavior } from "#/behavior.ts";
import { held } from "#/motion/index.ts";
import { FULL_SHARE, LOWEST_ALLOWED, NO_AMOUNT, PERCENT_SCALE } from "#/numbers.ts";
import { ownGestures } from "#/own-gestures.ts";

import { Phase, StepArgs, onArrows, trackPull } from "./drag.ts";
import type { Pull } from "./drag.ts";

/**
 * @hime5 dorvelin.behaviors.point
 * @stability experimental
 */
export const Point = Schema.Struct({ x: Schema.Finite, y: Schema.Finite });

/** @stability experimental */
export const pointSchema = (): typeof Point => Point;

/**
 * @hime5 dorvelin.behaviors.area-point
 * @stability experimental
 */
export const AreaPoint = Schema.Struct({ ...Point.fields, phase: Phase });

/** @stability experimental */
export const areaPointSchema = (): typeof AreaPoint => AreaPoint;

/** @internal */
export type AnyPoint = typeof Point.Type;

const unit = (value: number): number => held(value, LOWEST_ALLOWED, FULL_SHARE);

/** @internal */
export const fractionAt = (node: Element, { x, y }: AnyPoint): AnyPoint => {
  const rect = node.getBoundingClientRect();
  return { x: unit((x - rect.left) / rect.width), y: unit((y - rect.top) / rect.height) };
};

/** @internal */
export const placeAt = (node: Element, { x, y }: AnyPoint): AnyPoint => {
  const rect = node.getBoundingClientRect();
  return { x: x - rect.left, y: y - rect.top };
};

/** @stability experimental */
export const TrackArea = behavior<typeof AreaPoint.Type>()(
  "DorvelinTrackArea",
  { ...Point.fields, ...StepArgs },
  (attached) =>
    Effect.gen(function* attach() {
      const { node, signal, latest, tell } = attached;
      const pulled = (pull: Pull): void => {
        tell({ ...fractionAt(node, pull), phase: pull.phase });
      };
      yield* ownGestures(node);
      yield* trackPull(node, {
        signal,
        slack: NO_AMOUNT,
        accepts: () => latest().disabled !== true,
        pulled,
      });
      const step = (): number => latest().step ?? FULL_SHARE / PERCENT_SCALE;
      yield* onArrows(node, { signal, step }, ({ dx, dy }) => {
        const { x, y, disabled } = latest();
        if (disabled === true) {
          return false;
        }
        tell({ x: unit(x + dx), y: unit(y + dy), phase: "end" });
        return true;
      });
    }),
);
