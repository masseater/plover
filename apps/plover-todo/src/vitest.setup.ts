import { fileURLToPath } from "node:url";

import { launchedBrowser } from "@r_masseater/plover/harness";
import { compatibility } from "@r_masseater/plover/stack";
import { plover } from "@r_masseater/plover/vite";
import { tailRuntimeEnv, tailWorker } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { Array as Arr, Effect, FileSystem, Path, Record as Rec, String as Str, pipe } from "effect";
import type { PlatformError, Scope } from "effect";
import { Miniflare } from "miniflare";
import type { MiniflareOptions } from "miniflare";
import { createBuilder } from "vite-plus";

import { SITE_NAME } from "./site-name.ts";
import { theme } from "./theme.ts";

type AppWorker = NonNullable<MiniflareOptions["workers"]>[number];

/** @hime5 plover-todo.vitest-setup.root */
const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** @hime5 plover-todo.vitest-setup.ssr */
const SSR = `${ROOT}/dist/ssr`;

/** @hime5 plover-todo.vitest-setup.ssr-module */
type SsrModule = Readonly<{ type: "esm"; contents: string }>;

/** @hime5 plover-todo.vitest-setup.entry */
const ENTRY = "index.js";

/** @hime5 plover-todo.vitest-setup.built */
const built = Effect.promise(() =>
  createBuilder({ root: ROOT, mode: "production", logLevel: "silent" }),
).pipe(Effect.flatMap((builder) => Effect.promise(() => builder.buildApp())));

const builtWith = ({
  base,
  browserSampleRate,
}: Readonly<{ base: string; browserSampleRate: number }>): Effect.Effect<void> =>
  Effect.promise(() =>
    createBuilder({
      root: ROOT,
      configFile: false,
      mode: "production",
      logLevel: "silent",
      base,
      plugins: [
        plover({
          name: SITE_NAME,
          theme,
          visibility: "owner",
          sampling: { browser: browserSampleRate },
        }),
      ],
    }),
  ).pipe(
    Effect.flatMap((builder) => Effect.promise(() => builder.buildApp())),
    Effect.asVoid,
  );

/** @hime5 plover-todo.vitest-setup.ssr-modules */
const ssrModules = Effect.gen(function* modules() {
  const fs = yield* FileSystem.FileSystem;
  const files = yield* fs.readDirectory(SSR, { recursive: true });
  const scripts = pipe(files, Arr.filter(Str.endsWith(".js")));
  const read = (
    file: string,
  ): Effect.Effect<readonly [string, SsrModule], PlatformError.PlatformError> =>
    fs
      .readFileString(`${SSR}/${file}`)
      .pipe(Effect.map((contents) => [file, { type: "esm", contents }] as const));
  return yield* Effect.forEach(scripts, read, { concurrency: 1 });
});

/** @hime5 plover-todo.vitest-setup.app-worker */
const appWorker: Effect.Effect<AppWorker, PlatformError.PlatformError, FileSystem.FileSystem> =
  ssrModules.pipe(
    Effect.map((modules) => ({
      config: {
        name: "app",
        compatibilityDate: compatibility().date,
        compatibilityFlags: [...compatibility().flags],
        manifest: { mainModule: ENTRY, modules: Rec.fromEntries(modules) },
        assets: { directory: `${ROOT}/dist/client`, hasUserWorker: true },
        env: {
          ASSETS: { type: "assets" },
          PLOVER_PROBE_SECRET: {
            type: "secrets-store-secret",
            storeId: "plover-todo",
            secretName: "probe",
          },
        },
      },
    })),
  );

const disposed = (miniflare: Miniflare): Effect.Effect<void> =>
  Effect.promise(() => miniflare.dispose());

const running = <Failure, Needs>(
  miniflare: Effect.Effect<Miniflare, Failure, Needs>,
): Effect.Effect<Miniflare, Failure, Needs | Scope.Scope> =>
  Effect.acquireRelease(miniflare, disposed);

/** @hime5 plover-todo.vitest-setup.with-miniflare */
const withMiniflare = running(
  appWorker.pipe(
    Effect.map((app) => new Miniflare({ workers: [app], unsafeRuntimeEnv: tailRuntimeEnv() })),
  ),
);

const tracedWith =
  (tail: Effect.Success<ReturnType<typeof tailWorker>>) =>
  (app: AppWorker): Miniflare =>
    new Miniflare({
      workers: [
        {
          config: {
            ...app.config,
            experimental: { streamingTailConsumers: [{ worker: tail.config.name }] },
          },
        },
        tail,
      ],
      unsafeRuntimeEnv: tailRuntimeEnv(),
    });

/** @hime5 plover-todo.vitest-setup.with-traced-miniflare */
const withTracedMiniflare = running(
  tailWorker({ serviceName: "plover-todo" }).pipe(
    Effect.flatMap((tail) => appWorker.pipe(Effect.map(tracedWith(tail)))),
  ),
);

/** @hime5 plover-todo.vitest-setup.migrations */
const MIGRATIONS = ["node_modules", "@r_masseater", "plover", "migrations"];

const statementsOf = (sql: string): readonly string[] =>
  pipe(sql, Str.split(";"), Arr.map(Str.trim), Arr.filter(Str.isNonEmpty));

/** @hime5 plover-todo.vitest-setup.database */
interface Database {
  readonly prepare: (statement: string) => Readonly<{ run: () => Promise<unknown> }>;
}

const ran =
  (db: Database) =>
  (statement: string): Effect.Effect<void> =>
    Effect.promise(() => db.prepare(statement).run()).pipe(Effect.asVoid);

/** @hime5 plover-todo.vitest-setup.binding */
type Binding = Readonly<{ name: string; worker: string; migration: readonly string[] }>;

const migrated = (
  miniflare: Miniflare,
  { name, worker, migration }: Binding,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* migrate() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const sql = yield* fs.readFileString(path.join(ROOT, ...MIGRATIONS, ...migration));
    const db = yield* Effect.promise(() => miniflare.getD1Database(name, worker));
    yield* pipe(statementsOf(sql), Effect.forEach(ran(db), { concurrency: 1, discard: true }));
  });

/** @hime5 plover-todo.vitest-setup.plover-todo */
const environment = {
  appRoot: ROOT,
  built,
  builtWith,
  appWorker,
  running,
  migrated,
  withMiniflare,
  withTracedMiniflare,
  withBrowser: launchedBrowser,
} as const;

declare global {
  var ploverTodo: typeof environment;
}

globalThis.ploverTodo = environment;
