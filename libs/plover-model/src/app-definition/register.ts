import type { BuiltInTone, Theme } from "@r_masseater/plover-theme/define-theme";
import type { Context, Layer } from "effect";

import type { PageRoutes, RouteHref } from "./page-routes.ts";
import type { SiteConfig } from "./site.ts";

/**
 * @hime5 plover.register.registration
 * @stability experimental
 */
export interface Registration {
  readonly remote: Context.Key<unknown, unknown>;
  readonly server: Layer.Any;
  readonly config: SiteConfig;
  readonly routes: PageRoutes;
}

/** @stability experimental */
export interface Register extends Partial<Registration> {}

/** @stability experimental */
export type Registered<Key extends keyof Registration> =
  Register extends Readonly<Record<Key, infer Value>> ? Value : never;

/**
 * @hime5 plover.register.remote
 * @stability experimental
 */
export type Remote = Context.Service.Identifier<Registered<"remote">>;

/**
 * @hime5 plover.register.server-layer
 * @stability experimental
 */
export type ServerLayer = Registered<"server">;

/**
 * @hime5 plover.register.server-out
 * @stability experimental
 */
export type ServerOut = Layer.Success<ServerLayer>;

/**
 * @hime5 plover.register.server-in
 * @stability experimental
 */
export type ServerIn = Layer.Services<ServerLayer>;

/**
 * @hime5 plover.register.needs
 * @stability experimental
 */
export type Needs = Exclude<ServerIn | Remote, Exclude<ServerOut, ServerIn>>;

/** @hime5 plover.register.registered-theme */
type RegisteredTheme = Registered<"config">["theme"];

/**
 * @hime5 plover.register.registered-visibility
 * @stability experimental
 */
export type RegisteredVisibility = Registered<"config">["visibility"];

/**
 * @hime5 plover.register.registered-tone
 * @stability experimental
 */
export type RegisteredTone =
  RegisteredTheme extends Theme<infer Tones> ? BuiltInTone | Tones : BuiltInTone;

/**
 * @hime5 plover.register.registered-series
 * @stability experimental
 */
export type RegisteredSeries = RegisteredTheme extends Theme<string, infer Series> ? Series : never;

/**
 * @hime5 plover.register.app-href
 * @stability experimental
 */
export type AppHref = [Registered<"routes">] extends [never]
  ? string
  : RouteHref<Registered<"routes">>;
