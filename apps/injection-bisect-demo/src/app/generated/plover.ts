import type { app } from "#/app/app.ts";

import type { Needs } from "@masseater.dev/plover/register";

/** @stability experimental */
export type { Register } from "@masseater.dev/plover/register";

declare module "@masseater.dev/plover/register" {
  interface Register {
    readonly remote: never;
    readonly server: never;
  }
}

/** @stability experimental */
export type App = typeof app;

/** @internal */
export type NeedsServerEntry<Needed extends true = [Needs] extends [never] ? true : false> = Needed;
