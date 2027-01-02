import { Effect, FileSystem, Path } from "effect";
import { resolveConfig } from "vite-plus";
import { expect, test } from "vite-plus/test";

import { nodeServices } from "#/node-files/index.ts";

import { rootNamed } from "./worker-name.ts";

test("the Worker is named after the package at the Vite root, not the current directory", () =>
  Effect.gen(function* named() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(path.join(root, "package.json"), '{ "name": "notes-site" }');
    const { plugin: found, worker } = rootNamed({ bindings: [] });
    yield* Effect.promise(() =>
      resolveConfig({ root, configFile: false, plugins: [found] }, "serve"),
    );

    expect({ ...worker }).toStrictEqual({ bindings: [], name: "notes-site" });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
