import { Array as Arr, Effect } from "effect";

import type { ActFailure } from "#/open-browser/index.ts";
import type { Problem } from "#/take/index.ts";

import { faithfulProblems } from "./faithful.ts";
import { flashProblems } from "./flashes.ts";
import { legibleProblems } from "./legible.ts";
import type { Staging } from "./stand.ts";

/** @internal */
export const problemsIn = (
  staging: Staging,
  known: readonly Problem[],
): Effect.Effect<readonly Problem[], ActFailure> => {
  if (Arr.isReadonlyArrayNonEmpty(known)) {
    return Effect.succeed(known);
  }
  return Effect.all([legibleProblems(staging), flashProblems(staging), faithfulProblems(staging)], {
    concurrency: "unbounded",
  }).pipe(Effect.map(Arr.flatten));
};
