import { layerGlobal } from "@effect/opentelemetry/OtelTracer";
import type { OtelTracer } from "@effect/opentelemetry/OtelTracer";
import { startBrowserSdk } from "@opentelemetry/browser-sdk";
import type { WebSdk } from "@opentelemetry/browser-sdk";
import {
  createDocumentLogRecordProcessor,
  createDocumentSpanProcessor,
  createLocationDocumentProvider,
} from "@opentelemetry/browser-sdk/document";
import { Effect, Layer, String as Str } from "effect";
import { Atom } from "effect/reactivity";

import { instrumentations } from "#/features/hydrate-page/config/index.ts";
import { apiPath, logsPath, rpcPath, tracesPath } from "#/shared/config/index.ts";
import { base, service } from "#/shared/remotes/index.ts";

import { logProcessor, spanProcessor } from "./browser-export.ts";
import { diagnosticsLayer } from "./diagnostics.ts";

const SPECIAL = /[.*+?^${}()|[\]\\]/gu;

const prefixOf = (url: string): RegExp =>
  new RegExp(`^${Str.replaceAll(SPECIAL, String.raw`\$&`)(url)}`, "u");

const tracedByEffect = (page: string): readonly RegExp[] => [
  prefixOf(new URL(apiPath(base), page).href),
  prefixOf(new URL(rpcPath(base), page).href),
];

const started = (page: string): WebSdk => {
  const traces = new URL(tracesPath(base), page).href;
  const logs = new URL(logsPath(base), page).href;
  const document = createLocationDocumentProvider();
  return startBrowserSdk({
    serviceName: service,
    traces: { processors: [createDocumentSpanProcessor(document), spanProcessor(traces)] },
    logs: { processors: [createDocumentLogRecordProcessor(document), logProcessor(logs)] },
    instrumentations: instrumentations([traces, logs], tracedByEffect(page)),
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
  Layer.mergeAll(layerGlobal, atomTracing, diagnosticsLayer),
  sdkLayer,
);
