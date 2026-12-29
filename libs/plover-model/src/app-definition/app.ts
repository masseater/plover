import type { Theme } from "@r_masseater/plover-theme/define-theme";
import type { serverPageHeaders } from "@r_masseater/workers-otel/security-headers";
import type { Effect, Option, Schema, Scope, Types } from "effect";
import type { AsyncResult } from "effect/reactivity";
import type { Component, Route, Router, View } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { Localization, LocalizedText } from "#/i18n/index.ts";

import type { AppServices, PageServices } from "./app-services.ts";
import type { AppTheme } from "./register.ts";

type PageSources = Parameters<typeof serverPageHeaders>[0];

/**
 * @hime5 plover.app.site
 * @stability experimental
 */
export interface Site {
  readonly name: string;
}

/**
 * @hime5 plover.app.page-head
 * @stability experimental
 */
export interface PageHead {
  readonly title: LocalizedText;
  readonly description: LocalizedText;
  readonly jsonLd?: Readonly<Record<string, unknown>>;
}

/**
 * @hime5 plover.app.public
 * @stability experimental
 */
export interface Public {
  readonly origin: `https://${string}`;
  readonly image: `/${string}`;
  readonly indexed: boolean;
  readonly routes: readonly `/${string}`[];
  readonly redirects?: Readonly<Record<`/${string}`, `/${string}`>>;
  readonly gone?: readonly `/${string}`[];
}

/**
 * @hime5 plover.app.visibility
 * @stability experimental
 */
export type Visibility = "private" | Public;

/**
 * @hime5 plover.app.error-view
 * @stability experimental
 */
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

/** @internal */
export type ServedPaths<Routes> = Exclude<PathsOf<Routes>, "/*">;

/** @internal */
export type ListedPaths<Shown extends Public> = Shown["routes"][number];

/** @internal */
export type MovedPaths<Shown extends Public> = Shown extends { readonly redirects: infer Moved }
  ? keyof Moved
  : never;

/** @internal */
export type GonePaths<Shown extends Public> = Shown extends {
  readonly gone: readonly (infer Gone)[];
}
  ? Gone
  : never;

/** @internal */
export type RetiredPaths<Shown extends Public> = MovedPaths<Shown> | GonePaths<Shown>;

/** @internal */
export type Unlisted<Routes, Shown extends Public> = Exclude<
  ServedPaths<Routes>,
  ListedPaths<Shown>
>;

/** @internal */
export type Unserved<Routes, Shown extends Public> = Exclude<
  ListedPaths<Shown>,
  ServedPaths<Routes> | RetiredPaths<Shown>
>;

/** @internal */
export type LedgerChecked<Routes, Shown extends Public> = [Unlisted<Routes, Shown>] extends [never]
  ? [Unserved<Routes, Shown>] extends [never]
    ? unknown
    : Readonly<{
        "plover found routes in visibility.routes that the app no longer serves; add each to visibility.redirects with the path it moved to, or to visibility.gone": Unserved<
          Routes,
          Shown
        >;
      }>
  : Readonly<{
      "plover needs every route path of the app in visibility.routes": Unlisted<Routes, Shown>;
    }>;

/** @stability experimental */
export type WithLedger<Routes, Shown> = Shown extends Public
  ? `/${string}` extends ListedPaths<Shown>
    ? Readonly<{
        'plover needs visibility declared with "as const satisfies Visibility", so that its route paths stay literal': never;
      }>
    : LedgerChecked<Routes, Shown>
  : unknown;

/**
 * @hime5 plover.app.page-routes
 * @stability experimental
 */
export type PageRoutes = Router.Routes &
  Schema.Codec<Readonly<{ _tag: string }>, unknown> &
  Readonly<{ routes: Readonly<Record<string, Route.Any>> }>;

/** @internal */
export type RoutesOf<Shown extends Readonly<{ _tag: string }>> = Router.Routes &
  Schema.Codec<Shown, unknown> &
  Readonly<{ Type: Shown; routes: Readonly<Record<string, Route.Any>> }>;

/** @stability experimental */
export type TransitionTypes<Shown> = (from: Shown, to: Shown) => readonly string[];

/** @internal */
export type CatchAllTag<Routes extends PageRoutes> = {
  readonly [Tag in keyof Routes["routes"]]: PathOf<Routes["routes"][Tag]> extends "/*"
    ? Tag
    : never;
}[keyof Routes["routes"]];

/**
 * @hime5 plover.app.page-type-id
 * @internal
 */
export const PageTypeId: unique symbol = Symbol.for("plover/Page");

