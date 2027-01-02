import { Runtime } from "@alchemy.run/cloudflare-runtime/core/Runtime";
import { tailRuntimeEnv, tailWorker } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { Effect, Option, Record as Rec, Schema, pipe } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";

import { Edge, ASKED_HEADER, edgeOf } from "./edge.ts";
import { migratedDatabase } from "./migrated-database.ts";
import { assetsOf } from "./served-assets.ts";
import { bindingsOf } from "./worker-under-test.ts";
import type { WorkerUnderTest } from "./worker-under-test.ts";

/**
 * @hime5 kelvorin.served-worker.served-worker
 * @stability experimental
 */
export type ServedWorker = Readonly<{ url: URL; client: HttpClient.HttpClient }>;

const startedTail = Effect.fn(function* startedTail(
  options: Readonly<{ name: string; serviceName: string }>,
) {
  const runtime = yield* Runtime;
  const tail = yield* tailWorker(options).pipe(Effect.orDie);
  yield* runtime.start(tail);
  return [tail.name];
});

const started = Effect.fn(function* started(worker: WorkerUnderTest) {
  const { name, modules, compatibility, tracedAs, logging = {} } = worker;
  const runtime = yield* Runtime;
  const assets = yield* Option.match(Option.fromUndefinedOr(worker.assets), {
    onNone: () => Effect.succeed({ bindings: [], settings: {} }),
    onSome: assetsOf,
  });
  const streamingTails = yield* Option.match(Option.fromUndefinedOr(tracedAs), {
    onNone: () => Effect.succeed([]),
    onSome: (serviceName) => startedTail({ name: `${name}-tail`, serviceName }),
  });
  return yield* runtime.start({
    name,
    modules,
    compatibilityDate: compatibility.date,
    compatibilityFlags: [...compatibility.flags],
    bindings: [...bindingsOf(worker), ...assets.bindings],
    streamingTails,
    logging,
    workerd: { env: tailRuntimeEnv() },
    ...assets.settings,
  });
});

/** @hime5 kelvorin.served-worker.asked */
const Asked = Schema.fromJsonString(
  Schema.Struct({ url: Schema.String, headers: Schema.Record(Schema.String, Schema.String) }),
);

const encodeAsked = Schema.encodeEffect(Asked);

const sentTo =
  (origin: string) =>
  (
    request: HttpClientRequest.HttpClientRequest,
  ): Effect.Effect<HttpClientRequest.HttpClientRequest> =>
    pipe(
      HttpClientRequest.toUrl(request),
      Option.orElse(() =>
        pipe(request, HttpClientRequest.prependUrl(origin), HttpClientRequest.toUrl),
      ),
      Effect.fromOption,
      Effect.flatMap(({ href }) => encodeAsked({ url: href, headers: { ...request.headers } })),
      Effect.map((asked) =>
        pipe(
          request,
          HttpClientRequest.setUrl(origin),
          HttpClientRequest.setHeader(ASKED_HEADER, encodeURIComponent(asked)),
        ),
      ),
      Effect.orDie,
    );

/** @hime5 kelvorin.served-worker.redirects-kept */
const REDIRECTS_KEPT = { redirect: "manual" } as const;

/** @stability experimental */
export const servedWorker = Effect.fn(function* servedWorker(worker: WorkerUnderTest) {
  yield* Effect.forEach(
    Rec.toEntries(worker.databases ?? {}),
    ([binding, folder]) => Effect.scoped(migratedDatabase(binding, folder)),
    { concurrency: 1, discard: true },
  );
  const url = yield* started(worker).pipe(Effect.provideService(Edge, edgeOf(worker)));
  const client = yield* HttpClient.HttpClient;
  return {
    url,
    client: client.pipe(
      HttpClient.mapRequestEffect(sentTo(url.origin)),
      HttpClient.transformResponse(
        Effect.provideService(FetchHttpClient.RequestInit, REDIRECTS_KEPT),
      ),
    ),
  } satisfies ServedWorker;
});
