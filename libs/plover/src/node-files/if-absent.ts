import { Effect } from "effect";
import type { PlatformError } from "effect";

/** @internal */
export const ifAbsent =
  <Instead>(instead: () => Instead) =>
  <Found, Services>(
    effect: Effect.Effect<Found, PlatformError.PlatformError, Services>,
  ): Effect.Effect<Found | Instead, never, Services> =>
    effect.pipe(
      Effect.catchReason("PlatformError", "NotFound", () => Effect.sync(instead)),
      Effect.orDie,
    );
