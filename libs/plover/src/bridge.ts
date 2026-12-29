import { Effect } from "effect";

/** @internal */
export { installWorkerEnv } from "@r_masseater/plover-worker/worker-env.ts";

/** @internal */
export const loadedOnFirstRequest = <Entry, Failure, Needs>(
  load: () => Promise<Effect.Effect<Entry, Failure, Needs>>,
): Effect.Effect<Entry, Failure, Needs> => Effect.flatten(Effect.promise(load));
