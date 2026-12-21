import { metricsPath } from "@r_masseater/plover-model/config/index.ts";
import { browserMetrics } from "@r_masseater/workers-otel/workers-tracing/browser-metrics";
import { Duration, Effect, Layer, Metric } from "effect";
import { FetchHttpClient, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import { OtlpMetrics, OtlpSerialization } from "effect/observability";
import type { OtlpExporter } from "effect/observability";

import { base, service } from "#/remotes/index.ts";

/** @hime5 plover.worker-metrics.bad-request */
const BAD_REQUEST = 400;

/** @hime5 plover.worker-metrics.in-process */
const IN_PROCESS = "http://localhost";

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

/**
 * @hime5 plover.worker-metrics.metrics-layer
 * @internal
 */
export const metricsLayer: Layer.Layer<OtlpExporter.Flusher> = OtlpMetrics.layer({
  url: new URL(metricsPath(base), IN_PROCESS).href,
  headers: { origin: IN_PROCESS },
  resource: { serviceName: service },
  temporality: "delta",
  exportInterval: Duration.infinity,
}).pipe(
  Layer.provide(OtlpSerialization.layerJson),
  Layer.provide(FetchHttpClient.layer),
  Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(receivedInProcess)),
  Layer.provideMerge(Layer.sync(Metric.MetricRegistry, () => new Map())),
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
