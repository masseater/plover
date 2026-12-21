import type { AnyApp, ServerLayer } from "@r_masseater/plover-model/model/index.ts";

/**
 * @hime5 plover.implementations.implementations
 * @internal
 */
export const implementations: readonly ServerLayer[] = [];

/**
 * @hime5 plover.implementations.apps
 * @internal
 */
export const apps: readonly AnyApp[] = [];

/**
 * @hime5 plover.implementations.template
 * @internal
 */
export const template =
  '<html><head></head><body><div id="app"><!--app-html--></div></body></html>';

/**
 * @hime5 plover.implementations.version
 * @internal
 */
export const version = "dev";
