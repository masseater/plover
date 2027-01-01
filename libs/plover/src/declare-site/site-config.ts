import { fileURLToPath } from "node:url";

import type { SiteConfig } from "@r_masseater/plover-model/app-definition";
import { exactRegex } from "@rolldown/pluginutils";
import { Array as Arr, Effect, Option, Path, Predicate, Struct, pipe } from "effect";
import { resolveConfig } from "vite-plus";
import type { Plugin, ResolvedConfig } from "vite-plus";

import { APP, SITE_TYPES, exists } from "#/app-files/index.ts";
import { BuildError } from "#/build-error/index.ts";
import { run } from "#/run-build/index.ts";
import { formatted, writeChanged } from "#/write-files/index.ts";

import { siteModule, siteTypes } from "./site-module.ts";

/** @hime5 plover.declare-site.module */
const SITE_CONFIG = fileURLToPath(import.meta.resolve("#/site-config/index.ts"));

/** @hime5 plover.declare-site.plugin-name */
const PLUGIN_NAME = "plover:site-config";

/**
 * @hime5 plover.declare-site.test-mode
 * @internal
 */
export const TEST_MODE = "test";

/**
 * @hime5 plover.declare-site.declared
 * @internal
 */
export type Declared = Option.Option<SiteConfig>;

/** @hime5 plover.declare-site.no-site */
interface NoSite {
  readonly name?: never;
  readonly theme?: never;
  readonly visibility?: never;
}

/**
 * @hime5 plover.declare-site.site-options
 * @internal
 */
export type SiteOptions = SiteConfig | NoSite;

const isSite = (options: SiteOptions): options is SiteConfig => "name" in options;

/** @internal */
export const declaredIn = (options: SiteOptions): Declared =>
  pipe(
    options,
    Option.liftPredicate(isSite),
    Option.map(Struct.pick(["name", "theme", "visibility"])),
  );

/** @internal */
export const siteOf = (declared: Declared): Effect.Effect<SiteConfig, BuildError> =>
  Effect.fromOption(declared).pipe(
    Effect.mapError(() =>
      BuildError.make({
        message: `vite.config.ts [plover/site-config/missing] The app has pages in ${APP}, but plover() gets no values for them. Write plover({ name, theme, visibility }) in vite.config.ts.`,
      }),
    ),
  );

/** @hime5 plover.declare-site.site-plugin */
interface SitePlugin extends Plugin {
  readonly api: { readonly declared: Declared };
}

const isSitePlugin = (plugin: Plugin): plugin is SitePlugin =>
  plugin.name === PLUGIN_NAME && Predicate.hasProperty(plugin.api, "declared");

/** @internal */
export const declaredBy = (plugins: readonly Plugin[]): Declared =>
  pipe(
    plugins,
    Arr.findFirst(isSitePlugin),
    Option.flatMap(({ api }) => api.declared),
  );

/** @internal */
export const appConfigIn = (root: string): Effect.Effect<ResolvedConfig> =>
  Effect.promise(() => resolveConfig({ root, logLevel: "warn" }, "serve", TEST_MODE));

/** @internal */
export const siteConfigPlugin = (declared: Declared): Plugin => ({
  name: PLUGIN_NAME,
  sharedDuringBuild: true,
  api: { declared },
  configResolved: ({ root }): Promise<void> =>
    run(
      Effect.gen(function* written() {
        if (Option.isNone(declared) || !(yield* exists(root, APP))) {
          return;
        }
        const path = yield* Path.Path;
        const file = path.join(root, SITE_TYPES);
        const code = yield* siteTypes(declared.value);
        yield* formatted(file, code).pipe(Effect.flatMap((text) => writeChanged(file, text)));
      }),
    ),
  load: {
    filter: { id: [exactRegex(SITE_CONFIG)] },
    handler: (): Promise<string> => pipe(declared, siteOf, Effect.flatMap(siteModule), run),
  },
});
