import type { Schema } from "effect";
import type { Route, Router } from "effect/ui";

/** @internal */
export type PathOf<Defined> =
  Defined extends Route.Route<infer Path, infer _Params, infer _Search> ? Path : never;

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

/** @internal */
export type CatchAllTag<Routes extends PageRoutes> = {
  readonly [Tag in keyof Routes["routes"]]: PathOf<Routes["routes"][Tag]> extends "/*"
    ? Tag
    : never;
}[keyof Routes["routes"]];

type Segment<Name, Params> = Name extends keyof Params
  ? Params[Name] extends Schema.Top
    ? Params[Name]["Encoded"] extends string | number
      ? `${Params[Name]["Encoded"]}`
      : string
    : string
  : string;

/** @internal */
export type ExpandPath<
  Path extends string,
  Params,
> = Path extends `${infer Head}/:${infer Param}/${infer Tail}`
  ? `${Head}/${Segment<Param, Params>}${ExpandPath<`/${Tail}`, Params>}`
  : Path extends `${infer Head}/:${infer Param}`
    ? `${Head}/${Segment<Param, Params>}`
    : Path extends `${infer Head}/*`
      ? `${Head}/${string}`
      : Path;

type PathOfRoute<Defined> =
  Defined extends Route.Route<infer Path, infer Params, infer _Search>
    ? ExpandPath<Path, Params>
    : never;

type Searched<Defined, Path extends string> =
  Defined extends Route.Route<string, infer _Params, infer Search>
    ? [keyof Search] extends [never]
      ? never
      : `${Path}?${string}`
    : never;

type Linked<Defined, Path extends string> = Path | `${Path}#${string}` | Searched<Defined, Path>;

type PageTag<Routes extends PageRoutes> = Exclude<keyof Routes["routes"], CatchAllTag<Routes>>;

/** @stability experimental */
export type RoutePath<Routes extends PageRoutes> = {
  readonly [Tag in PageTag<Routes>]: PathOfRoute<Routes["routes"][Tag]>;
}[PageTag<Routes>];

/** @stability experimental */
export type RouteHref<Routes extends PageRoutes> = {
  readonly [Tag in PageTag<Routes>]: Linked<
    Routes["routes"][Tag],
    PathOfRoute<Routes["routes"][Tag]>
  >;
}[PageTag<Routes>];
