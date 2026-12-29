import { layerLoggerProvider, make as otelLogger } from "@effect/opentelemetry/OtelLogger";
import type { OtelLoggerProvider } from "@effect/opentelemetry/OtelLogger";
import { layer as resourceLayer } from "@effect/opentelemetry/Resource";
import { Array as Arr, Effect, Layer, Logger } from "effect";
import { FetchHttpClient } from "effect/http";
import { OtlpExporter, OtlpMetrics, OtlpSerialization } from "effect/observability";

import { service } from "#/remotes/index.ts";

import type { Processors } from "./processors.ts";

/** @hime5 plover.effect-telemetry.resource */
const RESOURCE = { serviceName: service };

/** @internal */
export const onHide = (flush: () => void): void => {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flush();
    }
  });
  globalThis.addEventListener("pagehide", flush);
};

const loggersOf = (dev: boolean): Layer.Layer<never, never, OtelLoggerProvider> => {
  if (dev) {
    return Logger.layer([otelLogger, Logger.tracerLogger, Logger.consolePretty()], {
      mergeWithExisting: false,
    });
  }
  return Logger.layer([otelLogger, Logger.tracerLogger], { mergeWithExisting: false });
};

/** @internal */
export const effectLogs = ({ logs }: Processors, dev: boolean): Layer.Layer<never> =>
  Arr.match(logs, {
    onEmpty: () => Layer.empty,
    onNonEmpty: (processors) =>
      loggersOf(dev).pipe(
        Layer.provide(layerLoggerProvider(processors)),
        Layer.provide(resourceLayer(RESOURCE)),
      ),
  });

/** @hime5 plover.effect-telemetry.flushed-on-hide */
const flushedOnHide = Layer.effectDiscard(
  Effect.gen(function* flushedMetrics() {
    const { flush } = yield* OtlpExporter.Flusher;
    const context = yield* Effect.context();
    onHide(() => {
      Effect.runForkWith(context)(flush);
    });
  }),
);

/** @internal */
export const effectMetrics = (url: string): Layer.Layer<never> =>
  flushedOnHide.pipe(
    Layer.provide(OtlpMetrics.layer({ url, resource: RESOURCE, temporality: "delta" })),
    Layer.provide(OtlpSerialization.layerJson),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(Layer.succeed(FetchHttpClient.RequestInit)({ keepalive: true })),
  );
