import { UnsampledLoggers } from "@r_masseater/plover-model/unsampled";
import { writeRequestMetric } from "@r_masseater/workers-otel/analytics-engine";
import { verifyMarkerIn, withTailSampling } from "@r_masseater/workers-otel/workers-tracing/effect";
import type { formatWideEvent } from "@r_masseater/workers-otel/workers-tracing/effect";
import { Clock, Effect, Exit, Option, Predicate, References, Schema } from "effect";
import type { Scope } from "effect";
import { HttpServerRequest } from "effect/http";
import type { HttpServerError, HttpServerResponse } from "effect/http";

import { service } from "#/remotes/index.ts";
import { workerEnv } from "#/worker-env/index.ts";

type AnalyticsEngineDatasetLike = Parameters<typeof writeRequestMetric>[0];
type WideEvent = ReturnType<typeof formatWideEvent>;

/** @hime5 plover.request-metrics.http-internal-error */
const HTTP_INTERNAL_ERROR = 500;

/** @hime5 plover.request-metrics.lowest-allowed */
const LOWEST_ALLOWED = 0;

/** @hime5 plover.request-metrics.analytics-dataset */
const AnalyticsDataset = Schema.declare(
  (input: unknown): input is AnalyticsEngineDatasetLike =>
    Predicate.isObject(input) &&
    Predicate.hasProperty(input, "writeDataPoint") &&
    Predicate.isFunction(input.writeDataPoint),
);

/** @hime5 plover.request-metrics.metrics-env */
const MetricsEnv = Schema.Struct({ REQUEST_METRICS: AnalyticsDataset });

const decodeMetricsEnv = Schema.decodeUnknownOption(MetricsEnv);

/** @hime5 plover.request-metrics.dataset */
const requestMetricsDataset: Effect.Effect<Option.Option<AnalyticsEngineDatasetLike>> = Effect.sync(
  () => decodeMetricsEnv(workerEnv()).pipe(Option.map(({ REQUEST_METRICS }) => REQUEST_METRICS)),
);

const routeOf = (request: HttpServerRequest.HttpServerRequest): string =>
  Option.match(HttpServerRequest.toURL(request), {
    onNone: () => request.url,
    onSome: ({ pathname }) => pathname,
  });

const statusOf = (exit: Exit.Exit<HttpServerResponse.HttpServerResponse, unknown>): number =>
  Exit.match(exit, { onFailure: () => HTTP_INTERNAL_ERROR, onSuccess: ({ status }) => status });

/** @hime5 plover.request-metrics.no-cache-status */
const NO_CACHE_STATUS = "none";

/** @hime5 plover.request-metrics.known-bot */
const KnownBot = Schema.Struct({
  cf: Schema.Struct({ verifiedBotCategory: Schema.NonEmptyString }),
});

const decodeKnownBot = Schema.decodeUnknownOption(KnownBot);

const botCategoryOf = ({ source }: HttpServerRequest.HttpServerRequest): string =>
  decodeKnownBot(source).pipe(
    Option.map(({ cf }) => cf.verifiedBotCategory),
    Option.getOrElse(() => NO_CACHE_STATUS),
  );

/**
 * @hime5 plover.request-metrics.sampled-fetch-options
 * @internal
 */
export interface SampledFetchOptions {
  readonly sampleRoll?: () => number;
  readonly onFlush?: (event: WideEvent) => void;
}

/** @hime5 plover.request-metrics.received */
interface Received {
  readonly route: string;
  readonly botCategory: string;
  readonly startedAt: number;
}

const recordRequestMetric = (
  { route, botCategory, startedAt }: Received,
  status: number,
): Effect.Effect<void> =>
  Effect.all([Clock.currentTimeMillis, requestMetricsDataset], { concurrency: 1 }).pipe(
    Effect.flatMap(([finishedAt, dataset]) => {
      const durationMs = Math.max(LOWEST_ALLOWED, finishedAt - startedAt);
      const plan = {
        service,
        route,
        status,
        durationMs,
        cacheStatus: NO_CACHE_STATUS,
        botCategory,
      };
      return Option.match(dataset, {
        onNone: () => Effect.void,
        onSome: (written) => Effect.sync(() => writeRequestMetric(written, plan)),
      });
    }),
  );

/** @internal */
export const sampledFetch = Effect.fnUntraced(function* sampledFetch(
  inner: Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    HttpServerError.HttpServerError,
    Scope.Scope | HttpServerRequest.HttpServerRequest
  >,
  options: SampledFetchOptions = {},
): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  HttpServerError.HttpServerError,
  Scope.Scope | HttpServerRequest.HttpServerRequest
> {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const route = routeOf(request);
  const botCategory = botCategoryOf(request);
  const startedAt = yield* Clock.currentTimeMillis;
  const loggers = yield* References.CurrentLoggers;
  return yield* inner.pipe(
    Effect.onExit((exit) => recordRequestMetric({ route, botCategory, startedAt }, statusOf(exit))),
    Effect.provideService(UnsampledLoggers, Option.some(loggers)),
    withTailSampling({
      service,
      route,
      method: request.method,
      verifyMarker: verifyMarkerIn((name) => request.headers[name]),
      ...options,
    }),
  );
});
