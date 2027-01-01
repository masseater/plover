/// <reference path="../../node_modules/.plover/site-config.d.ts" />

import type { AppRoute as routes } from "#/config/index.ts";

import type { app } from "#/app.ts";

import type { server } from "@r_masseater/plover/worker";

/** @stability experimental */
export type { Register } from "@r_masseater/plover/register";

declare module "@r_masseater/plover/register" {
  interface Register {
    readonly remote: never;
    readonly server: never;
    readonly routes: typeof routes;
  }
}

/** @stability experimental */
export type App = typeof app;

type ServerOptions = Parameters<typeof server>[0];

/** @internal */
export type NeedsServerEntry<
  Needed extends true = Readonly<Record<never, never>> extends ServerOptions ? true : false,
> = Needed;
