import { Effect, Option, Schema, pipe } from "effect";

import { drawCrop, outputSize } from "./geometry.ts";
import type { AnyCrop } from "./geometry.ts";

/** @hime5 dorvelin.image-cropper.tagged-error */
const taggedError = Schema.TaggedError;

/** @stability experimental */
export class UnreadableImage extends taggedError<
  UnreadableImage,
  { readonly brand: unique symbol }
>()("UnreadableImage", { reason: Schema.String }) {}

/** @hime5 dorvelin.image-cropper.most-pixels */
const MOST = 4096;

/**
 * @hime5 dorvelin.image-cropper.export-options
 * @stability experimental
 */
export interface CropOptions {
  readonly type?: string;
  readonly quality?: number;
  readonly maxSide?: number;
}

const attempt = <Value>(open: () => Promise<Value>): Effect.Effect<Value, UnreadableImage> =>
  Effect.tryPromise({
    try: open,
    catch: (cause) => UnreadableImage.make({ reason: String(cause) }),
  });

/** @stability experimental */
export const croppedImage = (
  source: ImageBitmapSource,
  crop: AnyCrop,
  { maxSide = MOST, ...encoding }: CropOptions = {},
): Effect.Effect<Blob, UnreadableImage> =>
  Effect.gen(function* cropping() {
    const image = yield* Effect.acquireRelease(
      attempt(() => createImageBitmap(source)),
      (opened) =>
        Effect.sync(() => {
          opened.close();
        }),
    );
    const { width, height, scale } = outputSize(crop, image, maxSide);
    const canvas = new OffscreenCanvas(width, height);
    const pen = yield* pipe(
      Option.fromNullOr(canvas.getContext("2d")),
      Effect.fromOption,
      Effect.mapError(() => UnreadableImage.make({ reason: "no canvas" })),
    );
    drawCrop(pen, image, { crop, scale });
    return yield* attempt(() => canvas.convertToBlob(encoding));
  }).pipe(Effect.scoped);