/** @internal */
export interface Failing<Msg> {
  readonly onFailure: () => Msg;
  readonly fallback: (result: AsyncResult.Failure<never, unknown>) => View.Content<Msg>;
}

/**
 * @hime5 plover.app.page-chunk
 * @internal
 */
export interface PageChunk {
  readonly name: string;
  readonly arrived: () => boolean;
  readonly arrive: Effect.Effect<boolean>;
}

/** @stability experimental */
export interface Page<Shown> {
  readonly [PageTypeId]: Types.Contravariant<Shown>;
  readonly mount: <Msg>(
    html: Html.H<Msg>,
    route: unknown,
    failing: Failing<Msg>,
  ) => View.Content<Msg, PageServices>;
  readonly head: (route: unknown) => PageHead;
  readonly found: (route: unknown) => boolean;
  readonly prefetched: (route: unknown) => readonly Router.Page<AppServices>[];
  readonly chunk: Option.Option<PageChunk>;
}

/** @stability experimental */
export type PageMap<Routes extends PageRoutes> = {
  readonly [Tag in Exclude<Routes["Type"]["_tag"], CatchAllTag<Routes>>]: Page<
    Extract<Routes["Type"], Readonly<{ _tag: Tag }>>
  >;
};

/**
 * @hime5 plover.app.tagged
 * @internal
 */
export type Tagged = Readonly<{ _tag: string }>;

/**
 * @hime5 plover.app.page-table
 * @internal
 */
export type PageTable = Readonly<Record<string, Page<never>>>;

/**
 * @hime5 plover.app.not-found
 * @stability experimental
 */
export interface NotFound {
  readonly head: () => PageHead;
  readonly view: ErrorView;
}

/** @stability experimental */
export type Shell<Shown> = Component.Mountable<
  { readonly route: Shown },
  never,
  PageServices,
  "page"
>;

/** @stability experimental */
export interface Login<Routes extends PageRoutes> {
  readonly page: Exclude<keyof Routes["routes"] & string, CatchAllTag<Routes>>;
}

/**
 * @hime5 plover.app.login-page
 * @internal
 */
export interface LoginPage {
  readonly path: string;
}

/** @stability experimental */
export interface Definition<Routes extends PageRoutes> {
  readonly shell?: Shell<Routes["Type"]>;
  readonly pages: PageMap<Routes>;
  readonly notFound: NotFound;
  readonly site: Site;
  readonly theme: AppTheme;
  readonly i18n: Localization;
  readonly visibility: Visibility;
  readonly login?: Login<Routes>;
  readonly transitionTypes?: TransitionTypes<Routes["Type"]>;
  readonly prerender?: readonly string[];
  readonly published?: boolean;
  readonly csp?: PageSources;
  readonly preload?: (route: Routes["Type"]) => Effect.Effect<void>;
  readonly agent?: Effect.Effect<void, never, Scope.Scope>;
}

/** @internal */
export type Held<Shown> = { readonly _tag: string } & Shown;

/** @internal */
export interface ShellModel<Shown> {
  readonly route: Held<Shown>;
  readonly next: Option.Option<Held<Shown>>;
  readonly failed: boolean;
  readonly online: boolean;
}

/** @internal */
export type ShellMsg<Shown> =
  | { readonly _tag: "Failed" }
  | { readonly _tag: "ChangedConnection"; readonly online: boolean }
  | { readonly _tag: "ArrivedPage" }
  | { readonly _tag: "ChangedRoute"; readonly route: Held<Shown> };

/** @internal */
export interface App<Shown extends Readonly<{ _tag: string }> = Readonly<{ _tag: string }>> {
  readonly root: Component.Component<
    "Plover",
    { readonly route: Held<Shown> },
    ShellModel<Shown>,
    ShellMsg<Shown>,
    never,
    AppServices,
    Html.Elements
  >;
  readonly routes: RoutesOf<Shown>;
  readonly site: Site;
  readonly theme: Theme;
  readonly i18n: Localization;
  readonly headOf: (route: Shown) => PageHead;
  readonly missing: (route: Shown) => boolean;
  readonly chunkOf: (route: Tagged) => Option.Option<PageChunk>;
  readonly everyPage: Effect.Effect<void>;
  readonly visibility: Visibility;
  readonly login?: LoginPage;
  readonly transitionTypes?: TransitionTypes<Shown>;
  readonly prerender?: readonly string[];
  readonly published?: boolean;
  readonly csp?: PageSources;
  readonly preload?: (route: Shown) => Effect.Effect<void>;
  readonly agent?: Effect.Effect<void, never, Scope.Scope>;
}
