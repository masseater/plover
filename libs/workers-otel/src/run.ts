import { Effect, Layer, ManagedRuntime, Option, pipe } from "effect";
import type { Context } from "effect";

import { failures } from "./failure.ts";

export type Run<Services> = <Success, Failure>(
  effect: Effect.Effect<Success, Failure, Services>,
) => Promise<Success>;

/** @hime5 workers-otel.run.runner */
export type Runner = <Services, LayerError>(
  services: Layer.Layer<Services, LayerError>,
) => Run<Services>;

const failureLogged = <Success, Failure, Services>(
  effect: Effect.Effect<Success, Failure, Services>,
): Effect.Effect<Success, Failure, Services> =>
  effect.pipe(
    Effect.tapCause((cause) =>
      pipe(
        failures(cause),
        Option.match({
          onNone: () => Effect.void,
          onSome: (failed) => Effect.logError("request failed", failed),
        }),
      ),
    ),
  );

class Runs<Services, LayerError> {
  readonly #perEvent: Layer.Layer<never>;
  readonly #runtime: ManagedRuntime.ManagedRuntime<Services, LayerError>;

  public constructor(perEvent: Layer.Layer<never>, services: Layer.Layer<Services, LayerError>) {
    this.#perEvent = perEvent;
    this.#runtime = ManagedRuntime.make(services);
  }

  public run<Success, Failure>(
    effect: Effect.Effect<Success, Failure, Services>,
  ): Promise<Success> {
    return this.#runtime.runPromise(
      Layer.build(this.#perEvent).pipe(
        Effect.flatMap((context: Context.Context<never>) =>
          failureLogged(effect).pipe(Effect.provideContext(context)),
        ),
        Effect.scoped,
      ),
    );
  }
}

export const runnerWith =
  (perEvent: Layer.Layer<never>): Runner =>
  (services) => {
    const runs = new Runs(perEvent, services);
    return (effect) => runs.run(effect);
  };
