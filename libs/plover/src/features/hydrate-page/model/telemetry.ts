import { layerGlobal } from "@effect/opentelemetry/OtelTracer";
import type { OtelTracer } from "@effect/opentelemetry/OtelTracer";
import { startBrowserSdk } from "@opentelemetry/browser-sdk";
import type { WebSdk } from "@opentelemetry/browser-sdk";
import {
  createDocumentLogRecordProcessor,
  createDocumentSpanProcessor,
  createLocationDocumentProvider,
} from "@opentelemetry/browser-sdk/document";
import { Effect, Layer } from "effect";
import { Atom } from "effect/reactivity";

import { instrumentations } from "#/features/hydrate-page/config/index.ts";
import { logsPath, tracesPath } from "#/shared/config/index.ts";
import { base, service } from "#/shared/remotes/index.ts";

const started = (page: string): WebSdk => {
  const traces = new URL(tracesPath(base), page).href;
  const logs = new URL(logsPath(base), page).href;
  const document = createLocationDocumentProvider();
  return startBrowserSdk({
    serviceName: service,
    traces: { exportConfig: { url: traces }, processors: [createDocumentSpanProcessor(document)] },
    logs: { exportConfig: { url: logs }, processors: [createDocumentLogRecordProcessor(document)] },
    instrumentations: instrumentations([traces, logs]),
  });
};

const sdkLayer = Layer.effectDiscard(
  Effect.acquireRelease(
    Effect.sync(() => started(globalThis.location.href)),
    (sdk) => Effect.promise(() => sdk.shutdown()),
  ),
);

const atomTracing = Layer.effectDiscard(
  Effect.sync(() => {
    Atom.runtime.addGlobalLayer(layerGlobal);
  }),
);

/** @internal */
export const telemetryLayer: Layer.Layer<OtelTracer> = Layer.provide(
  Layer.mergeAll(layerGlobal, atomTracing),
  sdkLayer,
);
