import { Array as Arr, Number as Num, Option, Schema, pipe } from "effect";

import { behavior } from "#/behavior.ts";
import type { Attached } from "#/behavior.ts";
import { held } from "#/motion/index.ts";
import { ONE, TWO } from "#/numbers.ts";
import { ownGestures } from "#/own-gestures.ts";

import { placeAt } from "./area.ts";
import type { AnyPoint } from "./area.ts";
import { onArrows } from "./drag.ts";

/**
 * @hime5 dorvelin.behaviors.camera
 * @stability experimental
 */
export const Camera = Schema.Struct({ x: Schema.Finite, y: Schema.Finite, zoom: Schema.Finite });

/** @stability experimental */
export const cameraSchema = (): typeof Camera => Camera;

/** @stability experimental */
export type AnyCamera = typeof Camera.Type;

/** @hime5 dorvelin.behaviors.viewport-args */
const ViewportArgs = {
  ...Camera.fields,
  minZoom: Schema.optional(Schema.Finite),
  maxZoom: Schema.optional(Schema.Finite),
};

/** @hime5 dorvelin.behaviors.least-zoom */
const LEAST = 0.1;

/** @hime5 dorvelin.behaviors.most-zoom */
const MOST = 8;

/** @hime5 dorvelin.behaviors.wheel-rate */
const WHEEL_RATE = 0.002;

/** @hime5 dorvelin.behaviors.key-zoom */
const KEY_ZOOM = 1.25;

/** @hime5 dorvelin.behaviors.key-zoom-out */
const KEY_ZOOM_OUT = 0.8;

/** @hime5 dorvelin.behaviors.key-pan */
const KEY_PAN = 40;

/** @hime5 dorvelin.behaviors.viewport-item */
const ITEM = "[data-viewport-item]";

/** @stability experimental */
export const zoomedAt = (camera: AnyCamera, point: AnyPoint, zoom: number): AnyCamera => {
  const rate = zoom / camera.zoom;
  return {
    x: point.x - (point.x - camera.x) * rate,
    y: point.y - (point.y - camera.y) * rate,
    zoom,
  };
};

/** @stability experimental */
export const inViewport = (camera: AnyCamera, point: AnyPoint): AnyPoint => ({
  x: (point.x - camera.x) / camera.zoom,
  y: (point.y - camera.y) / camera.zoom,
});

/**
 * @hime5 dorvelin.behaviors.attached-viewport
 * @internal
 */
export type AttachedViewport = Attached<
  AnyCamera & { readonly minZoom?: number | undefined; readonly maxZoom?: number | undefined },
  AnyCamera
>;

const zooming =
  ({ latest, tell }: Pick<AttachedViewport, "latest" | "tell">) =>
  (rate: number, point: AnyPoint): void => {
    const { minZoom = LEAST, maxZoom = MOST, ...camera } = latest();
    tell(zoomedAt(camera, point, held(camera.zoom * rate, minZoom, maxZoom)));
  };

const middle = (points: readonly AnyPoint[]): AnyPoint => {
  const count = Math.max(ONE, Arr.length(points));
  const across = pipe(
    points,
    Arr.map(({ x }) => x),
    Num.sumAll,
  );
  const along = pipe(
    points,
    Arr.map(({ y }) => y),
    Num.sumAll,
  );
  return { x: across / count, y: along / count };
};

const spread = (points: readonly AnyPoint[]): number =>
  pipe(
    Option.all([Arr.head(points), Arr.get(points, ONE)]),
    Option.match({
      onNone: () => ONE,
      onSome: ([first, second]) => Math.hypot(first.x - second.x, first.y - second.y),
    }),
  );

const pinched = (
  { minZoom = LEAST, maxZoom = MOST, ...camera }: ReturnType<AttachedViewport["latest"]>,
  before: readonly AnyPoint[],
  now: readonly AnyPoint[],
): AnyCamera => {
  const from = middle(before);
  const to = middle(now);
  const panned = { ...camera, x: camera.x + to.x - from.x, y: camera.y + to.y - from.y };
  const zoom = held((camera.zoom * spread(now)) / spread(before), minZoom, maxZoom);
  return zoomedAt(panned, to, zoom);
};

const trackFingers = ({ node, signal, latest, tell }: AttachedViewport): void => {
  const fingers = new Map<number, AnyPoint>();
  const lift = (event: PointerEvent): void => {
    fingers.delete(event.pointerId);
  };
  node.addEventListener(
    "pointerdown",
    (event) => {
      const { target } = event;
      if (target instanceof Element && Option.isNone(Option.fromNullOr(target.closest(ITEM)))) {
        fingers.set(event.pointerId, placeAt(node, { x: event.clientX, y: event.clientY }));
        node.setPointerCapture(event.pointerId);
      }
    },
    { signal },
  );
  node.addEventListener(
    "pointermove",
    (event) => {
      if (!fingers.has(event.pointerId)) {
        return;
      }
      const before = Arr.fromIterable(fingers.values());
      fingers.set(event.pointerId, placeAt(node, { x: event.clientX, y: event.clientY }));
      const now = Arr.fromIterable(fingers.values());
      tell(pinched(latest(), before, now));
    },
    { signal },
  );
  node.addEventListener("pointerup", lift, { signal });
  node.addEventListener("pointercancel", lift, { signal });
};

/** @hime5 dorvelin.behaviors.zoom-keys */
const ZOOM_KEYS: Readonly<Record<string, number>> = {
  "+": KEY_ZOOM,
  "=": KEY_ZOOM,
  "-": KEY_ZOOM_OUT,
};

const trackKeys = (attached: AttachedViewport): void => {
  const { node, signal, latest, tell } = attached;
  const zoom = zooming(attached);
  const middleOf = (): AnyPoint => ({ x: node.clientWidth / TWO, y: node.clientHeight / TWO });
  onArrows(node, { signal, step: () => KEY_PAN }, ({ dx, dy }, event) => {
    if (event.target !== node) {
      return false;
    }
    const { x, y, zoom: kept } = latest();
    tell({ x: x - dx, y: y - dy, zoom: kept });
    return true;
  });
  node.addEventListener(
    "keydown",
    (event) => {
      if (event.target !== node || event.ctrlKey || event.metaKey) {
        return;
      }
      if (event.key === "0") {
        tell(zoomedAt(latest(), middleOf(), ONE));
      }
      pipe(
        Option.fromUndefinedOr(ZOOM_KEYS[event.key]),
        Option.map((rate) => {
          zoom(rate, middleOf());
          return rate;
        }),
      );
    },
    { signal },
  );
};

/** @internal */
export const attachViewport = (attached: AttachedViewport): void => {
  const { node, signal, latest, tell } = attached;
  const zoom = zooming(attached);
  ownGestures(node);
  trackFingers(attached);
  trackKeys(attached);
  node.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const point = placeAt(node, { x: event.clientX, y: event.clientY });
        zoom(Math.exp(-event.deltaY * WHEEL_RATE), point);
        return;
      }
      const { x, y, zoom: kept } = latest();
      tell({ x: x - event.deltaX, y: y - event.deltaY, zoom: kept });
    },
    { signal, passive: false },
  );
};

/** @stability experimental */
export const TrackViewport = behavior<AnyCamera>()(
  "DorvelinTrackViewport",
  ViewportArgs,
  attachViewport,
);
