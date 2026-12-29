import { Schema, String as Str, pipe } from "effect";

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
import { HUNDRED, ONE, TWO, ZERO } from "#/numbers.ts";
import { ownGestures } from "#/own-gestures.ts";

import type { AnySize } from "./geometry.ts";

/** @hime5 dorvelin.image-cropper.view */
const VIEW = "[data-crop-view]";

const sizeOf = (node: Element): AnySize => {
  const { width, height } = node.getBoundingClientRect();
  return { width: Math.max(width, ONE), height: Math.max(height, ONE) };
};

/**
 * @hime5 dorvelin.image-cropper.track-view
 * @internal
 */
export const TrackView = behavior<typeof Moved.Type>()(
  "DorvelinTrackCropView",
  { ...Camera.fields, minZoom: Schema.Finite, maxZoom: Schema.Finite, disabled: Schema.Boolean },
  (attached) => {
    const { node, latest, tell } = attached;
    attachViewport({
      ...attached,
      latest: () => {
        const { x, y, zoom, minZoom, maxZoom } = latest();
        const { width, height } = sizeOf(node);
        const pushed = (ONE - zoom) / TWO;
        return { x: (x + pushed) * width, y: (y + pushed) * height, zoom, minZoom, maxZoom };
      },
      tell: ({ x, y, zoom, settled }) => {
        const { width, height } = sizeOf(node);
        const pushed = (ONE - zoom) / TWO;
        if (!latest().disabled) {
          tell({ x: x / width - pushed, y: y / height - pushed, zoom, settled });
        }
      },
    });
  },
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
 * @hime5 dorvelin.image-cropper.track-grip
 * @internal
 */
export const TrackGrip = behavior<typeof Pulled.Type>()(
  "DorvelinTrackCropGrip",
  { edge: Schema.optional(Edge), disabled: Schema.Boolean },
  ({ node, signal, latest, tell }) => {
    ownGestures(node);
    trackPull(node, {
      signal,
      accepts: ({ target }) => !latest().disabled && target === node,
      pulled: ({ phase, dx, dy }) => {
        const { width, height } = sizeOf(node.closest(VIEW) ?? node);
        tell({ edge: latest().edge, phase, dx: dx / width, dy: dy / height });
      },
    });
    onArrows(node, { signal, step: () => ONE / HUNDRED }, ({ dx, dy }, event) => {
      if (latest().disabled || event.target !== node) {
        return false;
      }
      tell({ edge: latest().edge, phase: "end", dx, dy });
      return true;
    });
  },
);

/**
 * @hime5 dorvelin.image-cropper.measure-image
 * @internal
 */
export const MeasureImage = behavior<AnySize>()(
  "DorvelinMeasureImage",
  { source: Schema.String },
  ({ node, signal, tell }) => {
    const measure = (): void => {
      if (node instanceof HTMLImageElement && node.naturalWidth > ZERO) {
        tell({ width: node.naturalWidth, height: node.naturalHeight });
      }
    };
    node.addEventListener("load", measure, { signal });
    measure();
  },
);

/** @internal */
export const alongEdge = (edge: typeof Edge.Type): string => pipe(edge, Str.replace("-", " "));
