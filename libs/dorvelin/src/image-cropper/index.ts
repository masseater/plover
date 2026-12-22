import { Result, Schema, Struct } from "effect";

import { describePart, does, takes } from "#/describe-part/index.ts";

import { ImageCropperEvents } from "./crop-view.ts";
import type { Props } from "./crop-view.ts";
import { Crop, UNCROPPED, isCrop } from "./geometry.ts";
import { HeadlessImageCropper } from "./headless.ts";

export { UnreadableImage, croppedImage } from "./export-crop.ts";
export type { CropOptions } from "./export-crop.ts";
export { Crop, UNCROPPED } from "./geometry.ts";
export { ImageCropperEvents, ImageCropperLabels, ImageCropperProps } from "./crop-view.ts";

/** @hime5 dorvelin.image-cropper.partial-crop */
const PartialCrop = Schema.Struct(Crop.fields).mapFields(Struct.map(Schema.optionalKey));

/** @stability experimental */
export const ImageCropper = describePart(HeadlessImageCropper, {
  kind: "image-cropper",
  anchors: ["root", "view"],
  face: ({ value, disabled }) => ({ value, disabled }),
  actions: {
    set: takes(
      "Change the crop: a box in shares of the picture, its position, zoom, turn and flips. Fields left out stay as they are.",
      PartialCrop,
      (props: Props, change) => {
        const value = { ...props.value, ...change };
        if (!isCrop(value)) {
          return Result.fail("the box must lie inside the picture");
        }
        return Result.succeed(ImageCropperEvents.Changed({ value, settled: true }));
      },
    ),
    reset: does("Show the whole picture again.", () =>
      ImageCropperEvents.Changed({ value: UNCROPPED, settled: true }),
    ),
  },
});
