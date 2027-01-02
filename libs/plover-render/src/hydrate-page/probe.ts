import { probePath } from "@r_masseater/plover-model/framework-paths";
import { Boolean as Bool, Effect, Layer, Option, pipe } from "effect";
import type { Predicate } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";

import { telemetryLayer } from "#/browser-telemetry/index.ts";
import type { BrowserOptions } from "#/browser-telemetry/index.ts";
import { base } from "#/remotes/index.ts";
import { PROBE_META } from "#/source-maps/index.ts";
import { trustOwnScripts } from "#/trusted-types/index.ts";

export type { BrowserOptions } from "#/browser-telemetry/index.ts";

/** @hime5 plover.probe.target */
const TARGET = Option.getOrUndefined(Option.none<unknown>());

const isTarget: Predicate.Refinement<unknown, { readonly tag: string }> = (
  value,
): value is { readonly tag: string } => value === TARGET;

const thrown = (): string => {
  if (isTarget(TARGET)) {
    return TARGET.tag;
  }
  return "";
};

const isProbePage = (document: Document): boolean =>
  pipe(Option.fromNullishOr(document.querySelector(`meta[name="${PROBE_META}"]`)), Option.isSome);

const probeLayer: Layer.Layer<never> = Layer.effectDiscard(
  Effect.gen(function* probe() {
    yield* Effect.sync(() => {
      globalThis.queueMicrotask(() => {
        thrown();
      });
    });
    const client = yield* HttpClient.HttpClient;
    yield* client
      .execute(HttpClientRequest.post(probePath(base)))
      .pipe(Effect.ignore({ log: "Warn" }));
  }),
).pipe(Layer.provide(FetchHttpClient.layer));

/** @internal */
export const launchedWith =
  (options: BrowserOptions) =>
  <Failure>(app: Layer.Layer<never, Failure>): Effect.Effect<never, Failure> =>
    trustOwnScripts.pipe(
      Effect.flatMap(() => {
        const probing = isProbePage(globalThis.document);
        const chosen = Bool.match(probing, { onTrue: () => probeLayer, onFalse: () => app });
        return chosen.pipe(Layer.provide(telemetryLayer(options)), Layer.launch);
      }),
    );
