import cloudflare from "@alchemy.run/cloudflare-runtime/vite";
import type { CloudflareVitePluginOptions } from "@alchemy.run/cloudflare-runtime/vite";
import { Array as Arr, Config, Effect, Predicate, pipe } from "effect";
import type { Plugin, PluginOption, UserConfig } from "vite-plus";

import { publishedMaps } from "#/check-output/index.ts";
import { toolingCompatibility } from "#/compatibility.ts";
import { actPlugins } from "#/ship-acts/index.ts";
import { themeSheet } from "#/style-theme/index.ts";

import { gates } from "./gates.ts";
import { clientGuard, keys, plover, splitPages } from "./plugin.ts";
import { rootNamed } from "./worker-name.ts";

/** @hime5 plover.vite-plugins.plover-options */
export interface PloverOptions {
  readonly cloudflare?: CloudflareVitePluginOptions;
  readonly browserSampleRate?: number;
}

/** @hime5 plover.vite-plugins.all-sampled */
const ALL_SAMPLED = 1;

/** @hime5 plover.vite-plugins.alchemy-injected */
const ALCHEMY_INJECTED = "ALCHEMY_CLOUDFLARE_VITE_INJECTED";

/** @hime5 plover.vite-plugins.worker-paths */
const WORKER_PATHS = ["/*", "!/@*", "!/src/*", "!/node_modules/*", "!/*.*"];

/** @hime5 plover.vite-plugins.injected */
const injected = Config.String(ALCHEMY_INJECTED).pipe(
  Config.map((value) => value === "1"),
  Config.withDefault(false),
);

const workerPlugins = (options: PloverOptions, alchemy: boolean): PluginOption[] => {
  if (alchemy) {
    return [];
  }
  const named = rootNamed({ bindings: [], assets: { runWorkerFirst: WORKER_PATHS } });
  return [
    named.plugin,
    cloudflare({
      compatibilityDate: toolingCompatibility.date,
      compatibilityFlags: [...toolingCompatibility.flags],
      worker: named.worker,
      ...options.cloudflare,
    }),
  ];
};

/** @hime5 plover.vite-plugins.test-mode */
const TEST_MODE = "test";

const isPlugin = (option: unknown): option is Plugin =>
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

export const plugin = (options: PloverOptions = {}): Promise<Plugin[]> =>
  Effect.runPromise(
    Effect.gen(function* load() {
      const alchemy = yield* injected;
      const found = yield* flattened([
        themeSheet(),
        actPlugins(),
        plover(options.browserSampleRate ?? ALL_SAMPLED),
        publishedMaps(),
        clientGuard(),
        ...gates(),
        ...splitPages(),
        ...workerPlugins(options, alchemy),
      ]);
      return [keys(), publishedPackage(), ...pipe(found, Arr.map(outsideTests))];
    }),
  );
