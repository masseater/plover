import { Worker } from "@alchemy.run/cloudflare/Workers/Worker";
import type { WorkerProps } from "@alchemy.run/cloudflare/Workers/Worker";
import { effect as providerLayer, tryFindProviderRegistrationByType } from "alchemy/Provider";
import type { ProviderService } from "alchemy/Provider";
import { noopSession } from "alchemy/Report";
import { Array as Arr, Effect, Layer, Option } from "effect";
import { expect, test } from "vite-plus/test";

import { withWorkersTracing } from "./worker-provider.ts";

/** @hime5 workers-otel.test.workers-tracing-provider.modes */
const MODES = 3;

/** @hime5 workers-otel.test.workers-tracing-provider.worker-service */
type WorkerService = ProviderService<Worker>;

/** @hime5 workers-otel.test.workers-tracing-provider.reconcile-input-type */
type ReconcileInput =
  Parameters<WorkerService["reconcile"]> extends readonly [infer Input] ? Input : never;

/** @hime5 workers-otel.test.workers-tracing-provider.reconcile-input */
const reconcileInput: ReconcileInput = {
  id: "app",
  fqn: "app",
  instanceId: "app",
  news: { main: "a.ts" },
  olds: Option.getOrUndefined(Option.none<WorkerProps>()),
  output: Option.getOrUndefined(Option.none()),
  session: noopSession,
  bindings: [],
};

/** @hime5 workers-otel.test.workers-tracing-provider.fake-variant */
const fakeVariant = {
  list: (): Effect.Effect<[]> => Effect.succeed([]),
  delete: (): Effect.Effect<void> => Effect.void,
  reconcile: ({ news }): Effect.Effect<never> => Effect.die(news),
} satisfies WorkerService;

/** @hime5 workers-otel.test.workers-tracing-provider.fake-provider */
const fakeProvider = {
  ...fakeVariant,
  modes: { live: Effect.succeed(fakeVariant), local: Effect.succeed(fakeVariant) },
} satisfies WorkerService;

/** @hime5 workers-otel.test.workers-tracing-provider.registration */
const registration = providerLayer(Worker, Effect.succeed(fakeProvider));

const tunedWith = (
  providers: Layer.Layer<never>,
): Effect.Effect<Pick<WorkerService, "modes" | "reconcile">> =>
  Layer.build(providers).pipe(
    Effect.flatMap((context) =>
      tryFindProviderRegistrationByType<Worker>(Worker.Type).pipe(Effect.provideContext(context)),
    ),
    Effect.flatMap(Effect.fromOption),
    Effect.orDie,
    Effect.scoped,
  );

const reconciledNews = (service: Pick<WorkerService, "reconcile">): Effect.Effect<unknown> =>
  service.reconcile(reconcileInput).pipe(
    Effect.orDie,
    Effect.catchDefect((news) => Effect.succeed(news)),
  );

test("every mode of the Worker provider reconciles traced props with invocationLogs disabled", () =>
  Effect.gen(function* everyMode() {
    const tuned = yield* tunedWith(registration.pipe(withWorkersTracing({ tracePersist: false })));
    const modes = yield* Effect.fromNullishOr(tuned.modes).pipe(
      Effect.flatMap(Effect.all),
      Effect.orDie,
    );
    const news = yield* Effect.all(
      [reconciledNews(tuned), reconciledNews(modes.live), reconciledNews(modes.local)],
      { concurrency: 1 },
    );

    expect(news).toMatchObject(
      Arr.replicate(
        {
          main: "a.ts",
          observability: {
            logs: { enabled: true, invocationLogs: false },
            traces: { enabled: true, persist: false },
            issues: { enabled: true },
          },
        },
        MODES,
      ),
    );
  }).pipe(Effect.runPromise));
