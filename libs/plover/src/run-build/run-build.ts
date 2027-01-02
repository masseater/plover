import { Layer, ManagedRuntime } from "effect";
import { FetchHttpClient } from "effect/http";
import { Otlp, OtlpSerialization } from "effect/observability";

import { nodeServices } from "#/node-files/index.ts";

/** @hime5 plover.run-build.service */
const SERVICE = "plover-build";

/**
 * @hime5 plover.run-build.build-telemetry
 * @internal
 */
export const buildTelemetry: Layer.Layer<never> = Otlp.layerFromConfig({
  resource: { serviceName: SERVICE },
}).pipe(Layer.provide(OtlpSerialization.layerJson), Layer.provide(FetchHttpClient.layer));

/** @hime5 plover.run-build.build-services */
const buildServices = Layer.mergeAll(nodeServices, FetchHttpClient.layer);

/** @hime5 plover.run-build.builds */
const builds = ManagedRuntime.make(buildServices);

/** @internal */
export const run: (typeof builds)["runPromise"] = (effect, options) =>
  builds.runPromise(effect, options);

/** @internal */
export const runForked: (typeof builds)["runFork"] = (effect, options) =>
  builds.runFork(effect, options);
