import type { Component, Router, View } from "@effect/ui";
import type { BrowserHost, Html } from "@effect/ui/html";
import type { PageSources } from "@r_masseater/masseater-utils/security-headers";

import type { ReactiveServices } from "#/shared/atom/index.ts";

import type { Remote } from "./register.ts";

/** @stability experimental */
export type AppServices = Html.Host | Router.Services | Remote | ReactiveServices;

/** @stability experimental */
export interface App<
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
    AppServices,
    Elements,
    unknown
  > &
    BrowserHost.HtmlRoot<Elements>;
  readonly routes: Routes;
  readonly prerender?: readonly string[];
  readonly published?: boolean;
  readonly csp?: PageSources;
}

/** @stability experimental */
export type AnyApp = App<string, unknown, unknown, unknown, View.Elements, Router.Routes>;

/** @stability experimental */
export const pages = <
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
>(
  definition: App<Name, Model, Msg, Events, Elements, Routes>,
): App<Name, Model, Msg, Events, Elements, Routes> => definition;
