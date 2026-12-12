import type { Providers } from "@alchemy.run/cloudflare/Providers";
import { Worker } from "@alchemy.run/cloudflare/Workers/Worker";
import type { Worker as Declared } from "@alchemy.run/cloudflare/Workers/Worker";
import type { Named } from "alchemy/Named";
import type { PlatformIdentity } from "alchemy/Platform";
import type { Rpc } from "alchemy/Rpc";
import { Effect, Layer } from "effect";
import type { Scope } from "effect";
import { HttpRouter } from "effect/http";
import type { HttpServerError, HttpServerRequest, HttpServerResponse } from "effect/http";

import { service } from "#/remotes/index.ts";

import { sampledFetch, tracing } from "./telemetry.ts";
import { metrics, metricsReceiver } from "./worker-metrics.ts";

/**
 * @hime5 plover.declaration.fetch
 * @internal
 */
export interface Fetch {
  readonly fetch: Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    HttpServerError.HttpServerError,
    Scope.Scope | HttpServerRequest.HttpServerRequest
  >;
}

/**
 * @hime5 plover.declaration.plover-worker
 * @stability experimental
 */
export type PloverWorker = Effect.Effect<Declared & Rpc<Fetch>, never, Providers> &
  Named<string> &
  PlatformIdentity;

/** @internal */
export const workerOf = (
  app: Layer.Layer<never, never, HttpRouter.HttpRouter>,
  guarded: (fetch: Fetch["fetch"]) => Fetch["fetch"],
): PloverWorker =>
  Worker(
    service,
    {},
    Effect.gen(function* construct() {
      yield* tracing;
      const flush = yield* metrics;
      const fetch = yield* app.pipe(Layer.merge(metricsReceiver), HttpRouter.toHttpEffect);
      return { fetch: sampledFetch(guarded(Effect.ensuring(fetch, flush))) };
    }),
  );
