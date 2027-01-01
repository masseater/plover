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
import type { Plugin, ResolvedConfig, ViteDevServer } from "vite-plus";

import { APP, CLIENT_ENTRY, WORKER_ENTRY } from "#/app-files/index.ts";
import type { Declared } from "#/declare-site/index.ts";
import {
  CLIENT_ID,
  GENERATED,
  IMPLEMENTATIONS,
  REMOTES,
  WORKER_ID,
  deriveKeys,
  isServerFilePath,
  loadOf,
} from "#/write-modules/index.ts";
import type { BuiltPages, DerivedKeys, Sources } from "#/write-modules/index.ts";

import { appConfig } from "./app-config.ts";
import { buildBoth } from "./build-app.ts";
import { devTelemetry } from "./dev-telemetry.ts";

export { clientGuard } from "./client-guard.ts";
export { splitPages } from "#/split-pages/index.ts";

/** @hime5 plover.plugin.state */
interface State {
  readonly config: MutableRef.MutableRef<Option.Option<ResolvedConfig>>;
  readonly server: MutableRef.MutableRef<Option.Option<ViteDevServer>>;
  readonly built: MutableRef.MutableRef<Option.Option<BuiltPages>>;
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
const IMPORTS_PLOVER = ['"@r_masseater/plover"', "'@r_masseater/plover'"];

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
export const plover = (browserSampleRate: number, declared: Declared): Plugin => {
  const state: State = {
    config: MutableRef.make(Option.none()),
    server: MutableRef.make(Option.none()),
    built: MutableRef.make(Option.none()),
  };
  const load = loadOf((): Sources => ({
    config: MutableRef.get(state.config),
    server: MutableRef.get(state.server),
    built: MutableRef.get(state.built),
    browserSampleRate,
  }));
  return {
    name: "plover",
    enforce: "pre",
    sharedDuringBuild: true,
    config: appConfig,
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
    buildApp: { order: "pre", handler: buildBoth(state.built, declared) },
  };
};
