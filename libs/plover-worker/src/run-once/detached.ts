import { WorkerExecutionContext } from "@alchemy.run/cloudflare/Workers/WorkerRuntime";
import { RuntimeContext } from "alchemy/RuntimeContext";
import { Deferred, Effect, Option } from "effect";
import type { Exit } from "effect";

const outlived = <Needs>(
  run: Effect.Effect<unknown, never, Needs>,
): Effect.Effect<void, never, Needs> =>
  Effect.serviceOption(RuntimeContext).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.forkDetach(run).pipe(Effect.asVoid),
        onSome: (runtime) =>
          WorkerExecutionContext.pipe(
            Effect.flatMap((live) => live.waitUntil(run)),
            Effect.provideService(RuntimeContext, runtime),
          ),
      }),
    ),
  );

/** @internal */
export const detached = <Value, Failure, Needs>(
  run: Effect.Effect<Value, Failure, Needs>,
  after: (exit: Exit.Exit<Value, Failure>) => Effect.Effect<void>,
): Effect.Effect<Effect.Effect<Value, Failure>, never, Needs> =>
  Deferred.make<Value, Failure>().pipe(
    Effect.tap((answer) =>
      run.pipe(
        Effect.exit,
        Effect.tap((exit) => Deferred.done(answer, exit)),
        Effect.flatMap(after),
        outlived,
      ),
    ),
    Effect.map((answer) => Deferred.await(answer)),
  );
