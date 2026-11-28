import { browserLogs } from "@r_masseater/workers-tracing/browser-logs";
import { browserSpans } from "@r_masseater/workers-tracing/browser-spans";
import { layer as workersTracing } from "@r_masseater/workers-tracing/effect";
import { Array as Arr, Effect, Layer, Option, pipe } from "effect";
import { HttpMiddleware, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import { logsPath, tracesPath } from "#/shared/config/index.ts";
import { base, service } from "#/shared/remotes/index.ts";

type Receive = (request: Request) => Promise<Response>;

const TRACE_CONTEXT = "traceparent";

const BAD_REQUEST = 400;

const RECEIVED = [tracesPath(base), logsPath(base)];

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

const receivers = Layer.mergeAll(
  HttpRouter.add("POST", tracesPath(base), receiveSpans),
  HttpRouter.add("POST", logsPath(base), receiveLogs),
);

const tracing = Layer.mergeAll(
  workersTracing,
  Layer.succeed(HttpMiddleware.TracerDisabledWhen)(isReceived),
  Layer.succeed(HttpMiddleware.TracerHeaderFilter)(isTraceContext),
);

/** @internal */
export const telemetryLayer: Layer.Layer<never, never, HttpRouter.HttpRouter> = Layer.mergeAll(
  receivers,
  tracing,
);
