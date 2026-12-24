import { Array as Arr, Effect, Option, Schema, pipe } from "effect";
import { Hex } from "effect/encoding";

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

/** @hime5 plover.upload.signature */
interface Signature {
  readonly offset: number;
  readonly hex: string;
}

/** @hime5 plover.upload.signatures */
const SIGNATURES: Readonly<Record<MediaType, readonly Signature[]>> = {
  "image/png": [{ offset: 0, hex: "89504e470d0a1a0a" }],
  "image/jpeg": [{ offset: 0, hex: "ffd8ff" }],
  "image/gif": [{ offset: 0, hex: "47494638" }],
  "image/webp": [
    { offset: 0, hex: "52494646" },
    { offset: 8, hex: "57454250" },
  ],
  "image/avif": [{ offset: 4, hex: "6674797061766966" }],
  "application/pdf": [{ offset: 0, hex: "255044462d" }],
  "application/zip": [{ offset: 0, hex: "504b0304" }],
  "audio/mpeg": [{ offset: 0, hex: "494433" }],
  "audio/wav": [
    { offset: 0, hex: "52494646" },
    { offset: 8, hex: "57415645" },
  ],
  "video/mp4": [{ offset: 4, hex: "66747970" }],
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

/** @hime5 plover.upload.hex-digits-per-byte */
const HEX_DIGITS_PER_BYTE = 2;

const matches =
  (bytes: Uint8Array) =>
  ({ offset, hex }: Signature): boolean =>
    Hex.encode(bytes.subarray(offset, offset + hex.length / HEX_DIGITS_PER_BYTE)) === hex;

const typeOf = (bytes: Uint8Array): Option.Option<MediaType> =>
  pipe(
    MEDIA_TYPES,
    Arr.findFirst((type) => pipe(SIGNATURES[type], Arr.every(matches(bytes)))),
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
