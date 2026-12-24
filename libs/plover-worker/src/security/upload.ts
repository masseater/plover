import { Array as Arr, Effect, Option, Schema, pipe } from "effect";

import { hasBrand, isMedia, isMp3Frame, riff, startsWith } from "./file-start.ts";

/** @hime5 plover.upload.media-types */
const MEDIA_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "application/pdf",
  "application/zip",
  "audio/mpeg",
  "audio/wav",
  "video/mp4",
] as const;

/**
 * @stability experimental
 */
export type MediaType = (typeof MEDIA_TYPES)[number];

const isAvif = hasBrand(["avif", "avis"]);

const isStill = hasBrand(["avif", "avis", "mif1", "msf1", "heic", "heix", "hevc", "hevx"]);

const isId3 = startsWith("494433");

/** @hime5 plover.upload.begins */
const BEGINS: Readonly<Record<MediaType, (bytes: Uint8Array) => boolean>> = {
  "image/png": startsWith("89504e470d0a1a0a"),
  "image/jpeg": startsWith("ffd8ff"),
  "image/gif": startsWith("47494638"),
  "image/webp": riff("WEBP"),
  "image/avif": isAvif,
  "application/pdf": startsWith("255044462d"),
  "application/zip": startsWith("504b0304"),
  "audio/mpeg": (bytes) => isId3(bytes) || isMp3Frame(bytes),
  "audio/wav": riff("WAVE"),
  "video/mp4": (bytes) => isMedia(bytes) && !isStill(bytes),
};

/**
 * @hime5 plover.upload.upload-rules
 * @stability experimental
 */
export interface UploadRules {
  readonly accept: readonly [MediaType, ...MediaType[]];
  readonly maxBytes: number;
}

/**
 * @hime5 plover.upload.verified-upload-schema
 * @stability experimental
 */
export const VerifiedUploadSchema = Schema.Struct({
  type: Schema.Literals(MEDIA_TYPES),
  bytes: Schema.Uint8Array,
}).pipe(Schema.brand("plover/VerifiedUpload"));

/** @stability experimental */
export const verifiedUploadSchema = (): typeof VerifiedUploadSchema => VerifiedUploadSchema;

/** @stability experimental */
export type VerifiedUpload = typeof VerifiedUploadSchema.Type;

const taggedError = Schema.TaggedError;

/**
 * @stability experimental
 */
export class UploadRefused extends taggedError<UploadRefused, { readonly brand: unique symbol }>()(
  "UploadRefused",
  { reason: Schema.Literals(["size", "type"]), size: Schema.Finite },
  { identifier: "UploadRefused" },
) {}

const typeOf = (bytes: Uint8Array): Option.Option<MediaType> =>
  pipe(
    MEDIA_TYPES,
    Arr.findFirst((type) => BEGINS[type](bytes)),
  );

const verified = (type: MediaType, bytes: Uint8Array): VerifiedUpload =>
  VerifiedUploadSchema.make({ type, bytes });

/**
 * @stability experimental
 */
export const verifyUpload =
  ({ accept, maxBytes }: UploadRules) =>
  (bytes: Uint8Array): Effect.Effect<VerifiedUpload, UploadRefused> => {
    const size = bytes.byteLength;
    if (size > maxBytes) {
      return Effect.fail(UploadRefused.make({ reason: "size", size }));
    }
    return typeOf(bytes).pipe(
      Option.filter((type) => Arr.contains(accept, type)),
      Option.match({
        onNone: () => Effect.fail(UploadRefused.make({ reason: "type", size })),
        onSome: (type) => Effect.succeed(verified(type, bytes)),
      }),
    );
  };
