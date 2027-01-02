import { Effect, Layer } from "effect";
import { FetchHttpClient, HttpClient } from "effect/http";

import { diagnostics } from "./diagnostics.ts";
import { effectLogs, effectMetrics } from "./effect-telemetry.ts";
import { instrumented, urlsOf } from "./instrumented.ts";
import { pageOf } from "./kept-signals.ts";
import { SEVERITY } from "./log-record.ts";
import { postTo } from "./post.ts";
import { signalsOf } from "./signals.ts";
import { tracing } from "./tracing.ts";

/**
 * @hime5 plover.telemetry.browser-options
 * @internal
 */
export interface BrowserOptions {
  readonly browserSampleRate: number;
  readonly dev: boolean;
}

/** @internal */
export const telemetryLayer = ({ browserSampleRate, dev }: BrowserOptions): Layer.Layer<never> =>
  Layer.unwrap(
    Effect.gen(function* telemetry() {
      const urls = urlsOf(globalThis.location.href);
      const client = yield* HttpClient.HttpClient;
      const page = yield* pageOf(browserSampleRate);
      const signals = yield* signalsOf(page, {
        traces: postTo(urls.exported.traces, client),
        logs: postTo(urls.exported.logs, client),
      });
      return Layer.mergeAll(
        tracing(signals),
        diagnostics((eventName, attributes) => {
          signals.emit({ eventName, severity: SEVERITY.warn, attributes });
        }),
        effectLogs(signals.log, dev),
        effectMetrics(urls.exported.metrics),
      ).pipe(Layer.provideMerge(instrumented(urls, signals)));
    }),
  ).pipe(Layer.provide(FetchHttpClient.layer));
