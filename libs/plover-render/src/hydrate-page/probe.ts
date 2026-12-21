import type { OtelTracer } from "@effect/opentelemetry/OtelTracer";
import { probePath } from "@r_masseater/plover-model/config/index.ts";
import { Boolean as Bool, Effect, Layer, Option, pipe } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";

import { base } from "#/remotes/index.ts";
import { PROBE_META } from "#/source-maps/index.ts";
import { trustOwnScripts } from "#/trusted-types.ts";

import { telemetryLayer } from "./telemetry.ts";
import type { BrowserOptions } from "./telemetry.ts";

export type { BrowserOptions } from "./telemetry.ts";

/** @hime5 plover.probe.target */
const TARGET = Option.getOrUndefined(Option.none<unknown>());

const isTarget = (value: unknown): value is { readonly tag: string } => value === TARGET;

const thrown = (): string => {
  if (isTarget(TARGET)) {
    return TARGET.tag;
  }
  return "";
};

const isProbePage = (): boolean =>
  pipe(
    Option.fromNullishOr(globalThis.document.querySelector(`meta[name="${PROBE_META}"]`)),
    Option.isSome,
  );

const probeLayer: Layer.Layer<never> = Layer.effectDiscard(
  Effect.gen(function* probe() {
    yield* Effect.sync(() => {
      globalThis.queueMicrotask(() => {
        thrown();
      });
    });
    const client = yield* HttpClient.HttpClient;
    yield* client.execute(HttpClientRequest.post(probePath(base))).pipe(Effect.ignore);
  }),
).pipe(Layer.provide(FetchHttpClient.layer));

/** @internal */
export const launchedWith =
  (options: BrowserOptions) =>
  <Failure>(app: Layer.Layer<never, Failure, OtelTracer>): Effect.Effect<never, Failure> =>
    Effect.suspend(() => {
      trustOwnScripts();
      const chosen = Bool.match(isProbePage(), { onTrue: () => probeLayer, onFalse: () => app });
      return chosen.pipe(Layer.provide(telemetryLayer(options)), Layer.launch);
    });
