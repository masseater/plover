import { Worker } from "@alchemy.run/cloudflare/Workers/Worker";
import type { WorkerProps } from "@alchemy.run/cloudflare/Workers/Worker";
import { isResolved } from "alchemy/Diff";
import type { Input as Unresolved } from "alchemy/Input";
import { effect as providerLayer, tryFindProviderRegistrationByType } from "alchemy/Provider";
import type { ProviderError, ProviderService } from "alchemy/Provider";
import { Effect, Layer, Option, Predicate, Record as Rec, pipe } from "effect";

import { demotedInput, demotionIn } from "./demoted-props.ts";
import type { Demotion, Reconcilable, Tunable } from "./demoted-props.ts";
import { traced } from "./traced-props.ts";
import type { TracingOptions } from "./traced-props.ts";

/** @hime5 workers-otel.workers-tracing-alchemy.worker-service */
type WorkerService = ProviderService<Worker>;

const tracedInput =
  <Requirements>(options: TracingOptions<Requirements>) =>
  <Input extends Tunable>(input: Input): Input => ({
    ...input,
    news: traced(options)(input.news),
    ...pipe(
      Option.fromUndefinedOr(input.olds),
      Option.match({ onNone: () => ({}), onSome: (olds) => ({ olds: traced(options)(olds) }) }),
    ),
  });

const tunedReconcile =
  <Requirements>(options: TracingOptions<Requirements>, demotion: Demotion) =>
  <Input extends Reconcilable, Output, Failure>(
    service: Readonly<{ reconcile: (input: Input) => Effect.Effect<Output, Failure> }>,
  ): Readonly<{ reconcile: (input: Input) => Effect.Effect<Output, Failure | ProviderError> }> => ({
    reconcile: (input) =>
      demotedInput(demotion)(tracedInput(options)(input)).pipe(Effect.flatMap(service.reconcile)),
  });

const tunedPrecreate =
  <Requirements>(options: TracingOptions<Requirements>) =>
  <Input extends Tunable, Output>(
    service: Readonly<{ precreate?: ((input: Input) => Output) | undefined }>,
  ): Readonly<{ precreate?: (input: Input) => Output }> =>
    pipe(
      Option.fromUndefinedOr(service.precreate),
      Option.match({
        onNone: () => ({}),
        onSome: (precreate) => ({
          precreate: (input: Input): Output => precreate(tracedInput(options)(input)),
        }),
      }),
    );

const isReadable = (news: Unresolved<WorkerProps>): news is WorkerProps =>
  Predicate.isObject(news) && isResolved([news.compatibility, news.observability, news.version]);

const tunedDiff =
  <Requirements>(options: TracingOptions<Requirements>, demotion: Demotion) =>
  (service: Pick<WorkerService, "diff">): Pick<WorkerService, "diff"> =>
    pipe(
      Option.fromUndefinedOr(service.diff),
      Option.match({
        onNone: () => ({}),
        onSome: (diff) => ({
          diff: (input) =>
            pipe(
              Option.liftPredicate(input.news, isReadable),
              Option.match({
                onNone: () => diff(input),
                onSome: (news) =>
                  demotedInput(demotion)(tracedInput(options)({ ...input, news })).pipe(
                    Effect.flatMap(diff),
                  ),
              }),
            ),
        }),
      }),
    );

const tuneWith =
  <Requirements>(options: TracingOptions<Requirements>, demotion: Demotion) =>
  <Service extends WorkerService>(service: Service): Service => ({
    ...service,
    ...tunedReconcile(options, demotion)(service),
    ...tunedPrecreate(options)(service),
    ...tunedDiff(options, demotion)(service),
    ...pipe(
      Option.fromUndefinedOr(service.modes),
      Option.match({
        onNone: () => ({}),
        onSome: (modes) => {
          const tune = tuneWith(options, demotion);
          return { modes: pipe(modes, Rec.map(Effect.map(tune))) };
        },
      }),
    ),
  });

const tracingProvider = <Requirements>(
  options: TracingOptions<Requirements>,
): Layer.Layer<never, never, Requirements> =>
  providerLayer(
    Worker,
    Effect.gen(function* tunedProvider() {
      const context = yield* Effect.context<Requirements>();
      const tune = tuneWith(options, demotionIn(options)(context));
      return yield* tryFindProviderRegistrationByType<Worker>(Worker.Type).pipe(
        Effect.flatMap(Effect.fromOption),
        Effect.map(tune),
        Effect.orDie,
      );
    }),
  );

export const withWorkersTracing =
  <Requirements = never>(options: TracingOptions<Requirements> = {}) =>
  <Out, Error, In>(
    providers: Layer.Layer<Out, Error, In>,
  ): Layer.Layer<Out, Error, In | Exclude<Requirements, Out>> =>
    Layer.provideMerge(tracingProvider(options), providers);
