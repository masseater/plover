import { Array as Arr, Equal, Number as Num, Predicate, Schema, pipe } from "effect";

import { Box, Camera, movedBox, resizedBox } from "#/behaviors/index.ts";
import type { Edge, Way } from "#/behaviors/index.ts";
import {
  BOTH_SIDES,
  FULL_SHARE,
  HALVES,
  ORIGIN,
  PERCENT_SCALE,
  PLACE_STEP,
  SINGLE_UNIT,
} from "#/numbers.ts";

/**
 * @hime5 dorvelin.image-cropper.crop
 * @stability experimental
 */
export const Crop = Schema.Struct({
  box: Box,
  ...Camera.fields,
  turn: Schema.Finite,
  flipX: Schema.Boolean,
  flipY: Schema.Boolean,
});

/** @stability experimental */
export const cropSchema = (): typeof Crop => Crop;

/** @internal */
export type AnyCrop = typeof Crop.Type;

/**
 * @hime5 dorvelin.image-cropper.size
 * @internal
 */
export const Size = Schema.Struct({ width: Schema.Finite, height: Schema.Finite });

/** @internal */
export type AnySize = typeof Size.Type;

/** @hime5 dorvelin.image-cropper.whole */
const WHOLE = { x: 0, y: 0, width: 1, height: 1 } as const;

/**
 * @hime5 dorvelin.image-cropper.uncropped
 * @stability experimental
 */
export const UNCROPPED: AnyCrop = {
  box: WHOLE,
  x: 0,
  y: 0,
  zoom: 1,
  turn: 0,
  flipX: false,
  flipY: false,
};

/** @stability experimental */
export const uncropped = (): typeof UNCROPPED => UNCROPPED;

/** @hime5 dorvelin.image-cropper.least-side */
const LEAST = 0.05;

/** @internal */
export const ratioInView = (ratio: number, { width, height }: AnySize): number =>
  (ratio * height) / width;

/** @internal */
export const gripped = (
  crop: AnyCrop,
  { edge, dx, dy }: Way & { readonly edge?: typeof Edge.Type | undefined },
  ratio?: number,
): AnyCrop => {
  if (Predicate.isUndefined(edge)) {
    return { ...crop, box: movedBox(crop.box, { dx, dy }, { within: WHOLE }) };
  }
  const limits = { within: WHOLE, minWidth: LEAST, minHeight: LEAST, ratio };
  return { ...crop, box: resizedBox(crop.box, { edge, dx, dy }, limits) };
};

/** @internal */
export const withRatio = (crop: AnyCrop, ratio: number): AnyCrop => {
  const { x, y, width: wide, height: high } = crop.box;
  const width = Math.min(wide, high * ratio, FULL_SHARE);
  const height = width / ratio;
  return {
    ...crop,
    box: { x: x + (wide - width) / HALVES, y: y + (high - height) / HALVES, width, height },
  };
};

/** @internal */
export const shapeOf = ({ width, height }: AnySize): number => width / height;

/** @hime5 dorvelin.image-cropper.shape-slack */
const SHAPE_SLACK = 0.01;

/** @internal */
export const hasShape = (box: AnySize, shape: number): boolean =>
  Math.abs(shapeOf(box) / shape - PLACE_STEP) <= SHAPE_SLACK;

/** @internal */
export const panned = (
  crop: AnyCrop,
  { x, y, zoom }: Readonly<{ x: number; y: number; zoom: number }>,
): AnyCrop => {
  const within = Num.clamp({ minimum: -zoom / HALVES, maximum: zoom / HALVES });
  return { ...crop, x: within(x), y: within(y), zoom };
};

/** @hime5 dorvelin.image-cropper.full-turn */
const FULL_TURN = 360;

/** @hime5 dorvelin.image-cropper.half-turn */
const HALF_TURN = 180;

/** @internal */
export const turnedTo = (degrees: number): number =>
  ((((degrees + HALF_TURN) % FULL_TURN) + FULL_TURN) % FULL_TURN) - HALF_TURN;

const side = (flips: boolean): number => FULL_SHARE - BOTH_SIDES * Number(flips);

/** @internal */
export const imageTransform = ({ x, y, zoom, turn, flipX, flipY }: AnyCrop): string =>
  pipe(
    [
      `translate(${x * PERCENT_SCALE}%, ${y * PERCENT_SCALE}%)`,
      `rotate(${turn}deg)`,
      `scale(${zoom * side(flipX)}, ${zoom * side(flipY)})`,
    ],
    Arr.join(" "),
  );

/** @internal */
export const outputSize = (
  { box, zoom }: AnyCrop,
  { width, height }: AnySize,
  most: number,
): AnySize & { readonly scale: number } => {
  const natural = { width: (box.width * width) / zoom, height: (box.height * height) / zoom };
  const shrink = Math.min(FULL_SHARE, most / Math.max(natural.width, natural.height));
  return {
    width: Math.max(SINGLE_UNIT, Math.round(natural.width * shrink)),
    height: Math.max(SINGLE_UNIT, Math.round(natural.height * shrink)),
    scale: shrink / zoom,
  };
};

/** @internal */
export const drawCrop = (
  pen: OffscreenCanvasRenderingContext2D,
  image: ImageBitmap,
  { crop, scale }: Readonly<{ crop: AnyCrop; scale: number }>,
): void => {
  const { width, height } = image;
  const { box, x, y, zoom, turn, flipX, flipY } = crop;
  pen.scale(scale, scale);
  pen.translate(-box.x * width, -box.y * height);
  pen.translate(width / HALVES + x * width, height / HALVES + y * height);
  pen.rotate((turn * Math.PI) / HALF_TURN);
  pen.scale(zoom * side(flipX), zoom * side(flipY));
  pen.drawImage(image, -width / HALVES, -height / HALVES);
};

/** @hime5 dorvelin.image-cropper.side-slack */
const SIDE_SLACK = 1e-9;

/** @internal */
export const isGrippable = ({ width, height }: AnySize): boolean =>
  Math.min(width, height) >= LEAST - SIDE_SLACK;

/** @internal */
export const isReached = (crop: AnyCrop): boolean =>
  Equal.equals(panned(crop, crop), crop) && Math.abs(crop.turn) <= HALF_TURN;

/** @internal */
export const isCrop = ({ box, zoom }: AnyCrop): boolean =>
  box.x >= ORIGIN &&
  box.y >= ORIGIN &&
  box.width > ORIGIN &&
  box.height > ORIGIN &&
  box.x + box.width <= FULL_SHARE &&
  box.y + box.height <= FULL_SHARE &&
  zoom > ORIGIN;
