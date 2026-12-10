import { browserMetrics } from "@r_masseater/workers-otel/workers-tracing/browser-metrics";
import { Context, Effect, Layer } from "effect";
import type { Scope } from "effect";
import { FetchHttpClient, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import { OtlpExporter, OtlpMetrics, OtlpSerialization } from "effect/observability";

import { metricsPath } from "#/config/index.ts";
import { base, service } from "#/remotes/index.ts";

/** @hime5 plover.worker-metrics.bad-request */
const BAD_REQUEST = 400;

/** @hime5 plover.worker-metrics.in-process */
const IN_PROCESS = "http://localhost";

/** @hime5 plover.worker-metrics.between-requests */
const BETWEEN_REQUESTS = "1 hour";

const receiveMetrics = browserMetrics({ service });

const received = (
  request: HttpServerRequest.HttpServerRequest,
): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
  HttpServerRequest.toWeb(request).pipe(
    Effect.flatMap((web) => Effect.promise(() => receiveMetrics(web))),
    Effect.map(HttpServerResponse.fromWeb),
    Effect.orElseSucceed(() => HttpServerResponse.empty({ status: BAD_REQUEST })),
  );

const receivedInProcess = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
  receiveMetrics(new Request(input, init));

/** @hime5 plover.worker-metrics.metrics-layer */
const metricsLayer: Layer.Layer<OtlpExporter.Flusher> = OtlpMetrics.layer({
  url: new URL(metricsPath(base), IN_PROCESS).href,
  headers: { origin: IN_PROCESS },
  resource: { serviceName: service },
  temporality: "delta",
  exportInterval: BETWEEN_REQUESTS,
}).pipe(
  Layer.provide(OtlpSerialization.layerJson),
  Layer.provide(FetchHttpClient.layer),
  Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(receivedInProcess)),
);

/**
 * @hime5 plover.worker-metrics.metrics-receiver
 * @internal
 */
export const metricsReceiver: Layer.Layer<never, never, HttpRouter.HttpRouter> = HttpRouter.add(
  "POST",
  metricsPath(base),
  received,
);

/**
 * @hime5 plover.worker-metrics.metrics
 * @internal
 */
export const metrics: Effect.Effect<Effect.Effect<void>, never, Scope.Scope> = Layer.build(
  metricsLayer,
).pipe(Effect.map((built) => Context.get(built, OtlpExporter.Flusher).flush));
