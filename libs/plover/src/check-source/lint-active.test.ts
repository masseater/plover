import { Effect, FileSystem, Path } from "effect";
import { expect, test } from "vite-plus/test";

import { nodeServices } from "#/node-files/index.ts";

import { lintChecked } from "./lint-active.ts";

const builtWith = Effect.fn(function* builtWith(version: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped();
  const app = path.join(root, "apps/web");
  const policy = path.join(root, "node_modules/@r_masseater/msch");
  yield* fs.makeDirectory(app, { recursive: true });
  yield* fs.makeDirectory(policy, { recursive: true });
  yield* fs.writeFileString(path.join(app, "package.json"), `{ "name": "web" }`);
  yield* fs.writeFileString(
    path.join(policy, "package.json"),
    `{ "name": "@r_masseater/msch", "version": "${version}" }`,
  );
  return yield* lintChecked(app).pipe(
    Effect.match({ onSuccess: () => "built", onFailure: ({ message }) => message }),
  );
}, Effect.scoped);

test("an app builds only where the msch of its repository turns the lint rules of plover on", () =>
  Effect.gen(function* lintIsOn() {
    const messages = yield* Effect.forEach(["0.227.0", "0.300.1", "1.0.0", "0.226.9"], builtWith, {
      concurrency: 1,
    });

    expect(messages).toStrictEqual([
      "built",
      "built",
      "built",
      expect.stringContaining("Install @r_masseater/msch 0.227.0 or later"),
    ]);
  }).pipe(Effect.provide(nodeServices), Effect.runPromise));

test("an app in a repository without msch does not build", () =>
  Effect.gen(function* withoutPolicy() {
    const fs = yield* FileSystem.FileSystem;
    const root = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(`${root}/package.json`, `{ "name": "web" }`);
    const message = yield* lintChecked(root).pipe(
      Effect.match({ onSuccess: () => "built", onFailure: (error) => error.message }),
    );

    expect(message).toContain("The lint rules of plover are off");
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
