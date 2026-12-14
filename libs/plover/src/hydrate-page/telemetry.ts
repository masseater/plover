import { layerGlobal } from "@effect/opentelemetry/OtelTracer";
import type { OtelTracer } from "@effect/opentelemetry/OtelTracer";
import { startBrowserSdk } from "@opentelemetry/browser-sdk";
import type { WebSdk } from "@opentelemetry/browser-sdk";
import { Effect, Layer, String as Str } from "effect";
import { Atom } from "effect/reactivity";

import { apiPath, logsPath, metricsPath, rpcPath, tracesPath } from "#/config/index.ts";
import { base, service } from "#/remotes/index.ts";

import { diagnosticsLayer } from "./diagnostics.ts";
import { effectLogs, effectMetrics, onHide } from "./effect-telemetry.ts";
import { instrumentations } from "./instrumentations.ts";
import { processorsOf } from "./processors.ts";
import type { Processors } from "./processors.ts";

/** @hime5 plover.hydrate-page.telemetry.special */
const SPECIAL = /[.*+?^${}()|[\]\\]/gu;

const prefixOf = (url: string): RegExp =>
  new RegExp(`^${Str.replaceAll(SPECIAL, String.raw`\$&`)(url)}`, "u");

const tracedByEffect = (page: string): readonly RegExp[] => [
  prefixOf(new URL(apiPath(base), page).href),
  prefixOf(new URL(rpcPath(base), page).href),
];

const flushedOnHide = ({ spans, logs }: Processors): void => {
  onHide(() => {
    for (const processor of [...spans, ...logs]) {
      Effect.runFork(Effect.promise(() => processor.forceFlush()));
    }
  });
};

/** @hime5 plover.telemetry.urls */
interface Urls {
  readonly page: string;
  readonly traces: string;
  readonly logs: string;
  readonly metrics: string;
}

const urlsOf = (page: string): Urls => ({
  page,
  traces: new URL(tracesPath(base), page).href,
  logs: new URL(logsPath(base), page).href,
  metrics: new URL(metricsPath(base), page).href,
});

const started = ({ page, traces, logs }: Urls, processors: Processors): WebSdk => {
  const sdk = startBrowserSdk({
    serviceName: service,
    traces: { processors: [...processors.spans] },
    logs: { processors: [...processors.logs] },
    instrumentations: instrumentations([traces, logs], tracedByEffect(page)),
  });
  flushedOnHide(processors);
  return sdk;
};

const sdkLayer = (urls: Urls, processors: Processors): Layer.Layer<never> =>
  Layer.effectDiscard(
    Effect.acquireRelease(
      Effect.sync(() => started(urls, processors)),
      (sdk) => Effect.promise(() => sdk.shutdown()),
    ),
  );

/** @hime5 plover.hydrate-page.telemetry.atom-tracing */
const atomTracing = Layer.effectDiscard(
  Effect.sync(() => {
    Atom.runtime.addGlobalLayer(layerGlobal);
  }),
);

/**
 * @hime5 plover.telemetry.browser-options
 * @internal
 */
export interface BrowserOptions {
  readonly browserSampleRate: number;
  readonly dev: boolean;
}

const telemetryOf = (urls: Urls, processors: Processors, dev: boolean): Layer.Layer<OtelTracer> =>
  Layer.provide(
    Layer.mergeAll(
      layerGlobal,
      atomTracing,
      diagnosticsLayer,
      effectLogs(processors, dev),
      effectMetrics(urls.metrics),
    ),
    sdkLayer(urls, processors),
  );

/** @internal */
export const telemetryLayer = ({
  browserSampleRate,
  dev,
}: BrowserOptions): Layer.Layer<OtelTracer> =>
  Layer.unwrap(
    Effect.gen(function* telemetry() {
      const urls = urlsOf(globalThis.location.href);
      const processors = yield* processorsOf(urls.traces, urls.logs, browserSampleRate);
      return telemetryOf(urls, processors, dev);
    }),
  );
