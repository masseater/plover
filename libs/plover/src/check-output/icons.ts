import { Resvg } from "@resvg/resvg-js";
import { Array as Arr, Effect, FileSystem, Path } from "effect";
import type { PlatformError } from "effect";

import { BuildError } from "#/build-error/index.ts";

/**
 * @hime5 plover.icons.icon
 * @internal
 */
export const ICON = "src/icon.svg";

/** @hime5 plover.icons.favicon */
const FAVICON = { file: "favicon.ico", size: 32 };

/** @hime5 plover.icons.png-icons */
const PNG_ICONS = [
  { file: "apple-touch-icon.png", size: 180 },
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
];

/** @hime5 plover.icons.ico-directory-bytes */
const ICO_DIRECTORY_BYTES = 22;

/** @hime5 plover.icons.byte-values */
const BYTE_VALUES = 256;

/** @hime5 plover.icons.u8 */
const U8 = 1;

/** @hime5 plover.icons.u16 */
const U16 = 2;

/** @hime5 plover.icons.u32 */
const U32 = 4;

/** @hime5 plover.icons.no-amount */
const NO_AMOUNT = 0;

/** @hime5 plover.icons.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 plover.icons.bits-per-pixel */
const BITS_PER_PIXEL = 32;

/** @hime5 plover.icons.field */
interface Field {
  readonly bytes: number;
  readonly value: number;
}

const littleEndian = ({ bytes, value }: Field): readonly number[] =>
  Arr.makeBy(bytes, (index) => Math.trunc(value / BYTE_VALUES ** index) % BYTE_VALUES);

const directoryOf = (png: Uint8Array, size: number): readonly Field[] => [
  { bytes: U16, value: NO_AMOUNT },
  { bytes: U16, value: SINGLE_UNIT },
  { bytes: U16, value: SINGLE_UNIT },
  { bytes: U8, value: size },
  { bytes: U8, value: size },
  { bytes: U8, value: NO_AMOUNT },
  { bytes: U8, value: NO_AMOUNT },
  { bytes: U16, value: SINGLE_UNIT },
  { bytes: U16, value: BITS_PER_PIXEL },
  { bytes: U32, value: png.length },
  { bytes: U32, value: ICO_DIRECTORY_BYTES },
];

/** @internal */
export const icoOf = (png: Uint8Array, size: number): Uint8Array =>
  Uint8Array.from([...Arr.flatMap(directoryOf(png, size), littleEndian), ...png]);

const pngOf = (svg: string, size: number): Uint8Array =>
  new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();

const sourceOf = Effect.fnUntraced(function* sourceOf(
  root: string,
): Effect.fn.Return<
  string,
  BuildError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(root, ICON);
  if (yield* fs.exists(file)) {
    return yield* fs.readFileString(file);
  }
  return yield* BuildError.make({
    message: `plover makes the favicon, the touch icon and the manifest icons from ${ICON}. Add that file.`,
  });
});

/** @internal */
export const iconsWritten = Effect.fnUntraced(function* iconsWritten(
  root: string,
  client: string,
): Effect.fn.Return<
  void,
  BuildError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const svg = yield* sourceOf(root);
  yield* fs.writeFileString(path.join(client, "icon.svg"), svg);
  yield* fs.writeFile(
    path.join(client, FAVICON.file),
    icoOf(pngOf(svg, FAVICON.size), FAVICON.size),
  );
  yield* Effect.forEach(
    PNG_ICONS,
    ({ file, size }) => fs.writeFile(path.join(client, file), pngOf(svg, size)),
    { concurrency: 1, discard: true },
  );
});
