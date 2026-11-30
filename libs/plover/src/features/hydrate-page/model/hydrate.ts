import { Router } from "@effect/ui";
import type { View } from "@effect/ui";
import { BrowserRouter } from "@effect/ui/html";
import { hydration } from "@masseater.dev/effect-ui/site-client";
import { Effect, Layer, pipe } from "effect";
import type { Cause, Fiber, Schema } from "effect";

import { registryLayer } from "#/shared/atom/index.ts";
import type { UnsupportedService } from "#/shared/lib/remote.ts";
import type { App } from "#/shared/model/index.ts";
import { base } from "#/shared/remotes/index.ts";

import { remoteLayer } from "./remote-layer.ts";
import { telemetryLayer } from "./telemetry.ts";

/** @stability experimental */
export type StartFailure = Schema.SchemaError | Cause.NoSuchElementError | UnsupportedService;

/** @internal */
export const hydrate = <
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
>({
  root,
  routes,
}: App<Name, Model, Msg, Events, Elements, Routes>): Effect.Effect<never, StartFailure> =>
  pipe(
    hydration(root, Router.props(routes)),
    Layer.provide(registryLayer),
    Layer.provide(remoteLayer),
    Layer.provide(BrowserRouter.layer({ routes, base })),
    Layer.provide(telemetryLayer),
    Layer.launch,
  );

/** @internal */
export const start = <
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
>(
  definition: App<Name, Model, Msg, Events, Elements, Routes>,
): Fiber.Fiber<never, StartFailure> => Effect.runFork(hydrate(definition));
