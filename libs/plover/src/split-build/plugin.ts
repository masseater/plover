import { exactRegex } from "@rolldown/pluginutils";
import {
  Array as Arr,
  Effect,
  MutableRef,
  Option,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import type { Plugin, ResolvedConfig, UserConfig, ViteDevServer } from "vite-plus";

import { APP, CLIENT_ENTRY } from "./app-files.ts";
import { CLIENT, WORKER, buildBoth } from "./build-app.ts";
import { deriveKeys } from "./derive-keys.ts";
import type { DerivedKeys } from "./derive-keys.ts";
import { devTelemetry } from "./dev-telemetry.ts";
import {
  CLIENT_ID,
  GENERATED,
  IMPLEMENTATIONS,
  REMOTES,
  WORKER_ID,
  loadOf,
} from "./load-sources.ts";
import { isServerFilePath, SERVER_FILE_GLOBS } from "./server-files.ts";
import type { Sources } from "./source-context.ts";

/** @hime5 plover.plugin.worker-entry */
const WORKER_ENTRY = "virtual:plover/worker";

/** @hime5 plover.plugin.runtime-flag */
const RUNTIME_FLAG = "globalThis.__ALCHEMY_RUNTIME__";

/** @hime5 plover.plugin.state */
interface State {
  readonly config: MutableRef.MutableRef<Option.Option<ResolvedConfig>>;
  readonly server: MutableRef.MutableRef<Option.Option<ViteDevServer>>;
  readonly built: MutableRef.MutableRef<Option.Option<string>>;
}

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
    if (isServerFilePath(file) || Str.endsWith(`/${APP}`)(file)) {
      invalidate(server);
      server.ws.send({ type: "full-reload" });
    }
  };

const isAbsolute = (base: string): base is `/${string}` => Str.startsWith("/")(base);

const watch =
  (state: State) =>
  (server: ViteDevServer): void => {
    MutableRef.set(state.server, Option.some(server));
    const { root, base } = server.config;
    if (isAbsolute(base)) {
      server.middlewares.use(devTelemetry(root, base));
    }
    for (const http of Option.toArray(Option.fromNullishOr(server.httpServer))) {
      http.once("listening", () => {
        invalidate(server);
      });
    }
    const onChange = refresh(server);
    server.watcher.on("add", onChange);
    server.watcher.on("unlink", onChange);
    server.watcher.on("change", onChange);
  };

/** @hime5 plover.plugin.typescript */
const TYPESCRIPT = ["**/*.ts", "**/*.tsx"];

/** @hime5 plover.plugin.node-modules */
const NODE_MODULES = "**/node_modules/**";

/** @hime5 plover.plugin.imports-plover */
const IMPORTS_PLOVER = ['"@masseater.dev/plover"', "'@masseater.dev/plover'"];

/** @internal */
export const keys = (): Plugin => ({
  name: "plover:keys",
  enforce: "pre",
  transform: {
    filter: { id: { include: TYPESCRIPT, exclude: NODE_MODULES }, code: IMPORTS_PLOVER },
    handler: (code, id): Promise<DerivedKeys | null> =>
      Effect.runPromise(deriveKeys({ file: id, code }).pipe(Effect.map(Option.getOrNull))),
  },
});

/** @internal */
export const clientGuard = (): Plugin => ({
  name: "plover:client-guard",
  enforce: "pre",
  applyToEnvironment: (environment) => environment.name === CLIENT,
  load: {
    filter: { id: [...SERVER_FILE_GLOBS, exactRegex(IMPLEMENTATIONS)] },
    handler(id): never {
      return this.error(`${id} is a server module and cannot be part of the browser build.`);
    },
  },
});

const workerConfig = (): UserConfig => ({
  appType: "custom",
  define: { [RUNTIME_FLAG]: "true" },
  builder: {},
  environments: {
    [CLIENT]: {
      build: { manifest: true, rolldownOptions: { input: { index: CLIENT_ENTRY } } },
    },
    [WORKER]: {
      optimizeDeps: { rolldownOptions: { transform: { define: { [RUNTIME_FLAG]: "true" } } } },
      build: { emitAssets: false, rolldownOptions: { input: { index: WORKER_ENTRY } } },
    },
  },
});

/** @internal */
export const plover = (): Plugin => {
  const state: State = {
    config: MutableRef.make(Option.none()),
    server: MutableRef.make(Option.none()),
    built: MutableRef.make(Option.none()),
  };
  const load = loadOf((): Sources => ({
    config: MutableRef.get(state.config),
    server: MutableRef.get(state.server),
    built: MutableRef.get(state.built),
  }));
  return {
    name: "plover",
    enforce: "pre",
    sharedDuringBuild: true,
    config: workerConfig,
    configResolved: (config): void => {
      MutableRef.set(state.config, Option.some(config));
    },
    configureServer: watch(state),
    resolveId: {
      filter: { id: [exactRegex(WORKER_ENTRY), exactRegex(CLIENT_ENTRY)] },
      handler: (id): string => {
        if (id === CLIENT_ENTRY) {
          return CLIENT_ID;
        }
        return WORKER_ID;
      },
    },
    load: {
      filter: {
        id: pipe(
          GENERATED,
          Arr.map((id) => exactRegex(id)),
        ),
      },
      handler(id): Promise<string> {
        return load(id, this);
      },
    },
    buildApp: { order: "pre", handler: buildBoth(state.built) },
  };
};
