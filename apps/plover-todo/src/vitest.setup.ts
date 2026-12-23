import { fileURLToPath } from "node:url";

import { launchedBrowser } from "@r_masseater/plover/harness";
import { tailRuntimeEnv, tailWorker } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { Array as Arr, Effect, FileSystem, Record as Rec, String as Str, pipe } from "effect";
import type { PlatformError, Scope } from "effect";
import { Miniflare } from "miniflare";
import type { MiniflareOptions } from "miniflare";
import { createBuilder } from "vite-plus";

import * as walk from "#/browser-walk.ts";

type AppWorker = NonNullable<MiniflareOptions["workers"]>[number];

/** @hime5 plover-todo.vitest-setup.root */
const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** @hime5 plover-todo.vitest-setup.ssr */
const SSR = `${ROOT}/dist/ssr`;

/** @hime5 plover-todo.vitest-setup.ssr-module */
type SsrModule = Readonly<{ type: "esm"; contents: string }>;

/** @hime5 plover-todo.vitest-setup.compatibility-date */
const COMPATIBILITY_DATE = "2026-11-01";

/** @hime5 plover-todo.vitest-setup.entry */
const ENTRY = "index.js";

/** @hime5 plover-todo.vitest-setup.built */
const built = Effect.promise(() =>
  createBuilder({ root: ROOT, mode: "production", logLevel: "silent" }),
).pipe(Effect.flatMap((builder) => Effect.promise(() => builder.buildApp())));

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
        compatibilityDate: COMPATIBILITY_DATE,
        compatibilityFlags: ["nodejs_compat"],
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

/** @hime5 plover-todo.vitest-setup.plover-todo */
const environment = {
  appRoot: ROOT,
  built,
  appWorker,
  running,
  withMiniflare,
  withTracedMiniflare,
  withBrowser: launchedBrowser,
  walk,
} as const;

declare global {
  var ploverTodo: typeof environment;
}

globalThis.ploverTodo = environment;
