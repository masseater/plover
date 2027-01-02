import { flow, Array as Arr, Config, Effect, Predicate, pipe } from "effect";
import type { Plugin, PluginOption, UserConfig } from "vite-plus";

import { publishedMaps } from "#/check-output/index.ts";
import { TEST_MODE, declaredIn, siteConfigPlugin } from "#/declare-site/index.ts";
import type { SiteOptions } from "#/declare-site/index.ts";
import { themeSheet } from "#/style-theme/index.ts";
import { optedOutOf, removedFeatures } from "#/vite-plugin/remove-features/index.ts";
import type { OptOutOptions } from "#/vite-plugin/remove-features/index.ts";
import { actPlugins } from "#/vite-plugin/ship-acts/index.ts";

import { gates } from "./gates.ts";
import { clientGuard, keys, plover, splitPages } from "./plugin.ts";
import { workerPlugins } from "./worker-plugins.ts";
import type { CloudflareOptions } from "./worker-plugins.ts";

/** @hime5 plover.vite-plugins.sampling */
interface Sampling {
  readonly browser: number;
}

/** @hime5 plover.vite-plugins.build-options */
interface BuildOptions extends CloudflareOptions, OptOutOptions {
  readonly sampling?: Sampling;
}

/**
 * @hime5 plover.vite-plugins.plover-options
 * @stability experimental
 */
export type PloverOptions = BuildOptions & SiteOptions;

/** @hime5 plover.vite-plugins.all-sampled */
const ALL_SAMPLED: Sampling = { browser: 1 };

/** @hime5 plover.vite-plugins.alchemy-injected */
const ALCHEMY_INJECTED = "ALCHEMY_CLOUDFLARE_VITE_INJECTED";

/** @hime5 plover.vite-plugins.injected */
const injected = Config.String(ALCHEMY_INJECTED).pipe(
  Config.map((value) => value === "1"),
  Config.withDefault(false),
);

const isPlugin: Predicate.Refinement<unknown, Plugin> = (option): option is Plugin =>
  Predicate.hasProperty(option, "name") && !Arr.isArray(option);

const flattened = (option: PluginOption): Effect.Effect<readonly Plugin[]> =>
  Effect.promise(() => Promise.resolve(option)).pipe(
    Effect.flatMap((settled) => {
      if (Arr.isArray(settled)) {
        return Effect.forEach(settled, flattened, { concurrency: 1 }).pipe(Effect.map(Arr.flatten));
      }
      return Effect.succeed(pipe([settled], Arr.filter(isPlugin)));
    }),
  );

const outsideTests = (found: Plugin): Plugin => {
  const { apply } = found;
  return {
    ...found,
    apply: (config, env): boolean => {
      if (env.mode === TEST_MODE) {
        return false;
      }
      if (Predicate.isFunction(apply)) {
        return apply(config, env);
      }
      if (Predicate.isString(apply)) {
        return apply === env.command;
      }
      return true;
    },
  };
};

/** @hime5 plover.vite-plugins.package-name */
const PACKAGE_NAME = "@r_masseater/plover";

const publishedPackage = (): Plugin => ({
  name: "plover:published-package",
  config: (): UserConfig => ({ test: { server: { deps: { inline: [PACKAGE_NAME] } } } }),
});

const loaded = Effect.fn(function* load(options: PloverOptions = {}) {
  const alchemy = yield* injected;
  const { sampling = ALL_SAMPLED } = options;
  const declared = declaredIn(options);
  const optOut = yield* optedOutOf(options);
  const found = yield* flattened([
    themeSheet(declared),
    actPlugins(declared),
    plover(sampling.browser, { declared, optOut }),
    ...removedFeatures(declared, optOut),
    publishedMaps(),
    clientGuard(),
    ...gates(),
    ...splitPages(),
    ...workerPlugins(options, alchemy),
  ]);
  return [
    keys(),
    publishedPackage(),
    siteConfigPlugin(declared),
    ...pipe(found, Arr.map(outsideTests)),
  ];
});

/** @internal */
export const plugin: (options?: PloverOptions) => Promise<Plugin[]> = flow(
  loaded,
  Effect.runPromise,
);
