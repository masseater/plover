import { layerGlobal } from "@effect/opentelemetry/OtelTracer";
import type { OtelTracer } from "@effect/opentelemetry/OtelTracer";
import { startBrowserSdk } from "@opentelemetry/browser-sdk";
import type { WebSdk } from "@opentelemetry/browser-sdk";
import {
  apiPath,
  logsPath,
  metricsPath,
  rpcPath,
  tracesPath,
} from "@r_masseater/plover-model/framework-paths";
import { Effect, Layer, Record as Rec } from "effect";
import { Atom } from "effect/reactivity";

import { base, service } from "#/remotes/index.ts";

import { diagnosticsLayer } from "./diagnostics.ts";
import { effectLogs, effectMetrics, onHide } from "./effect-telemetry.ts";
import { instrumentations } from "./instrumentations.ts";
import { processorsOf } from "./processors.ts";
import type { Processors } from "./processors.ts";

const prefixOf = (url: string): RegExp => new RegExp(`^${RegExp.escape(url)}`, "u");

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
  readonly exported: Readonly<Record<"traces" | "logs" | "metrics", string>>;
}

const urlsOf = (page: string): Urls => ({
  page,
  exported: {
    traces: new URL(tracesPath(base), page).href,
    logs: new URL(logsPath(base), page).href,
    metrics: new URL(metricsPath(base), page).href,
  },
});

const started = ({ page, exported }: Urls, processors: Processors): WebSdk => {
  const sdk = startBrowserSdk({
    serviceName: service,
    traces: { processors: [...processors.spans] },
    logs: { processors: [...processors.logs] },
    instrumentations: instrumentations(Rec.values(exported), tracedByEffect(page)),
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
      effectMetrics(urls.exported.metrics),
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
      const { traces, logs } = urls.exported;
      const processors = yield* processorsOf(traces, logs, browserSampleRate);
      return telemetryOf(urls, processors, dev);
    }),
  );
