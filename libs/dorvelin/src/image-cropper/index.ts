import { Equal, Number as Num, Predicate, Result, Schema, Struct, pipe } from "effect";

import { inLimits } from "#/describe-choices/index.ts";
import { describePart, does, takes } from "#/describe-part/index.ts";

import { ImageCropperEvents, LEAST, MOST } from "./crop-view.ts";
import type { Props } from "./crop-view.ts";
import {
  Crop,
  UNCROPPED,
  hasShape,
  isCrop,
  isGrippable,
  isReached,
  panned,
  shapeOf,
  withRatio,
} from "./geometry.ts";
import type { AnyCrop } from "./geometry.ts";
import { HeadlessImageCropper } from "./headless.ts";

export { croppedImage } from "./export-crop.ts";
export { cropSchema, uncropped } from "./geometry.ts";
export { imageCropperEvents } from "./crop-view.ts";

/** @hime5 dorvelin.image-cropper.partial-crop */
const PartialCrop = Schema.Struct(Crop.fields).mapFields(Struct.map(Schema.optionalKey));

const changed = (value: AnyCrop, change: Partial<AnyCrop>): AnyCrop => {
  const merged = { ...value, ...change };
  return { ...panned(merged, merged), ...change };
};

const reachable = (
  { value, ratio, minZoom = LEAST, maxZoom = MOST }: Props,
  wanted: AnyCrop,
): Result.Result<AnyCrop, string> => {
  const shape = shapeOf(value.box);
  return pipe(
    Result.succeed(wanted),
    Result.filterOrFail(isCrop, () => "the box must lie inside the picture"),
    Result.filterOrFail(
      ({ box }) => Equal.equals(box, value.box) || isGrippable(box),
      () => "the box is too small",
    ),
    Result.filterOrFail(
      isReached,
      () => "x and y must lie within half the zoom, and the turn within half a turn",
    ),
    Result.filterOrFail(
      ({ box }) => Predicate.isUndefined(ratio) || hasShape(box, shape),
      () => `the box must stay ${shape} times as wide as it is high`,
    ),
    Result.flatMap((crop) =>
      pipe(
        inLimits(crop.zoom, { min: minZoom, max: maxZoom }),
        Result.mapBoth({ onFailure: (reason) => `zoom: ${reason}`, onSuccess: () => crop }),
      ),
    ),
  );
};

const whole = ({ value, ratio, minZoom = LEAST, maxZoom = MOST }: Props): AnyCrop => {
  const zoom = pipe(UNCROPPED.zoom, Num.clamp({ minimum: minZoom, maximum: maxZoom }));
  const crop = { ...UNCROPPED, zoom };
  if (Predicate.isUndefined(ratio)) {
    return crop;
  }
  return withRatio(crop, shapeOf(value.box));
};

/** @stability experimental */
export const ImageCropper = describePart(HeadlessImageCropper, {
  kind: "image-cropper",
  anchors: ["root", "view"],
  face: ({ value, disabled }) => ({ value, disabled }),
  actions: {
    set: takes(
      "Change the crop: a box in shares of the picture, its position, zoom, turn and flips. Fields left out stay as they are.",
      PartialCrop,
      (props: Props, change) =>
        pipe(
          reachable(props, changed(props.value, change)),
          Result.map((value) => ImageCropperEvents.Changed({ value, settled: true })),
        ),
    ),
    reset: does("Show the whole picture again.", (props: Props) =>
      ImageCropperEvents.Changed({ value: whole(props), settled: true }),
    ),
  },
});
