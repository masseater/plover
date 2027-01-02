import { Effect, Schema, String as Str, pipe } from "effect";

import type { Moved } from "#/behaviors/index.ts";
import {
  Camera,
  Edge,
  Phase,
  attachViewport,
  behavior,
  onArrows,
  trackPull,
} from "#/behaviors/index.ts";
import { FULL_SHARE, HALVES, ORIGIN, PERCENT_SCALE, SINGLE_UNIT } from "#/numbers.ts";
import { ownGestures } from "#/own-gestures.ts";

import type { AnySize } from "./geometry.ts";

/** @hime5 dorvelin.image-cropper.view */
const VIEW = "[data-crop-view]";

const sizeOf = (node: Element): AnySize => {
  const { width, height } = node.getBoundingClientRect();
  return { width: Math.max(width, SINGLE_UNIT), height: Math.max(height, SINGLE_UNIT) };
};

/**
 * @internal
 */
export const TrackView = behavior<typeof Moved.Type>()(
  "DorvelinTrackCropView",
  { ...Camera.fields, minZoom: Schema.Finite, maxZoom: Schema.Finite, disabled: Schema.Boolean },
  (attached) =>
    Effect.gen(function* attach() {
      const { node, latest, tell } = attached;
      yield* attachViewport({
        ...attached,
        latest: () => {
          const { x, y, zoom, minZoom, maxZoom } = latest();
          const { width, height } = sizeOf(node);
          const pushed = (FULL_SHARE - zoom) / HALVES;
          return { x: (x + pushed) * width, y: (y + pushed) * height, zoom, minZoom, maxZoom };
        },
        tell: ({ x, y, zoom, settled }) => {
          const { width, height } = sizeOf(node);
          const pushed = (FULL_SHARE - zoom) / HALVES;
          if (!latest().disabled) {
            tell({ x: x / width - pushed, y: y / height - pushed, zoom, settled });
          }
        },
      });
    }),
);

/**
 * @hime5 dorvelin.image-cropper.pulled
 * @internal
 */
export const Pulled = Schema.Struct({
  edge: Schema.optional(Edge),
  phase: Phase,
  dx: Schema.Finite,
  dy: Schema.Finite,
});

/**
 * @internal
 */
export const TrackGrip = behavior<typeof Pulled.Type>()(
  "DorvelinTrackCropGrip",
  { edge: Schema.optional(Edge), disabled: Schema.Boolean },
  ({ node, signal, latest, tell }) =>
    Effect.gen(function* attach() {
      yield* ownGestures(node);
      yield* trackPull(node, {
        signal,
        accepts: ({ target }) => !latest().disabled && target === node,
        pulled: ({ phase, dx, dy }) => {
          const { width, height } = sizeOf(node.closest(VIEW) ?? node);
          tell({ edge: latest().edge, phase, dx: dx / width, dy: dy / height });
        },
      });
      yield* onArrows(
        node,
        { signal, step: () => FULL_SHARE / PERCENT_SCALE },
        ({ dx, dy }, event) => {
          if (latest().disabled || event.target !== node) {
            return false;
          }
          tell({ edge: latest().edge, phase: "end", dx, dy });
          return true;
        },
      );
    }),
);

/**
 * @internal
 */
export const MeasureImage = behavior<AnySize>()(
  "DorvelinMeasureImage",
  { source: Schema.String },
  ({ node, signal, tell }) =>
    Effect.sync(() => {
      const measure = (): void => {
        if (node instanceof HTMLImageElement && node.naturalWidth > ORIGIN) {
          tell({ width: node.naturalWidth, height: node.naturalHeight });
        }
      };
      node.addEventListener("load", measure, { signal });
      measure();
    }),
);

/** @internal */
export const alongEdge = (edge: typeof Edge.Type): string => pipe(edge, Str.replace("-", " "));
