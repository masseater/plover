import { openedBrowser } from "@r_masseater/plover-act/open-browser";
import { AppGraph } from "@r_masseater/plover-model/app-graph";
import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Path,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError, Scope } from "effect";
import { Miniflare } from "miniflare";
import type { WorkerOptions } from "miniflare";
import type { Browser } from "playwright-core";
import { createBuilder } from "vite-plus";

import { CLIENT, DIST, WORKER } from "#/build-files/index.ts";
import type { Files } from "#/build-files/index.ts";
import { GRAPH_FILE, HEADERS_FILE } from "#/check-output/index.ts";
import { toolingCompatibility } from "#/compatibility.ts";
import { sampleBuild } from "#/prerender-pages/index.ts";

/**
 * @hime5 plover.served-app.app-under-test
 * @stability experimental
 */
export interface AppUnderTest {
  readonly root: string;
  readonly worker?: Partial<WorkerConfig>;
  readonly prepare?: (miniflare: Miniflare) => Effect.Effect<void>;
}

/** @stability experimental */
export type WorkerConfig = WorkerOptions["config"];

/** @hime5 plover.served-app.entry */
const ENTRY = "index.js";

/** @hime5 plover.served-app.module */
type Module = readonly [string, Readonly<{ type: "esm"; contents: string }>];

/** @internal */
export const builtApp = (root: string, seed: number): Effect.Effect<void> =>
  Effect.promise(() =>
    createBuilder({ root, mode: "production", logLevel: "silent", plugins: [sampleBuild(seed)] }),
  ).pipe(
    Effect.flatMap((builder) => Effect.promise(() => builder.buildApp())),
    Effect.asVoid,
  );

/** @hime5 plover.served-app.script */
const SCRIPT = "js";

const modulesIn = (
  ssr: string,
): Effect.Effect<readonly Module[], PlatformError.PlatformError, Files> =>
  Effect.gen(function* modules() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const files = yield* fs.readDirectory(ssr, { recursive: true });
    const found = pipe(
      files,
      Arr.filter((file) => path.extname(file) === `.${SCRIPT}`),
    );
    const scripts = Arr.sort(found, Str.Order);
    const read = (file: string): Effect.Effect<Module, PlatformError.PlatformError> =>
      fs
        .readFileString(path.join(ssr, file))
        .pipe(Effect.map((contents) => [file, { type: "esm", contents }] as const));
    return yield* Effect.forEach(scripts, read, { concurrency: 1 });
  });

/** @hime5 plover.served-app.root-base */
const ROOT_BASE = "/";

const assetsUnder = (
  root: string,
  base: string,
): Effect.Effect<string, PlatformError.PlatformError, Files | Scope.Scope> =>
  Effect.gen(function* assets() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const client = path.join(root, DIST, CLIENT);
    if (base === ROOT_BASE) {
      return client;
    }
    const served = yield* fs.makeTempDirectoryScoped({ prefix: "plover-assets-" });
    yield* fs.copy(client, path.join(served, base));
    yield* fs.copyFile(path.join(client, HEADERS_FILE), path.join(served, HEADERS_FILE));
    return served;
  });

const workerOf = (
  app: AppUnderTest,
  base: string,
): Effect.Effect<WorkerOptions, PlatformError.PlatformError, Files | Scope.Scope> =>
  Effect.gen(function* worker() {
    const path = yield* Path.Path;
    const directory = yield* assetsUnder(app.root, base);
    const modules = yield* modulesIn(path.join(app.root, DIST, WORKER));
    return {
      config: {
        name: "app",
        compatibilityDate: toolingCompatibility.date,
        compatibilityFlags: [...toolingCompatibility.flags],
        manifest: { mainModule: ENTRY, modules: Rec.fromEntries(modules) },
        assets: { directory, hasUserWorker: true },
        ...app.worker,
      },
    };
  });

const disposed = (miniflare: Miniflare): Effect.Effect<void> =>
  Effect.promise(() => miniflare.dispose());

/** @internal */
export const servedApp = (
  app: AppUnderTest,
  base: string,
): Effect.Effect<Miniflare, PlatformError.PlatformError, Files | Scope.Scope> =>
  Effect.acquireRelease(
    workerOf(app, base).pipe(Effect.map((worker) => new Miniflare({ workers: [worker] }))),
    disposed,
  ).pipe(
    Effect.tap((miniflare) => Effect.promise(() => miniflare.ready)),
    Effect.tap((miniflare) =>
      Option.match(Option.fromUndefinedOr(app.prepare), {
        onNone: () => Effect.void,
        onSome: (prepare) => prepare(miniflare),
      }),
    ),
  );

/** @stability experimental */
export const launchedBrowser: Effect.Effect<Browser, never, Scope.Scope> = pipe(
  openedBrowser,
  Effect.orDie,
);

const decodeGraph = Schema.decodeUnknownEffect(Schema.fromJsonString(AppGraph));

/** @internal */
export const graphIn = (
  root: string,
): Effect.Effect<AppGraphOf, PlatformError.PlatformError | Schema.SchemaError, Files> =>
  Effect.gen(function* graph() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const text = yield* fs.readFileString(path.join(root, DIST, GRAPH_FILE));
    return yield* decodeGraph(text);
  });

/** @hime5 plover.served-app.html-suffix */
const HTML_SUFFIX = ".html";

/** @hime5 plover.served-app.index-page */
const INDEX_PAGE = "index";

/** @hime5 plover.served-app.index-suffix */
const INDEX_SUFFIX = `/${INDEX_PAGE}`;

/** @hime5 plover.served-app.root-page */
const ROOT_PAGE = "/";

const pageOf = (file: string): string => {
  const name = pipe(file, Str.takeLeft(file.length - HTML_SUFFIX.length));
  if (name === INDEX_PAGE) {
    return ROOT_PAGE;
  }
  if (Str.endsWith(INDEX_SUFFIX)(name)) {
    return `/${pipe(name, Str.takeLeft(name.length - INDEX_SUFFIX.length))}`;
  }
  return `/${name}`;
};

/** @internal */
export const staticPagesIn = (
  root: string,
): Effect.Effect<ReadonlySet<string>, PlatformError.PlatformError, Files> =>
  Effect.gen(function* listed() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const client = path.join(root, DIST, CLIENT);
    const files = yield* fs.readDirectory(client, { recursive: true });
    const pages = pipe(files, Arr.filter(Str.endsWith(HTML_SUFFIX)), Arr.map(pageOf));
    return new Set(pages);
  });
