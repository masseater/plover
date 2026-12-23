import { Schema, String as Str, pipe } from "effect";

import { Phase, attachViewport, behavior, onArrows, trackPull } from "#/behaviors/index.ts";
import { HUNDRED, ONE, TWO, ZERO } from "#/numbers.ts";

import { Grip } from "./geometry.ts";
import type { AnySize } from "./geometry.ts";

/** @hime5 dorvelin.image-cropper.view */
const VIEW = "[data-crop-view]";

const sizeOf = (node: Element): AnySize => {
  const { width, height } = node.getBoundingClientRect();
  return { width: Math.max(width, ONE), height: Math.max(height, ONE) };
};

/**
 * @hime5 dorvelin.image-cropper.panned
 * @internal
 */
export const Camera = Schema.Struct({ x: Schema.Finite, y: Schema.Finite, zoom: Schema.Finite });

/**
 * @hime5 dorvelin.image-cropper.track-view
 * @internal
 */
export const TrackView = behavior<typeof Camera.Type>()(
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
      tell: ({ x, y, zoom }) => {
        const { width, height } = sizeOf(node);
        const pushed = (ONE - zoom) / TWO;
        if (!latest().disabled) {
          tell({ x: x / width - pushed, y: y / height - pushed, zoom });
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
  grip: Grip,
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
  { grip: Grip, disabled: Schema.Boolean },
  ({ node, signal, latest, tell }) => {
    node.style.touchAction = "none";
    trackPull(node, {
      signal,
      accepts: ({ target }) => !latest().disabled && target === node,
      pulled: ({ phase, dx, dy }) => {
        const { width, height } = sizeOf(node.closest(VIEW) ?? node);
        tell({ grip: latest().grip, phase, dx: dx / width, dy: dy / height });
      },
    });
    onArrows(node, { signal, step: () => ONE / HUNDRED }, ({ dx, dy }, event) => {
      if (latest().disabled || event.target !== node) {
        return false;
      }
      tell({ grip: latest().grip, phase: "end", dx, dy });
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
export const alongEdge = (grip: typeof Grip.Type): string => pipe(grip, Str.replace("-", " "));
