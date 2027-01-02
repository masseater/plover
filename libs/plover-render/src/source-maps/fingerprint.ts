import { Array as Arr, Hash, Option, String as Str, pipe } from "effect";

import { framesOf } from "./frames.ts";
import type { Frame } from "./frames.ts";

/**
 * @hime5 plover.source-maps.no-type
 * @internal
 */
export const NO_TYPE = "(no type)";

export const noType = (): typeof NO_TYPE => NO_TYPE;

/** @hime5 plover.source-maps.hex-radix */
const HEX_RADIX = 16;

/** @hime5 plover.source-maps.hash-range */
const HASH_RANGE = 4_294_967_296;

/** @internal */
export const firstLine = (message: string): string =>
  pipe(
    Str.split("\n")(message),
    Arr.head,
    Option.getOrElse(() => ""),
  );

/** @internal */
export const fingerprintOf = (exception: {
  readonly type: string | undefined;
  readonly message: string;
  readonly stacktrace: string | undefined;
}): string => {
  const type = exception.type ?? NO_TYPE;
  const frames = framesOf({
    type,
    message: exception.message,
    stacktrace: exception.stacktrace ?? "",
  });
  const places = Arr.map(({ file, line, column }: Frame) => `${file}:${line}:${column}`)(frames);
  const text = Arr.join([type, firstLine(exception.message), ...places], "\n");
  return ((Hash.string(text) + HASH_RANGE) % HASH_RANGE).toString(HEX_RADIX);
};
