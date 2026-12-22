import { Duration, Effect, Layer, ManagedRuntime } from "effect";
import { FetchHttpClient } from "effect/http";
import { OtlpSerialization, OtlpTracer } from "effect/observability";

import { portfolio, tracesUrl } from "./portfolio.ts";

/** @hime5 cloudflare-site.browser-runtime.export-interval */
const EXPORT_INTERVAL = Duration.fromInputUnsafe("2 seconds");

/** @hime5 cloudflare-site.browser-runtime.max-batch */
const MAX_BATCH = 64;

/** @hime5 cloudflare-site.browser-runtime.keep-alive */
const KEEP_ALIVE = Layer.succeed(FetchHttpClient.RequestInit, { keepalive: true });

/** @hime5 cloudflare-site.browser-runtime.browser-telemetry */
const BROWSER_TELEMETRY = Layer.unwrap(
  Effect.sync(() =>
    OtlpTracer.layer({
      url: tracesUrl(globalThis.location.href),
      resource: { serviceName: portfolio().traces.service },
      exportInterval: EXPORT_INTERVAL,
      maxBatchSize: MAX_BATCH,
    }),
  ),
).pipe(
  Layer.provide(OtlpSerialization.layerJson),
  Layer.provide(FetchHttpClient.layer),
  Layer.provide(KEEP_ALIVE),
);

/** @hime5 cloudflare-site.browser-runtime.browser-runtime */
const BROWSER_RUNTIME = ManagedRuntime.make(BROWSER_TELEMETRY);

/** @stability experimental */
export const browserRuntime = (): typeof BROWSER_RUNTIME => BROWSER_RUNTIME;
