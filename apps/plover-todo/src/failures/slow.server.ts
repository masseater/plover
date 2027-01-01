import { Effect, Ref } from "effect";

import { Slow } from "./slow.ts";

/** @hime5 plover-todo.slow.server.no-runs */
const NO_RUNS = 0;

/** @hime5 plover-todo.slow.server.one-run */
const ONE_RUN = 1;

/** @hime5 plover-todo.slow.server.slowness */
const SLOWNESS = "1 second";

/**
 * @hime5 plover-todo.slow.server.slow-live
 * @stability experimental
 */
export const SlowLive = Slow.toLayer(
  Ref.make(NO_RUNS).pipe(
    Effect.map(
      (runs) => (): Effect.Effect<number> =>
        Ref.updateAndGet(runs, (count) => count + ONE_RUN).pipe(Effect.delay(SLOWNESS)),
    ),
  ),
);
