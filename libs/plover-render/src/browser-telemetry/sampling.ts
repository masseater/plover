import { Option, String as Str, pipe } from "effect";

/** @hime5 plover.sampling.trace-digits */
const TRACE_DIGITS = 8;

/** @hime5 plover.sampling.start */
const START = 0;

/** @hime5 plover.sampling.hex-radix */
const HEX_RADIX = 16;

/** @hime5 plover.sampling.range */
const RANGE = 4_294_967_296;

/** @internal */
export const drawOf = (traceId: Option.Option<string>, page: number): number =>
  pipe(
    traceId,
    Option.map((id) => Number.parseInt(Str.slice(START, TRACE_DIGITS)(id), HEX_RADIX) / RANGE),
    Option.filter(Number.isFinite),
    Option.getOrElse(() => page),
  );
