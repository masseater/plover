import type { Component, Router, View } from "@effect/ui";
import { HtmlServer } from "@effect/ui/html";
import type { BrowserHost, Html } from "@effect/ui/html";
import { layerHttp } from "@effect/ui/html/HtmlServerHttp";
import { Context, Layer } from "effect";
import { HttpRouter } from "effect/http";

import { registryLayer } from "#/shared/atom/index.ts";
import type { ReactiveServices } from "#/shared/atom/index.ts";
import { implementations, template } from "#/shared/implementations/index.ts";
import type { Needs, ServerOut } from "#/shared/model/index.ts";
import { base } from "#/shared/remotes/index.ts";

import { frameworkLayer } from "./framework-layer.ts";

/** @stability experimental */
export type ServerServices = Html.Host | Router.Services | ServerOut | Needs | ReactiveServices;

/** @stability experimental */
export interface ServeOptions<
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
  LayerError,
> {
  readonly app: Component.Members<
    Name,
    { readonly route: Routes["Type"] },
    Model,
    Msg,
    Events,
    ServerServices,
    Elements,
    unknown
  > &
    BrowserHost.HtmlRoot<Elements>;
  readonly routes: Routes;
  readonly layer: Layer.Layer<Needs, LayerError>;
}

/** @stability experimental */
export interface Worker {
  readonly fetch: (request: Request) => Promise<Response>;
}

/** @stability experimental */
export const serve = <
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
  LayerError,
>(
  options: ServeOptions<Name, Model, Msg, Events, Elements, Routes, LayerError>,
): Worker => {
  const pages = layerHttp(options.app, {
    routes: options.routes,
    base,
    document: (rendered) => HtmlServer.document(template, rendered),
  });
  const app = Layer.mergeAll(pages, frameworkLayer).pipe(
    Layer.provide(Layer.mergeAll(registryLayer, ...implementations)),
    Layer.provide(options.layer),
  );
  const web = HttpRouter.toWebHandler(app, { disableLogger: true });
  return { fetch: (request) => web.handler(request, Context.empty()) };
};
