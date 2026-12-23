import cloudflare from "@alchemy.run/cloudflare-runtime/vite";
import type { CloudflareVitePluginOptions } from "@alchemy.run/cloudflare-runtime/vite";
import { Array as Arr, Config, Effect, Predicate, pipe } from "effect";
import type { Plugin, PluginOption, UserConfig } from "vite-plus";

import { toolingCompatibility } from "#/compatibility.ts";
import { nodeServices } from "#/node-services.ts";

import { gates } from "./gates.ts";
import { clientGuard, keys, plover } from "./plugin.ts";
import { publishedMaps } from "./published-maps.ts";
import { serviceNameOf } from "./sources.ts";
import { themeSheet } from "./theme-sheet.ts";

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

const workerPlugins = (options: PloverOptions, alchemy: boolean, name: string): PluginOption[] => {
  if (alchemy) {
    return [];
  }
  return [
    cloudflare({
      compatibilityDate: toolingCompatibility.date,
      compatibilityFlags: [...toolingCompatibility.flags],
      worker: { name, bindings: [], assets: { runWorkerFirst: WORKER_PATHS } },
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
      const root = process.cwd();
      const alchemy = yield* injected;
      const name = yield* serviceNameOf(root);
      const found = yield* flattened([
        themeSheet(),
        plover(options.browserSampleRate ?? ALL_SAMPLED),
        publishedMaps(),
        clientGuard(),
        ...gates(),
        ...workerPlugins(options, alchemy, name),
      ]);
      return [keys(), publishedPackage(), ...pipe(found, Arr.map(outsideTests))];
    }).pipe(Effect.provide(nodeServices)),
  );
