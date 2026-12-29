import type { Providers } from "@alchemy.run/cloudflare/Providers";
import { Worker } from "@alchemy.run/cloudflare/Workers/Worker";
import type { Worker as Declared } from "@alchemy.run/cloudflare/Workers/Worker";
import type { Named } from "alchemy/Named";
import type { PlatformIdentity } from "alchemy/Platform";
import type { Rpc } from "alchemy/Rpc";
import { Effect } from "effect";
import type { Layer } from "effect";
import { HttpRouter } from "effect/http";

import type { Fetch } from "#/identify-request/index.ts";
import { sampledFetch, tracing } from "#/record-telemetry/index.ts";
import { service } from "#/remotes/index.ts";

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
      const fetch = yield* app.pipe(HttpRouter.toHttpEffect);
      return { fetch: sampledFetch(guarded(fetch)) };
    }),
  );
