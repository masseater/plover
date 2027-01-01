import { Effect, Exit, Layer, Scope } from "effect";
import { afterAll, beforeAll } from "vite-plus/test";

import { localRuntime } from "#/run-worker/index.ts";

/** @hime5 kelvorin.open-binding.timeout-millis */
const TIMEOUT_MILLIS = 60_000;

/** @hime5 kelvorin.open-binding.needs */
type Needs = Layer.Success<typeof localRuntime> | Scope.Scope;

/** @stability experimental */
export const openBinding = <Binding, Failure>(
  opening: Effect.Effect<Binding, Failure, Needs>,
): Effect.Effect<Binding> => {
  const scope = Scope.makeUnsafe();
  const opened = Layer.build(localRuntime).pipe(
    Effect.flatMap((services) => opening.pipe(Effect.provideContext(services))),
    Scope.provide(scope),
    Effect.orDie,
    Effect.cached,
    Effect.runSync,
  );

  beforeAll(() => Effect.runPromise(opened), TIMEOUT_MILLIS);

  afterAll(() => Effect.runPromise(Scope.close(scope, Exit.void)), TIMEOUT_MILLIS);

  return opened;
};
