import { metricsPath } from "@r_masseater/plover-model/framework-paths";
import { browserMetrics } from "@r_masseater/workers-otel/workers-tracing/browser-metrics";
import { Duration, Layer, Metric } from "effect";
import { FetchHttpClient, HttpRouter } from "effect/http";
import { OtlpMetrics, OtlpSerialization } from "effect/observability";
import type { OtlpExporter } from "effect/observability";

import { base, service } from "#/remotes/index.ts";

import { forward } from "./forward.ts";

/** @hime5 plover.worker-metrics.in-process */
const IN_PROCESS = "http://localhost";

const receiveMetrics = browserMetrics({ service });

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
  forward(receiveMetrics),
);
