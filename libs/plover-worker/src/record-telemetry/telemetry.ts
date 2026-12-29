import {
  logsPath,
  metricsPath,
  reportsPath,
  tracesPath,
} from "@r_masseater/plover-model/framework-paths";
import { layer as workersTracing } from "@r_masseater/workers-otel/workers-tracing/effect";
import { layer as telemetry } from "alchemy/Telemetry";
import { Array as Arr, Effect, Layer, Option, pipe } from "effect";
import type { Scope } from "effect";
import { FetchHttpClient, HttpMiddleware, HttpServerRequest } from "effect/http";
import { OtlpLogger, OtlpSerialization, OtlpTracer } from "effect/observability";

import { base, devTelemetry, service } from "#/remotes/index.ts";

import { metricsLayer } from "./worker-metrics.ts";

/** @hime5 plover.serve-worker.telemetry.trace-context */
const TRACE_CONTEXT = "traceparent";

/** @hime5 plover.serve-worker.telemetry.received */
const RECEIVED = [tracesPath(base), logsPath(base), metricsPath(base), reportsPath(base)];

const isReceived = (request: HttpServerRequest.HttpServerRequest): boolean =>
  pipe(
    HttpServerRequest.toURL(request),
    Option.exists(({ pathname }) => Arr.contains(RECEIVED, pathname)),
  );

const isTraceContext = (name: string, phase: "request" | "response"): boolean =>
  phase === "request" && name === TRACE_CONTEXT;

/** @hime5 plover.serve-worker.telemetry.resource */
const RESOURCE = { serviceName: service };

const localExport = (origin: string): Layer.Layer<never> => {
  const traces = new URL(tracesPath(base), origin).href;
  const logs = new URL(logsPath(base), origin).href;
  return Layer.mergeAll(
    OtlpTracer.layer({ url: traces, resource: RESOURCE }),
    OtlpLogger.layer({ url: logs, resource: RESOURCE, mergeWithExisting: true }),
  ).pipe(Layer.provide(OtlpSerialization.layerJson), Layer.provide(FetchHttpClient.layer));
};

/** @hime5 plover.serve-worker.telemetry.exporter */
const exporter: Layer.Layer<never> = pipe(
  Arr.head(devTelemetry),
  Option.match({ onNone: () => workersTracing, onSome: localExport }),
);

/** @hime5 plover.serve-worker.telemetry.tracing-layer */
const tracingLayer: Layer.Layer<never> = Layer.mergeAll(
  exporter,
  Layer.succeed(HttpMiddleware.TracerDisabledWhen)(isReceived),
  Layer.succeed(HttpMiddleware.TracerHeaderFilter)(isTraceContext),
);

/**
 * @hime5 plover.serve-worker.telemetry.tracing
 * @internal
 */
export const tracing: Effect.Effect<void, never, Scope.Scope> = Layer.mergeAll(
  tracingLayer,
  metricsLayer,
).pipe(telemetry, Layer.build, Effect.asVoid);
