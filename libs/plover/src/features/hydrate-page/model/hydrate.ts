import { Router } from "@effect/ui";
import type { Component, View } from "@effect/ui";
import { BrowserRouter } from "@effect/ui/html";
import type { BrowserHost, Html } from "@effect/ui/html";
import { hydration } from "@masseater.dev/effect-ui/site-client";
import { Layer, pipe } from "effect";
import type { Cause, Effect, Schema } from "effect";

import { registryLayer } from "#/shared/atom/index.ts";
import type { ReactiveServices } from "#/shared/atom/index.ts";
import type { UnsupportedService } from "#/shared/lib/remote.ts";
import type { Remote } from "#/shared/model/index.ts";
import { base } from "#/shared/remotes/index.ts";

import { remoteLayer } from "./remote-layer.ts";
import { telemetryLayer } from "./telemetry.ts";

/** @stability experimental */
export type BrowserServices = Html.Host | Router.Services | Remote | ReactiveServices;

/** @stability experimental */
export interface HydrateOptions<
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
> {
  readonly app: Component.Members<
    Name,
    { readonly route: Routes["Type"] },
    Model,
    Msg,
    Events,
    BrowserServices,
    Elements,
    unknown
  > &
    BrowserHost.HtmlRoot<Elements>;
  readonly routes: Routes;
}

const pageOf = <
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
>(
  options: HydrateOptions<Name, Model, Msg, Events, Elements, Routes>,
): Layer.Layer<
  never,
  Schema.SchemaError | Cause.NoSuchElementError,
  Router.Services | Remote | ReactiveServices
> => hydration(options.app, Router.props(options.routes));

/** @stability experimental */
export const hydrate = <
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
>(
  options: HydrateOptions<Name, Model, Msg, Events, Elements, Routes>,
): Effect.Effect<never, Schema.SchemaError | Cause.NoSuchElementError | UnsupportedService> =>
  pipe(
    pageOf(options),
    Layer.provide(registryLayer),
    Layer.provide(remoteLayer),
    Layer.provide(BrowserRouter.layer({ routes: options.routes, base })),
    Layer.provide(telemetryLayer),
    Layer.launch,
  );
