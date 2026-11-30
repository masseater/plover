import { fileURLToPath } from "node:url";

import cloudflare from "@alchemy.run/cloudflare-runtime/vite";
import type { CloudflareVitePluginOptions } from "@alchemy.run/cloudflare-runtime/vite";
import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { exactRegex } from "@rolldown/pluginutils";
import {
  Array as Arr,
  Config,
  Effect,
  MutableRef,
  Option,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import type { FileSystem, Path } from "effect";
import type {
  Plugin,
  PluginOption,
  ResolvedConfig,
  UserConfig,
  ViteBuilder,
  ViteDevServer,
} from "vite-plus";

import { BuildError } from "./build-error.ts";
import { SERVER_FILE } from "./server-files.ts";
import {
  serverSource,
  serviceNameOf,
  servicesSource,
  takeTemplate,
  workerSource,
} from "./sources.ts";
import type { Sources } from "./sources.ts";

export interface PloverOptions {
  readonly entry?: string;
  readonly source?: string;
  readonly types?: string;
  readonly cloudflare?: CloudflareVitePluginOptions;
}

const WORKER_ENTRY = "virtual:plover/worker";
const WORKER_ID = "\u0000plover:worker";
const REMOTES = fileURLToPath(new URL("../../../shared/remotes/index.ts", import.meta.url));
const IMPLEMENTATIONS = fileURLToPath(
  new URL("../../../shared/implementations/index.ts", import.meta.url),
);
const GENERATED = [REMOTES, IMPLEMENTATIONS, WORKER_ID];
const ALCHEMY_INJECTED = "ALCHEMY_CLOUDFLARE_VITE_INJECTED";
const WORKER = "ssr";
const DEFAULT_ENTRY = "/src/app/entry.server.ts";
const DEFAULT_TYPES = "src/app/generated/plover.ts";
const CLIENT = "client";
const WORKER_PATHS = ["/*", "!/@*", "!/src/*", "!/node_modules/*", "!/*.*"];
const RUNTIME_FLAG = "globalThis.__ALCHEMY_RUNTIME__";
const COMPATIBILITY_DATE = "2026-11-01";

interface State {
  readonly config: MutableRef.MutableRef<Option.Option<ResolvedConfig>>;
  readonly server: MutableRef.MutableRef<Option.Option<ViteDevServer>>;
  readonly built: MutableRef.MutableRef<Option.Option<string>>;
}

const optionOr = (value: string | undefined, fallback: string): string =>
  Option.getOrElse(Option.fromNullishOr(value), () => fallback);

const run = <Success, Failure>(
  effect: Effect.Effect<Success, Failure, FileSystem.FileSystem | Path.Path>,
): Promise<Success> => Effect.runPromise(effect.pipe(Effect.provide(nodeServices)));

const invalidate = (server: ViteDevServer): void => {
  for (const environment of Rec.values(server.environments)) {
    for (const id of [REMOTES, IMPLEMENTATIONS]) {
      for (const module of Option.toArray(
        Option.fromNullishOr(environment.moduleGraph.getModuleById(id)),
      )) {
        environment.moduleGraph.invalidateModule(module);
      }
    }
  }
};

const refresh =
  (server: ViteDevServer) =>
  (file: string): void => {
    if (SERVER_FILE.test(file) || Str.endsWith("/index.html")(file)) {
      invalidate(server);
      server.ws.send({ type: "full-reload" });
    }
  };

const watch =
  (state: State) =>
  (server: ViteDevServer): void => {
    MutableRef.set(state.server, Option.some(server));
    const onChange = refresh(server);
    server.watcher.on("add", onChange);
    server.watcher.on("unlink", onChange);
    server.watcher.on("change", onChange);
  };

const clientGuard = (): Plugin => ({
  name: "plover:client-guard",
  enforce: "pre",
  applyToEnvironment: (environment) => environment.name === CLIENT,
  load: {
    filter: { id: [SERVER_FILE, exactRegex(IMPLEMENTATIONS)] },
    handler(id): never {
      return this.error(`${id} is a server module and cannot be part of the browser build.`);
    },
  },
});

const buildBoth =
  (state: State) =>
  (builder: ViteBuilder): Promise<void> =>
    run(
      Effect.gen(function* build() {
        const worker = yield* Effect.fromNullishOr(builder.environments[WORKER]).pipe(
          Effect.mapError(() =>
            BuildError.make({ message: `plover needs the ${WORKER} environment.` }),
          ),
        );
        const template = yield* takeTemplate(builder);
        MutableRef.set(state.built, Option.some(template));
        yield* Effect.promise(() => builder.build(worker));
      }),
    );

const workerConfig = (): UserConfig => ({
  appType: "custom",
  define: { [RUNTIME_FLAG]: "true" },
  builder: {},
  environments: {
    [WORKER]: {
      optimizeDeps: { rolldownOptions: { transform: { define: { [RUNTIME_FLAG]: "true" } } } },
      build: { rolldownOptions: { input: { index: WORKER_ENTRY } } },
    },
  },
});

const plover = (options: PloverOptions): Plugin => {
  const state: State = {
    config: MutableRef.make(Option.none()),
    server: MutableRef.make(Option.none()),
    built: MutableRef.make(Option.none()),
  };
  const sources = (): Sources => ({
    config: MutableRef.get(state.config),
    server: MutableRef.get(state.server),
    built: MutableRef.get(state.built),
    source: optionOr(options.source, "src"),
    types: optionOr(options.types, DEFAULT_TYPES),
    entry: optionOr(options.entry, DEFAULT_ENTRY),
  });
  return {
    name: "plover",
    enforce: "pre",
    sharedDuringBuild: true,
    config: workerConfig,
    configResolved: (config): void => {
      MutableRef.set(state.config, Option.some(config));
    },
    configureServer: watch(state),
    resolveId: { filter: { id: exactRegex(WORKER_ENTRY) }, handler: (): string => WORKER_ID },
    load: {
      filter: {
        id: pipe(
          GENERATED,
          Arr.map((id) => exactRegex(id)),
        ),
      },
      handler(id): Promise<string> {
        if (id === REMOTES) {
          return run(servicesSource({ sources: sources(), resolver: this }));
        }
        if (id === IMPLEMENTATIONS) {
          return run(serverSource(sources()));
        }
        return run(workerSource(sources()));
      },
    },
    buildApp: { order: "pre", handler: buildBoth(state) },
  };
};

const injected = Config.String(ALCHEMY_INJECTED).pipe(
  Config.map((value) => value === "1"),
  Config.withDefault(false),
);

const plugins = (options: PloverOptions, alchemy: boolean, name: string): PluginOption[] => {
  if (alchemy) {
    return [plover(options), clientGuard()];
  }
  return Arr.append(
    [plover(options), clientGuard()],
    cloudflare({
      compatibilityDate: COMPATIBILITY_DATE,
      worker: { name, bindings: [], assets: { runWorkerFirst: WORKER_PATHS } },
      ...options.cloudflare,
    }),
  );
};

export const plugin = (options: PloverOptions = {}): Promise<PluginOption[]> =>
  Effect.runPromise(
    Effect.gen(function* load() {
      const alchemy = yield* injected;
      const name = yield* serviceNameOf(process.cwd());
      return plugins(options, alchemy, name);
    }).pipe(Effect.provide(nodeServices)),
  );
