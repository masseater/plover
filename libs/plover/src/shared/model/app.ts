import type { Component, Route, Router, View } from "@effect/ui";
import type { BrowserHost, Html } from "@effect/ui/html";
import type { PageSources } from "@r_masseater/masseater-utils/security-headers";
import type { Effect, Schema } from "effect";

import type { ReactiveServices } from "#/shared/atom/index.ts";

import type { Remote } from "./register.ts";

/** @stability experimental */
export type AppServices = Html.Host | Router.Services | Remote | ReactiveServices;

/** @stability experimental */
export type ColorScheme = "light" | "dark" | "light dark";

/** @stability experimental */
export interface Site {
  readonly name: string;
  readonly lang: string;
  readonly themeColor: string;
  readonly colorScheme: ColorScheme;
}

/** @stability experimental */
export interface PageHead {
  readonly title: string;
  readonly description: string;
}

/** @stability experimental */
export interface Public {
  readonly origin: `https://${string}`;
  readonly image: `/${string}`;
  readonly indexed: boolean;
}

/** @stability experimental */
export type Visibility = "private" | Public;

/** @stability experimental */
export type ErrorView = <Msg>(html: Html.H<Msg>) => View.Content<Msg>;

/** @internal */
export type PathOf<Defined> =
  Defined extends Route.Route<infer Path, infer _Params, infer _Search> ? Path : never;

/** @internal */
export type PathsOf<Routes> =
  Routes extends Readonly<{ routes: infer Defined }> ? PathOf<Defined[keyof Defined]> : never;

/** @stability experimental */
export type WithNotFound<Routes> =
  "/*" extends PathsOf<Routes>
    ? unknown
    : Readonly<{
        'plover needs a catch-all route for the 404 page, such as NotFound: Route.make("/*")': never;
      }>;

/** @stability experimental */
export type PageRoutes = Router.Routes &
  Schema.Codec<Readonly<{ _tag: string }>, unknown> &
  Readonly<{ routes: Readonly<Record<string, Route.Any>> }>;

/** @internal */
export type RoutesOf<Shown extends Readonly<{ _tag: string }>> = Router.Routes &
  Schema.Codec<Shown, unknown> &
  Readonly<{ Type: Shown; routes: Readonly<Record<string, Route.Any>> }>;

/** @stability experimental */
export type TransitionTypes<Shown> = (from: Shown, to: Shown) => readonly string[];

/** @stability experimental */
export interface Definition<
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends PageRoutes,
> {
  readonly root: Component.Component<
    Name,
    { readonly route: Routes["Type"] },
    Model,
    Msg,
    Events,
    AppServices,
    Elements
  > &
    BrowserHost.HtmlRoot<Elements>;
  readonly routes: Routes & WithNotFound<Routes>;
  readonly site: Site;
  readonly head: (route: Routes["Type"]) => PageHead;
  readonly error: ErrorView;
  readonly visibility: Visibility;
  readonly transitionTypes?: TransitionTypes<Routes["Type"]>;
  readonly prerender?: readonly string[];
  readonly published?: boolean;
  readonly csp?: PageSources;
  readonly preload?: (route: Routes["Type"]) => Effect.Effect<void>;
}

/** @internal */
export type Held<Shown> = { readonly _tag: string } & Shown;

/** @internal */
export type ShellMsg<Shown> =
  | { readonly _tag: "Failed" }
  | { readonly _tag: "ChangedRoute"; readonly route: Held<Shown> };

/** @internal */
export interface App<Shown extends Readonly<{ _tag: string }> = Readonly<{ _tag: string }>> {
  readonly root: Component.Component<
    "Plover",
    { readonly route: Held<Shown> },
    { readonly route: Held<Shown>; readonly failed: boolean },
    ShellMsg<Shown>,
    never,
    AppServices,
    Html.Elements
  >;
  readonly routes: RoutesOf<Shown>;
  readonly site: Site;
  readonly headOf: (route: Shown) => PageHead;
  readonly visibility: Visibility;
  readonly transitionTypes?: TransitionTypes<Shown>;
  readonly prerender?: readonly string[];
  readonly published?: boolean;
  readonly csp?: PageSources;
  readonly preload?: (route: Shown) => Effect.Effect<void>;
}

/** @internal */
export type AnyApp = App;
