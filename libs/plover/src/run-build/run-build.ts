import { Effect, Layer } from "effect";
import type { FileSystem, Path } from "effect";
import { FetchHttpClient } from "effect/http";
import type { HttpClient } from "effect/http";
import { Otlp, OtlpSerialization } from "effect/observability";
import type { OtlpExporter } from "effect/observability";

import { nodeServices } from "#/node-services.ts";

/** @hime5 plover.run-build.service */
const SERVICE = "plover-build";

/** @hime5 plover.run-build.build-telemetry */
const buildTelemetry: Layer.Layer<OtlpExporter.Flusher> = Otlp.layerFromConfig({
  resource: { serviceName: SERVICE },
}).pipe(Layer.provide(OtlpSerialization.layerJson), Layer.provide(FetchHttpClient.layer));

/** @hime5 plover.run-build.build-services */
const buildServices = Layer.mergeAll(nodeServices, FetchHttpClient.layer);

/** @internal */
export const run = <Success, Failure>(
  effect: Effect.Effect<
    Success,
    Failure,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
  >,
): Promise<Success> => Effect.runPromise(effect.pipe(Effect.provide(buildServices)));

/** @internal */
export const runForked = <Success, Failure>(
  effect: Effect.Effect<
    Success,
    Failure,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
  >,
): void => {
  Effect.runFork(effect.pipe(Effect.provide(buildServices)));
};

/** @internal */
export const runTraced = <Success, Failure>(
  name: string,
  effect: Effect.Effect<
    Success,
    Failure,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
  >,
): Promise<Success> =>
  Effect.runPromise(
    effect.pipe(Effect.withSpan(name), Effect.provide([buildServices, buildTelemetry])),
  );
