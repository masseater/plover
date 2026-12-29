import type { App } from "@r_masseater/plover-model/app-definition";
import { registryLayer } from "@r_masseater/plover-model/atom";
import type { UnsupportedService } from "@r_masseater/plover-model/remote-service";
import { Effect, Layer, pipe } from "effect";
import type { Cause, Fiber, Schema } from "effect";

import { remoteLayer } from "#/browser-remote/index.ts";
import { prefetchHits } from "#/browser-telemetry/index.ts";

import { agentTools } from "./agent-tools.ts";
import { routerOf } from "./document-router.ts";
import { hydrated } from "./hydration.ts";
import { launchedWith } from "./probe.ts";
import type { BrowserOptions } from "./probe.ts";

/**
 * @hime5 plover.hydrate.start-failure
 * @stability experimental
 */
export type StartFailure = Schema.SchemaError | Cause.NoSuchElementError | UnsupportedService;

/** @internal */
export const hydrate = <Shown extends Readonly<{ _tag: string }>>(
  definition: App<Shown>,
  options: BrowserOptions,
): Effect.Effect<never, StartFailure> => {
  const { routes, published = false, agent = Effect.void } = definition;
  return pipe(
    Layer.mergeAll(hydrated(definition), prefetchHits, agentTools, Layer.effectDiscard(agent)),
    Layer.provide(registryLayer),
    Layer.provide(remoteLayer),
    Layer.provide(routerOf(routes, published)),
    launchedWith(options),
  );
};

/** @internal */
export const start = <Shown extends Readonly<{ _tag: string }>>(
  definition: App<Shown>,
  options: BrowserOptions,
): Fiber.Fiber<never, StartFailure> => Effect.runFork(hydrate(definition, options));
