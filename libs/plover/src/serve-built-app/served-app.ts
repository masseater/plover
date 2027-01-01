import { localRuntime, modulesIn, servedWorker } from "@r_masseater/kelvorin/worker";
import { openedBrowser } from "@r_masseater/plover-act/open-browser";
import { AppGraph } from "@r_masseater/plover-model/app-graph";
import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Layer,
  Option,
  Path,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError, Scope } from "effect";
import type { Browser } from "playwright-core";
import { createBuilder } from "vite-plus";

import { CLIENT, DIST, WORKER } from "#/build-files/index.ts";
import type { Files } from "#/build-files/index.ts";
import { GRAPH_FILE } from "#/check-output/index.ts";
import { toolingCompatibility } from "#/compatibility.ts";
import { sampleBuild } from "#/prerender-pages/index.ts";

/**
 * @hime5 plover.served-app.app-under-test
 * @stability experimental
 */
export interface AppUnderTest {
  readonly root: string;
  readonly worker?: Partial<WorkerConfig>;
  readonly prepare?: (app: Served) => Effect.Effect<void, never, LocalServices | Scope.Scope>;
}

/** @stability experimental */
export type WorkerConfig = Parameters<typeof servedWorker>[0];

type Served = Effect.Success<ReturnType<typeof servedWorker>>;

type LocalServices = Layer.Success<typeof localRuntime>;

/** @hime5 plover.served-app.entry */
const ENTRY = "index.js";

/** @internal */
export const builtApp = (root: string, seed: number): Effect.Effect<void> =>
  Effect.promise(() =>
    createBuilder({ root, mode: "production", logLevel: "silent", plugins: [sampleBuild(seed)] }),
  ).pipe(
    Effect.flatMap((builder) => Effect.promise(() => builder.buildApp())),
    Effect.asVoid,
  );

const workerOf = Effect.fn(function* workerOf(app: AppUnderTest, base: string) {
  const path = yield* Path.Path;
  const modules = yield* modulesIn(path.join(app.root, DIST, WORKER), ENTRY);
  return {
    name: "app",
    modules,
    compatibility: toolingCompatibility,
    assets: { directory: path.join(app.root, DIST, CLIENT), basePath: base },
    ...app.worker,
  };
});

/** @internal */
export const servedApp = Effect.fn(function* servedApp(app: AppUnderTest, base: string) {
  const local = yield* Layer.build(localRuntime).pipe(Effect.orDie);
  const worker = yield* workerOf(app, base);
  return yield* servedWorker(worker).pipe(
    Effect.tap((served) =>
      Option.match(Option.fromUndefinedOr(app.prepare), {
        onNone: () => Effect.void,
        onSome: (prepare) => prepare(served),
      }),
    ),
    Effect.provideContext(local),
    Effect.orDie,
  );
});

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
