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

/** @hime5 plover.request-metrics.zero */
const ZERO = 0;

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

const requestMetricsDataset = (): Option.Option<AnalyticsEngineDatasetLike> =>
  decodeMetricsEnv(workerEnv()).pipe(Option.map(({ REQUEST_METRICS }) => REQUEST_METRICS));

const routeOf = (request: HttpServerRequest.HttpServerRequest): string =>
  Option.match(HttpServerRequest.toURL(request), {
    onNone: () => request.url,
    onSome: ({ pathname }) => pathname,
  });

const outcomeOf = (
  exit: Exit.Exit<HttpServerResponse.HttpServerResponse, HttpServerError.HttpServerError>,
): Readonly<{ status: number; cacheStatus: string }> =>
  Exit.match(exit, {
    onFailure: () => ({ status: HTTP_INTERNAL_ERROR, cacheStatus: "error" }),
    onSuccess: (response) => ({
      status: response.status,
      cacheStatus: Option.fromUndefinedOr(response.headers["x-cache-status"]).pipe(
        Option.getOrElse(() => "none"),
      ),
    }),
  });

/**
 * @hime5 plover.request-metrics.sampled-fetch-options
 * @internal
 */
export interface SampledFetchOptions {
  readonly dataset?: Option.Option<AnalyticsEngineDatasetLike>;
  readonly sampleRoll?: () => number;
  readonly onFlush?: (event: WideEvent) => void;
}

const optionalTailOptions = (
  options: SampledFetchOptions | undefined,
): Readonly<{
  sampleRoll?: () => number;
  onFlush?: (event: WideEvent) => void;
}> => {
  if (Predicate.isUndefined(options)) {
    return {};
  }
  return {
    ...Option.match(Option.fromUndefinedOr(options.sampleRoll), {
      onNone: () => ({}),
      onSome: (sampleRoll) => ({ sampleRoll }),
    }),
    ...Option.match(Option.fromUndefinedOr(options.onFlush), {
      onNone: () => ({}),
      onSome: (onFlush) => ({ onFlush }),
    }),
  };
};

const recordRequestMetric = (
  context: Readonly<{
    route: string;
    botCategory: string;
    startedAt: number;
    dataset: Option.Option<AnalyticsEngineDatasetLike>;
  }>,
  exit: Exit.Exit<HttpServerResponse.HttpServerResponse, HttpServerError.HttpServerError>,
): Effect.Effect<void> =>
  Effect.gen(function* recordMetric() {
    if (Option.isNone(context.dataset)) {
      return;
    }
    const finishedAt = yield* Clock.currentTimeMillis;
    const { status, cacheStatus } = outcomeOf(exit);
    writeRequestMetric(context.dataset.value, {
      service,
      route: context.route,
      status,
      durationMs: Math.max(ZERO, finishedAt - context.startedAt),
      cacheStatus,
      botCategory: context.botCategory,
    });
  });

const resolveDataset = (
  options: SampledFetchOptions | undefined,
): Option.Option<AnalyticsEngineDatasetLike> => {
  if (Predicate.isNotUndefined(options) && Predicate.isNotUndefined(options.dataset)) {
    return options.dataset;
  }
  return requestMetricsDataset();
};

/** @internal */
export const sampledFetch = (
  inner: Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    HttpServerError.HttpServerError,
    Scope.Scope | HttpServerRequest.HttpServerRequest
  >,
  options?: SampledFetchOptions,
): Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  HttpServerError.HttpServerError,
  Scope.Scope | HttpServerRequest.HttpServerRequest
> =>
  Effect.gen(function* handleFetch() {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const route = routeOf(request);
    const botCategory = Option.fromUndefinedOr(request.headers["cf-bot-category"]).pipe(
      Option.getOrElse(() => "none"),
    );
    const dataset = resolveDataset(options);
    const startedAt = yield* Clock.currentTimeMillis;
    const loggers = yield* References.CurrentLoggers;
    return yield* inner.pipe(
      Effect.onExit((exit) =>
        recordRequestMetric({ route, botCategory, startedAt, dataset }, exit),
      ),
      Effect.provideService(UnsampledLoggers, Option.some(loggers)),
      withTailSampling({
        service,
        route,
        method: request.method,
        verifyMarker: verifyMarkerIn((name) => request.headers[name]),
        ...optionalTailOptions(options),
      }),
    );
  });
