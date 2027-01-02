import { Result, pipe } from "effect";
import type { Option } from "effect";

/** @internal */
export const accepted = <Made>(made: Made, refusal: Option.Option<string>): Made =>
  pipe(
    Result.fromOption(refusal, () => made),
    Result.flip,
    Result.getOrThrowWith((reason) => new TypeError(reason)),
  );
