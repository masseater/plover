import type { Component, Router, View } from "@effect/ui";
import { HtmlServer } from "@effect/ui/html";
import type { BrowserHost, Html } from "@effect/ui/html";
import { layerHttp } from "@effect/ui/html/HtmlServerHttp";
import type { Layer } from "effect";
import type { HttpRouter } from "effect/http";

import type { ReactiveServices } from "#/shared/atom/index.ts";
import { template } from "#/shared/implementations/index.ts";
import type { Needs, ServerOut } from "#/shared/model/index.ts";
import { base } from "#/shared/remotes/index.ts";

/** @stability experimental */
export type ServerServices = Html.Host | Router.Services | ServerOut | Needs | ReactiveServices;

/** @stability experimental */
export interface Pages<
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
> {
  readonly root: Component.Members<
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
}

/** @internal */
export const pagesLayer = <
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
>(
  pages: Pages<Name, Model, Msg, Events, Elements, Routes>,
): Layer.Layer<
  never,
  never,
  Exclude<ServerServices, Html.Host | Router.Services> | HttpRouter.HttpRouter
> =>
  layerHttp(pages.root, {
    routes: pages.routes,
    base,
    document: (rendered) => HtmlServer.document(template, rendered),
  });
