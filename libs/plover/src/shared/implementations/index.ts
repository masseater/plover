import type { AnyApp, ServerLayer } from "#/shared/model/index.ts";

/** @internal */
export const implementations: readonly ServerLayer[] = [];

/** @internal */
export const apps: readonly AnyApp[] = [];

/** @internal */
export const template =
  '<html><head></head><body><div id="app"><!--app-html--></div></body></html>';

/** @internal */
export const version = "dev";
