import {
  logsPath,
  metricsPath,
  reportsPath,
  tracesPath,
} from "@r_masseater/plover-model/config/index.ts";
import { browserLogs } from "@r_masseater/workers-otel/workers-tracing/browser-logs";
import { browserSpans } from "@r_masseater/workers-otel/workers-tracing/browser-spans";
import { layer as workersTracing } from "@r_masseater/workers-otel/workers-tracing/effect";
import { layer as telemetry } from "alchemy/Telemetry";
import { Array as Arr, Effect, Layer, Option, pipe } from "effect";
import type { Scope } from "effect";
import {
  FetchHttpClient,
  HttpMiddleware,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";
import { OtlpLogger, OtlpSerialization, OtlpTracer } from "effect/observability";
import type { OtlpExporter } from "effect/observability";

import { base, devTelemetry, service } from "#/remotes/index.ts";

import { browserReports } from "./browser-reports.ts";

/** @hime5 plover.telemetry.receive */
type Receive = (request: Request) => Promise<Response>;

/** @hime5 plover.serve-worker.telemetry.trace-context */
const TRACE_CONTEXT = "traceparent";

/** @hime5 plover.serve-worker.telemetry.bad-request */
const BAD_REQUEST = 400;

/** @hime5 plover.serve-worker.telemetry.received */
const RECEIVED = [tracesPath(base), logsPath(base), metricsPath(base), reportsPath(base)];

const forward =
  (receive: Receive) =>
  (
    request: HttpServerRequest.HttpServerRequest,
  ): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
    HttpServerRequest.toWeb(request).pipe(
      Effect.flatMap((web) => Effect.promise(() => receive(web))),
      Effect.map(HttpServerResponse.fromWeb),
      Effect.orElseSucceed(() => HttpServerResponse.empty({ status: BAD_REQUEST })),
    );

const isReceived = (request: HttpServerRequest.HttpServerRequest): boolean =>
  pipe(
    HttpServerRequest.toURL(request),
    Option.exists(({ pathname }) => Arr.contains(RECEIVED, pathname)),
  );

const isTraceContext = (name: string, phase: "request" | "response"): boolean =>
  phase === "request" && name === TRACE_CONTEXT;

const receiveSpans = forward(browserSpans({ service }));

const receiveLogs = forward(browserLogs({ service }));

/** @hime5 plover.serve-worker.telemetry.receivers */
const receivers = Layer.mergeAll(
  HttpRouter.add("POST", tracesPath(base), receiveSpans),
  HttpRouter.add("POST", logsPath(base), receiveLogs),
  browserReports(reportsPath(base)),
);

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
 * @hime5 plover.serve-worker.telemetry.telemetry-layer
 * @internal
 */
export const telemetryLayer: Layer.Layer<never, never, HttpRouter.HttpRouter> = receivers;

/** @internal */
export const tracing = (
  metrics: Layer.Layer<OtlpExporter.Flusher>,
): Effect.Effect<void, never, Scope.Scope> =>
  Layer.mergeAll(tracingLayer, metrics).pipe(telemetry, Layer.build, Effect.asVoid);

export { sampledFetch } from "./request-metrics.ts";
