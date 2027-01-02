import { fileURLToPath } from "node:url";

import { SecretsStore } from "@alchemy.run/cloudflare-runtime/core/bindings";
import { localRuntime, modulesIn, servedWorker } from "@r_masseater/kelvorin/worker";
import { launchedBrowser } from "@r_masseater/plover/harness";
import { compatibility } from "@r_masseater/plover/stack";
import { plover } from "@r_masseater/plover/vite";
import { Effect } from "effect";
import { createBuilder } from "vite-plus";

import { SITE_NAME } from "./site-name.ts";
import { theme } from "./theme.ts";

/** @hime5 plover-todo.vitest-setup.root */
const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** @hime5 plover-todo.vitest-setup.ssr */
const SSR = `${ROOT}/dist/ssr`;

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

/** @hime5 plover-todo.vitest-setup.probe-secret */
const PROBE_SECRET = { storeId: SITE_NAME, secretName: "probe-secret" } as const;

/** @hime5 plover-todo.vitest-setup.app-worker */
const appWorker = modulesIn(SSR, ENTRY).pipe(
  Effect.map((modules) => ({
    name: "app",
    modules,
    compatibility: compatibility(),
    assets: { directory: `${ROOT}/dist/client` },
    bindings: [SecretsStore.local({ binding: "PLOVER_PROBE_SECRET", ...PROBE_SECRET })],
  })),
);

/** @hime5 plover-todo.vitest-setup.with-app */
const withApp = appWorker.pipe(Effect.flatMap(servedWorker));

/** @hime5 plover-todo.vitest-setup.with-traced-app */
const withTracedApp = appWorker.pipe(
  Effect.flatMap((app) => servedWorker({ ...app, tracedAs: "plover-todo" })),
);

/** @hime5 plover-todo.vitest-setup.migrations */
const MIGRATIONS = `${ROOT}/node_modules/@r_masseater/plover/migrations`;

/** @hime5 plover-todo.vitest-setup.plover-todo */
const environment = {
  appRoot: ROOT,
  built,
  builtWith,
  appWorker,
  localRuntime,
  migrations: { login: `${MIGRATIONS}/login`, state: `${MIGRATIONS}/state` },
  probeSecret: PROBE_SECRET,
  withApp,
  withTracedApp,
  withBrowser: launchedBrowser,
} as const;

declare global {
  var ploverTodo: typeof environment;
}

globalThis.ploverTodo = environment;
