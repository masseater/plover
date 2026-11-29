import type { Providers } from "@alchemy.run/cloudflare/Providers";
import { Worker } from "@alchemy.run/cloudflare/Workers/Worker";
import type { Worker as Declared } from "@alchemy.run/cloudflare/Workers/Worker";
import type { Named } from "alchemy/Named";
import type { PlatformIdentity } from "alchemy/Platform";
import type { Rpc } from "alchemy/Rpc";
import { Effect } from "effect";
import type { Layer, Scope } from "effect";
import { HttpRouter } from "effect/http";
import type { HttpServerError, HttpServerRequest, HttpServerResponse } from "effect/http";

import { service } from "#/shared/remotes/index.ts";

import { tracing } from "./telemetry.ts";

/** @internal */
export interface Fetch {
  readonly fetch: Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    HttpServerError.HttpServerError,
    Scope.Scope | HttpServerRequest.HttpServerRequest
  >;
}

/** @stability experimental */
export type PloverWorker = Effect.Effect<Declared & Rpc<Fetch>, never, Providers> &
  Named<string> &
  PlatformIdentity;

/** @internal */
export const workerOf = (app: Layer.Layer<never, never, HttpRouter.HttpRouter>): PloverWorker =>
  Worker(
    service,
    {},
    Effect.gen(function* construct() {
      yield* tracing;
      const fetch = yield* HttpRouter.toHttpEffect(app);
      return { fetch };
    }),
  );
