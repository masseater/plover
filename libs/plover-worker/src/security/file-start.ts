import { Array as Arr, pipe } from "effect";
import { Hex } from "effect/encoding";

/** @hime5 plover.file-start.beginning */
const BEGINNING = 0;

/** @hime5 plover.file-start.hex-digits-per-byte */
const HEX_DIGITS_PER_BYTE = 2;

/** @internal */
export const startsWith =
  (hex: string) =>
  (bytes: Uint8Array): boolean =>
    Hex.encode(bytes.subarray(BEGINNING, hex.length / HEX_DIGITS_PER_BYTE)) === hex;

/** @hime5 plover.file-start.tag-bytes */
const TAG_BYTES = 4;

/** @hime5 plover.file-start.riff-kind */
const RIFF_KIND = 8;

const textOf = (bytes: Uint8Array, start: number, end: number): string =>
  new TextDecoder("latin1").decode(bytes.subarray(start, end));

/** @internal */
export const riff =
  (kind: string) =>
  (bytes: Uint8Array): boolean =>
    textOf(bytes, BEGINNING, TAG_BYTES) === "RIFF" &&
    textOf(bytes, RIFF_KIND, RIFF_KIND + TAG_BYTES) === kind;

/** @internal */
export const isMedia = (bytes: Uint8Array): boolean =>
  textOf(bytes, TAG_BYTES, TAG_BYTES + TAG_BYTES) === "ftyp";

const fileTypeBox = (bytes: Uint8Array): string => {
  const length = new DataView(bytes.buffer, bytes.byteOffset, TAG_BYTES).getUint32(BEGINNING);
  return textOf(bytes, BEGINNING, length);
};

/** @internal */
export const hasBrand =
  (brands: readonly string[]) =>
  (bytes: Uint8Array): boolean =>
    isMedia(bytes) &&
    pipe(
      Arr.fromIterable(fileTypeBox(bytes)),
      Arr.chunksOf(TAG_BYTES),
      Arr.map(Arr.join("")),
      Arr.some((brand) => Arr.contains(brands, brand)),
    );

/** @hime5 plover.file-start.layer-three-header */
const LAYER_THREE_HEADER = /^ff(?:f[23ab]|e[23])[1-9a-e][\dab]/u;

/** @internal */
export const isMp3Frame = (bytes: Uint8Array): boolean =>
  LAYER_THREE_HEADER.test(Hex.encode(bytes.subarray(BEGINNING, TAG_BYTES)));
