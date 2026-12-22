import { Effect, Schema } from "effect";

const taggedError = Schema.TaggedError;

/**
 * @stability experimental
 */
export class VersionConflict extends taggedError<
  VersionConflict,
  { readonly brand: unique symbol }
>()(
  "VersionConflict",
  { expected: Schema.Finite, current: Schema.Finite },
  { identifier: "VersionConflict" },
) {}

/** @stability experimental */
export const versionConflictSchema = (): typeof VersionConflict => VersionConflict;

/** @stability experimental */
export const expectVersion = (
  expected: number,
  current: number,
): Effect.Effect<void, VersionConflict> => {
  if (expected === current) {
    return Effect.void;
  }
  return Effect.fail(VersionConflict.make({ expected, current }));
};
