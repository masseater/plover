import { layerGlobal } from "@effect/opentelemetry/OtelTracer";
import type { OtelTracer } from "@effect/opentelemetry/OtelTracer";
import { startBrowserSdk } from "@opentelemetry/browser-sdk";
import type { WebSdk } from "@opentelemetry/browser-sdk";
import { Effect, Layer, String as Str } from "effect";
import { Atom } from "effect/reactivity";

import { instrumentations } from "#/features/hydrate-page/config/index.ts";
import { apiPath, logsPath, rpcPath, tracesPath } from "#/shared/config/index.ts";
import { base, service } from "#/shared/remotes/index.ts";

import { diagnosticsLayer } from "./diagnostics.ts";
import { processorsOf } from "./processors.ts";

const SPECIAL = /[.*+?^${}()|[\]\\]/gu;

const prefixOf = (url: string): RegExp =>
  new RegExp(`^${Str.replaceAll(SPECIAL, String.raw`\$&`)(url)}`, "u");

const tracedByEffect = (page: string): readonly RegExp[] => [
  prefixOf(new URL(apiPath(base), page).href),
  prefixOf(new URL(rpcPath(base), page).href),
];

type Flushed = Readonly<{
  spans: readonly Readonly<{ forceFlush: () => Promise<void> }>[];
  logs: readonly Readonly<{ forceFlush: () => Promise<void> }>[];
}>;

const flushedOnHide = ({ spans, logs }: Flushed): void => {
  globalThis.addEventListener("pagehide", () => {
    for (const processor of [...spans, ...logs]) {
      Effect.runFork(Effect.promise(() => processor.forceFlush()));
    }
  });
};

const started = (page: string): WebSdk => {
  const traces = new URL(tracesPath(base), page).href;
  const logs = new URL(logsPath(base), page).href;
  const processors = processorsOf(traces, logs);
  const sdk = startBrowserSdk({
    serviceName: service,
    traces: { processors: processors.spans },
    logs: { processors: processors.logs },
    instrumentations: instrumentations([traces, logs], tracedByEffect(page)),
  });
  flushedOnHide(processors);
  return sdk;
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
