import { Array as Arr, Effect, Layer, Logger, pipe } from "effect";
import { FetchHttpClient } from "effect/http";
import { OtlpExporter, OtlpLogger, OtlpMetrics, OtlpSerialization } from "effect/observability";

import { service } from "#/remotes/index.ts";

import type { LogRecord } from "./log-record.ts";

/** @internal */
export const onHide = (flush: () => void): Effect.Effect<void> =>
  Effect.sync(() => {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        flush();
      }
    });
    globalThis.addEventListener("pagehide", flush);
  });

/** @internal */
export const effectLogs = (log: (record: LogRecord) => void, dev: boolean): Layer.Layer<never> => {
  const sent = Logger.map(OtlpLogger.format(), log);
  const consoles = pipe(
    [Logger.consolePretty()],
    Arr.filter(() => dev),
  );
  return Logger.layer([sent, Logger.tracerLogger, ...consoles], { mergeWithExisting: false });
};

/** @hime5 plover.effect-telemetry.flushed-on-hide */
const flushedOnHide = Layer.effectDiscard(
  Effect.gen(function* flushedMetrics() {
    const { flush } = yield* OtlpExporter.Flusher;
    const context = yield* Effect.context();
    yield* onHide(() => {
      Effect.runForkWith(context)(flush);
    });
  }),
);

/** @internal */
export const effectMetrics = (url: string): Layer.Layer<never> =>
  flushedOnHide.pipe(
    Layer.provide(
      OtlpMetrics.layer({ url, resource: { serviceName: service }, temporality: "delta" }),
    ),
    Layer.provide(OtlpSerialization.layerJson),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(Layer.succeed(FetchHttpClient.RequestInit)({ keepalive: true })),
  );
