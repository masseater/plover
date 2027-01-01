import type { App, ServerLayer } from "@r_masseater/plover-model/app-definition";

/**
 * @hime5 plover.implementations.implementations
 * @internal
 */
export const implementations: readonly ServerLayer[] = [];

/**
 * @hime5 plover.implementations.apps
 * @internal
 */
export const apps: readonly App[] = [];

/**
 * @hime5 plover.implementations.template
 * @internal
 */
export const template =
  '<html><head></head><body><div id="app"><!--app-html--></div></body></html>';

/**
 * @hime5 plover.implementations.page-tags
 * @internal
 */
export const pageTags: Readonly<Record<string, string>> = {};

/**
 * @hime5 plover.implementations.version
 * @internal
 */
export const version = "dev";
