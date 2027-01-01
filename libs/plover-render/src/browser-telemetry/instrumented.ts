import {
  apiPath,
  logsPath,
  metricsPath,
  rpcPath,
  tracesPath,
} from "@r_masseater/plover-model/framework-paths";
import { Array as Arr, Effect, Layer, Record as Rec, String as Str, pipe } from "effect";
import { FetchHttpClient } from "effect/http";

import { base } from "#/remotes/index.ts";

import { onHide } from "./effect-telemetry.ts";
import { INSTRUMENTS } from "./instruments.ts";
import type { Signals } from "./signals.ts";
import { spanWindows } from "./span-windows.ts";

/**
 * @hime5 plover.instrumented.urls
 * @internal
 */
export interface Urls {
  readonly traced: readonly string[];
  readonly exported: Readonly<Record<"traces" | "logs" | "metrics", string>>;
}

/** @internal */
export const urlsOf = (page: string): Urls => {
  const absolute = (path: string): string => new URL(path, page).href;
  return {
    traced: [absolute(apiPath(base)), absolute(rpcPath(base))],
    exported: {
      traces: absolute(tracesPath(base)),
      logs: absolute(logsPath(base)),
      metrics: absolute(metricsPath(base)),
    },
  };
};

const started = (
  { traced, exported }: Urls,
  signals: Signals,
  original: typeof globalThis.fetch,
): AbortController => {
  const controller = new AbortController();
  const exports = Rec.values(exported);
  const page = {
    ...signals,
    windows: spanWindows(),
    isExport: (url: string): boolean => Arr.contains(exports, url),
    isTracedByEffect: (url: string): boolean =>
      pipe(
        traced,
        Arr.some((path) => Str.startsWith(path)(url)),
      ),
    original,
    signal: controller.signal,
  };
  for (const instrument of INSTRUMENTS) {
    instrument(page);
  }
  onHide(signals.flush);
  return controller;
};

/** @internal */
export const instrumented = (urls: Urls, signals: Signals): Layer.Layer<never> =>
  Layer.effectDiscard(
    Effect.acquireRelease(
      Effect.gen(function* start() {
        const original = yield* FetchHttpClient.Fetch;
        return started(urls, signals, original);
      }),
      (controller) =>
        Effect.sync(() => {
          controller.abort();
          signals.flush();
        }),
    ),
  );
